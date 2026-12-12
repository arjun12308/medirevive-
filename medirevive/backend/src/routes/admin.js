const router = require('express').Router();
const { Op } = require('sequelize');
const { User, CollectionCenter, Medicine, Request, ExpiryLog } = require('../models');
const auth = require('../middleware/auth');
const { getConfig, saveConfig, notify, daysBetween } = require('../services/common');
const { runDailyExpiryCheck } = require('../services/expiry');

router.use(auth('admin'));

router.get('/stats', async (req, res) => {
  const meds = await Medicine.findAll({ attributes: ['status', 'expiryDate', 'quantity'] });
  const byStatus = {}; meds.forEach((m) => { byStatus[m.status] = (byStatus[m.status] || 0) + 1; });
  const reqs = await Request.findAll({ attributes: ['status'] }); const reqBy = {}; reqs.forEach((r) => { reqBy[r.status] = (reqBy[r.status] || 0) + 1; });
  const live = meds.filter((m) => m.status === 'verified' && m.quantity > 0);
  const avgShelf = live.length ? Math.round(live.reduce((s, m) => s + daysBetween(m.expiryDate), 0) / live.length) : 0;
  res.json({
    users: await User.count(), centers: await CollectionCenter.count(), pendingCenters: await CollectionCenter.count({ where: { verifiedByAdmin: false } }),
    listings: meds.length, liveUnits: live.reduce((s, m) => s + m.quantity, 0), avgShelfDays: avgShelf, byStatus, requestsByStatus: reqBy,
    nearExpiryAvoided: byStatus.expired_removed || 0
  });
});
router.get('/centers', async (req, res) => res.json(await CollectionCenter.findAll({ include: [{ model: User, attributes: ['name', 'email', 'phone'] }], order: [['createdAt', 'DESC']] })));
router.post('/centers/:id/verify', async (req, res) => {
  const c = await CollectionCenter.findByPk(req.params.id);
  if (!c) return res.status(404).json({ error: 'Center not found' });
  c.verifiedByAdmin = req.body.verified !== false; await c.save();
  await notify(c.userId, 'center', c.verifiedByAdmin ? 'Your center was VERIFIED by Admin. You can now verify listings.' : 'Your center verification was revoked.');
  res.json(c);
});
router.get('/users', async (req, res) => res.json(await User.findAll({ attributes: ['id', 'name', 'email', 'role', 'phone'], order: [['id', 'ASC']] })));

router.get('/settings', async (req, res) => res.json(await getConfig()));
router.put('/settings', async (req, res) => {
  const { weights, removalThresholdDays, reminderWindowDays, shelfHorizonDays, defaultRadiusKm } = req.body;
  const patch = {};
  if (weights) {
    const w = { shelf: +weights.shelf, trust: +weights.trust, condition: +weights.condition, distance: +weights.distance };
    const sum = w.shelf + w.trust + w.condition + w.distance;
    if (Object.values(w).some((x) => isNaN(x) || x < 0) || Math.abs(sum - 1) > 0.001) return res.status(400).json({ error: `Weights must be non-negative and sum to 1 (currently ${sum.toFixed(3)})` });
    patch.weights = w;
  }
  [['removalThresholdDays', removalThresholdDays], ['reminderWindowDays', reminderWindowDays], ['shelfHorizonDays', shelfHorizonDays], ['defaultRadiusKm', defaultRadiusKm]]
    .forEach(([k, v]) => { if (v !== undefined && v !== '' && !isNaN(v) && +v >= 0) patch[k] = +v; });
  res.json(await saveConfig(patch));
});

router.post('/expiry/run', async (req, res) => res.json(await runDailyExpiryCheck({ asOf: req.body.asOf || null, trigger: req.body.asOf ? `manual (simulated ${req.body.asOf})` : 'manual' })));
router.get('/expiry/logs', async (req, res) => res.json(await ExpiryLog.findAll({ order: [['createdAt', 'DESC']], limit: 15 })));

router.post('/reset-demo', async (req, res) => { const { seed } = require('../seed'); await seed(); res.json({ ok: true }); });
module.exports = router;
