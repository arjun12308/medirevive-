const router = require('express').Router();
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const { Op } = require('sequelize');
const { Medicine, CollectionCenter, User } = require('../models');
const auth = require('../middleware/auth');
const cfg = require('../config');
const { haversineKm } = require('../services/haversine');
const { computeMfsss } = require('../services/mfsss');
const { checkEligibility } = require('../services/eligibility');
const { parseMedicineText, recognizeImage } = require('../services/ocr');
const { getConfig, daysBetween, todayStr, notify, trustFor } = require('../services/common');

fs.mkdirSync(cfg.uploadDir, { recursive: true });
const upload = multer({ storage: multer.diskStorage({
  destination: cfg.uploadDir,
  filename: (req, f, cb) => cb(null, Date.now() + '-' + Math.round(Math.random() * 1e6) + path.extname(f.originalname || '.jpg'))
}), limits: { fileSize: 8 * 1024 * 1024 } });

// Verified centers (for donors to pick a destination)
router.get('/centers', auth(), async (req, res) => {
  res.json(await CollectionCenter.findAll({ where: { verifiedByAdmin: true } }));
});

// Stage 1: AI-OCR (image -> text -> fields) and manual text parsing (offline fallback)
router.post('/ocr', auth('donor'), upload.single('image'), async (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'Image file required (field "image")' });
  try {
    const buf = fs.readFileSync(req.file.path);
    const text = await recognizeImage(buf);
    const parsed = parseMedicineText(text);
    res.json({ text, ...parsed, eligibility: checkEligibility(parsed.medicineName || ''), imagePath: req.file.filename });
  } catch (e) {
    res.status(503).json({ error: 'OCR engine unavailable (Tesseract language data needs internet on first run). Use manual entry / paste text.', detail: e.message });
  }
});
router.post('/parse-text', auth('donor'), (req, res) => {
  const parsed = parseMedicineText(req.body.text || '');
  res.json({ text: req.body.text, ...parsed, eligibility: checkEligibility(parsed.medicineName || '') });
});

// Donor creates listing
router.post('/', auth('donor'), upload.fields([{ name: 'image', maxCount: 1 }, { name: 'slip', maxCount: 1 }]), async (req, res) => {
  try {
    const { medicineName, batchNo, expiryDate, quantity, centerId, ocrText, imagePath } = req.body;
    if (!medicineName || !expiryDate || !centerId) return res.status(400).json({ error: 'medicineName, expiryDate and centerId are required' });
    const cfgS = await getConfig();
    const days = daysBetween(expiryDate);
    if (isNaN(days)) return res.status(400).json({ error: 'Invalid expiry date' });
    if (days <= 0) return res.status(400).json({ error: 'Medicine is expired - donation rejected.' });
    if (days <= cfgS.removalThresholdDays) return res.status(400).json({ error: `Only ${days} day(s) of shelf life left - below the ${cfgS.removalThresholdDays}-day safety threshold.` });
    const elig = checkEligibility(medicineName);
    if (elig.blocked) return res.status(400).json({ error: 'Not eligible: ' + elig.reason });
    const center = await CollectionCenter.findOne({ where: { id: centerId, verifiedByAdmin: true } });
    if (!center) return res.status(400).json({ error: 'Choose a verified collection center' });
    const med = await Medicine.create({
      medicineName, batchNo, expiryDate, quantity: parseInt(quantity, 10) || 1, centerId: center.id, donorId: req.user.id,
      controlled: elig.controlled, reviewNote: elig.reason, ocrText,
      imagePath: (req.files && req.files.image && req.files.image[0].filename) || imagePath || null,
      slipPath: (req.files && req.files.slip && req.files.slip[0].filename) || null
    });
    await notify(center.userId, 'new_listing', `New listing to verify: ${medicineName}${elig.controlled ? ' (CONTROLLED - pharmacist review required)' : ''}`);
    res.json(med);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

router.get('/mine', auth('donor'), async (req, res) => {
  res.json(await Medicine.findAll({ where: { donorId: req.user.id }, include: [CollectionCenter], order: [['createdAt', 'DESC']] }));
});

// Center: queue of listings to verify
router.get('/pending', auth('center'), async (req, res) => {
  const center = await CollectionCenter.findOne({ where: { userId: req.user.id } });
  if (!center) return res.json([]);
  const rows = await Medicine.findAll({ where: { centerId: center.id, status: 'pending' }, include: [{ model: User, as: 'donor', attributes: ['id', 'name'] }], order: [['createdAt', 'ASC']] });
  const cache = {};
  const cfgS = await getConfig();
  res.json(await Promise.all(rows.map(async (m) => ({ ...m.toJSON(), daysRemaining: daysBetween(m.expiryDate), donorTrust: await trustFor(m.donorId, cache), removalThresholdDays: cfgS.removalThresholdDays }))));
});
router.get('/center-stock', auth('center'), async (req, res) => {
  const center = await CollectionCenter.findOne({ where: { userId: req.user.id } });
  res.json(center ? await Medicine.findAll({ where: { centerId: center.id, status: { [Op.ne]: 'pending' } }, order: [['updatedAt', 'DESC']], limit: 50 }) : []);
});

// Center verification: condition score + mandatory pharmacist review for controlled drugs
router.post('/:id/verify', auth('center'), async (req, res) => {
  try {
    const center = await CollectionCenter.findOne({ where: { userId: req.user.id } });
    if (!center || !center.verifiedByAdmin) return res.status(403).json({ error: 'Your center is not verified by Admin yet' });
    const med = await Medicine.findOne({ where: { id: req.params.id, centerId: center.id } });
    if (!med) return res.status(404).json({ error: 'Listing not found for your center' });
    if (med.status !== 'pending') return res.status(400).json({ error: 'Listing already processed' });
    const { decision, conditionScore, note, pharmacistReviewed } = req.body;
    const cond = Number(conditionScore);
    if (decision === 'approve') {
      if (![0, 0.5, 1].includes(cond)) return res.status(400).json({ error: 'conditionScore must be 1 (sealed), 0.5 (minor wear) or 0 (damaged)' });
      if (med.controlled && !pharmacistReviewed) return res.status(400).json({ error: 'Controlled drug: pharmacist-level review is mandatory before verification' });
      if (cond === 0) { med.status = 'rejected'; med.conditionScore = 0; med.reviewNote = (note || '') + ' [damaged packaging - rejected outright]'; }
      else { med.status = 'verified'; med.conditionScore = cond; med.verifiedAt = new Date(); if (note) med.reviewNote = note; }
    } else { med.status = 'rejected'; med.reviewNote = note || 'Rejected by center'; }
    await med.save();
    await notify(med.donorId, 'verification', `${med.medicineName} was ${med.status === 'verified' ? 'VERIFIED' : 'REJECTED'} by ${center.orgName}.`);
    res.json(med);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// Receiver search: verified, non-expired, in radius; sorted by MFSSS (or nearest/expiry for comparison)
router.get('/search', auth('receiver', 'admin'), async (req, res) => {
  try {
    const cfgS = await getConfig();
    const lat = parseFloat(req.query.lat ?? req.user.latitude), lng = parseFloat(req.query.lng ?? req.user.longitude);
    if (isNaN(lat) || isNaN(lng)) return res.status(400).json({ error: 'Location required (set your location first)' });
    const radius = parseFloat(req.query.radius) || cfgS.defaultRadiusKm;
    const sort = req.query.sort || 'mfsss';
    const where = { status: 'verified', quantity: { [Op.gt]: 0 }, expiryDate: { [Op.gt]: todayStr() } };
    if (req.query.q) where.medicineName = { [Op.like]: `%${req.query.q}%` };
    const rows = await Medicine.findAll({ where, include: [{ model: CollectionCenter, where: { verifiedByAdmin: true } }, { model: User, as: 'donor', attributes: ['id', 'name'] }] });
    const cache = {}; const out = [];
    for (const m of rows) {
      const d = haversineKm(lat, lng, m.CollectionCenter.latitude, m.CollectionCenter.longitude);
      if (d === null || d > radius) continue;
      const days = daysBetween(m.expiryDate);
      if (days <= cfgS.removalThresholdDays) continue;                    // safety gate
      const mf = computeMfsss({ daysRemaining: days, trust: await trustFor(m.donorId, cache), condition: m.conditionScore ?? 0, distanceKm: d }, { ...cfgS, searchRadiusKm: radius });
      out.push({ id: m.id, medicineName: m.medicineName, batchNo: m.batchNo, expiryDate: m.expiryDate, quantity: m.quantity, daysRemaining: days,
        conditionScore: m.conditionScore, controlled: m.controlled, donor: m.donor.name, center: { id: m.CollectionCenter.id, orgName: m.CollectionCenter.orgName, address: m.CollectionCenter.address },
        distanceKm: Math.round(d * 10) / 10, mfsss: mf.score, parts: mf.parts, points: mf.points, trust: Math.round(mf.parts.trust * 100) / 100 });
    }
    const sorters = { mfsss: (a, b) => b.mfsss - a.mfsss, distance: (a, b) => a.distanceKm - b.distanceKm, expiry: (a, b) => a.daysRemaining - b.daysRemaining };
    out.sort(sorters[sort] || sorters.mfsss);
    res.json({ sort, radius, weights: cfgS.weights, results: out });
  } catch (e) { res.status(500).json({ error: e.message }); }
});
module.exports = router;
