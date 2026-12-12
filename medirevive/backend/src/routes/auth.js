const router = require('express').Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { User, CollectionCenter, Alert } = require('../models');
const auth = require('../middleware/auth');
const cfg = require('../config');

const safe = (u, center) => ({ id: u.id, name: u.name, email: u.email, role: u.role, phone: u.phone,
  latitude: u.latitude, longitude: u.longitude, available: u.available, center: center || undefined });
const sign = (u) => jwt.sign({ id: u.id, role: u.role }, cfg.jwtSecret, { expiresIn: '12h' });

router.post('/register', async (req, res) => {
  try {
    const { name, email, password, role, phone, latitude, longitude, orgName, registrationNumber, address } = req.body;
    if (!name || !email || !password || !role) return res.status(400).json({ error: 'name, email, password and role are required' });
    if (!['donor', 'receiver', 'center', 'agent'].includes(role)) return res.status(400).json({ error: 'Invalid role' });
    if (password.length < 6) return res.status(400).json({ error: 'Password must be at least 6 characters' });
    if (await User.findOne({ where: { email: email.toLowerCase() } })) return res.status(409).json({ error: 'Email already registered' });
    const user = await User.create({ name, email: email.toLowerCase(), password: await bcrypt.hash(password, 10), role, phone,
      latitude: latitude === '' ? null : latitude, longitude: longitude === '' ? null : longitude });
    let center = null;
    if (role === 'center') {
      center = await CollectionCenter.create({ userId: user.id, orgName: orgName || name, registrationNumber, address,
        latitude: user.latitude, longitude: user.longitude, verifiedByAdmin: false });
    }
    res.json({ token: sign(user), user: safe(user, center) });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

router.post('/login', async (req, res) => {
  try {
    const user = await User.findOne({ where: { email: (req.body.email || '').toLowerCase() } });
    if (!user || !(await bcrypt.compare(req.body.password || '', user.password))) return res.status(401).json({ error: 'Invalid email or password' });
    const center = user.role === 'center' ? await CollectionCenter.findOne({ where: { userId: user.id } }) : null;
    res.json({ token: sign(user), user: safe(user, center) });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

router.get('/me', auth(), async (req, res) => {
  const center = req.user.role === 'center' ? await CollectionCenter.findOne({ where: { userId: req.user.id } }) : null;
  res.json({ user: safe(req.user, center) });
});

router.put('/me/location', auth(), async (req, res) => {
  const { latitude, longitude } = req.body;
  if (isNaN(latitude) || isNaN(longitude)) return res.status(400).json({ error: 'Valid latitude/longitude required' });
  await req.user.update({ latitude, longitude });
  res.json({ user: safe(req.user) });
});
router.put('/me/availability', auth('agent'), async (req, res) => {
  await req.user.update({ available: !!req.body.available });
  res.json({ user: safe(req.user) });
});

router.get('/alerts', auth(), async (req, res) => {
  res.json(await Alert.findAll({ where: { userId: req.user.id }, order: [['createdAt', 'DESC']], limit: 30 }));
});
router.post('/alerts/read', auth(), async (req, res) => {
  await Alert.update({ read: true }, { where: { userId: req.user.id } }); res.json({ ok: true });
});
module.exports = router;
