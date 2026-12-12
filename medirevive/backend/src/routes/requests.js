const router = require('express').Router();
const { Op } = require('sequelize');
const { Request, Medicine, CollectionCenter, User, sequelize } = require('../models');
const auth = require('../middleware/auth');
const { haversineKm } = require('../services/haversine');
const { notify, todayStr } = require('../services/common');

const log = (r, status, by) => [...(r.history || []), { status, at: new Date().toISOString(), by }];
const full = [{ model: Medicine, include: [CollectionCenter] }, { model: User, as: 'receiver', attributes: ['id', 'name', 'phone', 'latitude', 'longitude'] }, { model: User, as: 'agent', attributes: ['id', 'name', 'phone'] }];

// Nearest available delivery agent (Haversine) to the pickup point (collection center)
async function assignNearestAgent(request, center) {
  const agents = await User.findAll({ where: { role: 'agent', available: true } });
  let best = null, bd = Infinity;
  for (const a of agents) { const d = haversineKm(center.latitude, center.longitude, a.latitude, a.longitude); if (d !== null && d < bd) { best = a; bd = d; } }
  if (!best) return null;
  request.deliveryAgentId = best.id; request.history = log(request, `agent_assigned:${best.name}`, 'system'); await request.save();
  await notify(best.id, 'delivery', `New pickup: collect from ${center.orgName} and deliver to receiver (${Math.round(bd * 10) / 10} km away).`);
  return best;
}

router.post('/', auth('receiver'), async (req, res) => {
  try {
    const med = await Medicine.findByPk(req.body.medicineId, { include: [CollectionCenter] });
    const qty = parseInt(req.body.quantity, 10) || 1;
    if (!med || med.status !== 'verified') return res.status(400).json({ error: 'Only verified listings can be requested' });
    if (med.expiryDate <= todayStr()) return res.status(400).json({ error: 'Listing expired' });
    if (qty < 1 || qty > med.quantity) return res.status(400).json({ error: `Quantity must be 1-${med.quantity}` });
    const r = await Request.create({ receiverId: req.user.id, medicineId: med.id, quantityRequested: qty, status: 'requested', history: [{ status: 'requested', at: new Date().toISOString(), by: req.user.name }] });
    await notify(med.CollectionCenter.userId, 'request', `${req.user.name} requested ${qty} x ${med.medicineName}`);
    res.json(r);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

router.get('/mine', auth('receiver'), async (req, res) => res.json(await Request.findAll({ where: { receiverId: req.user.id }, include: full, order: [['createdAt', 'DESC']] })));

router.get('/center', auth('center'), async (req, res) => {
  const center = await CollectionCenter.findOne({ where: { userId: req.user.id } });
  if (!center) return res.json([]);
  const all = await Request.findAll({ include: full, order: [['createdAt', 'DESC']] });
  res.json(all.filter((r) => r.Medicine && r.Medicine.centerId === center.id));
});

router.get('/agent', auth('agent'), async (req, res) => res.json(await Request.findAll({ where: { deliveryAgentId: req.user.id }, include: full, order: [['createdAt', 'DESC']] })));

// Center approves / rejects; approval reserves stock and auto-assigns the nearest agent
router.post('/:id/decision', auth('center'), async (req, res) => {
  const t = await sequelize.transaction();
  try {
    const center = await CollectionCenter.findOne({ where: { userId: req.user.id } });
    const r = await Request.findByPk(req.params.id, { include: [Medicine], transaction: t });
    if (!r || !center || r.Medicine.centerId !== center.id) { await t.rollback(); return res.status(404).json({ error: 'Request not found for your center' }); }
    if (r.status !== 'requested') { await t.rollback(); return res.status(400).json({ error: 'Request already processed' }); }
    if (req.body.decision === 'approve') {
      const med = r.Medicine;
      if (med.status !== 'verified' || med.quantity < r.quantityRequested) { await t.rollback(); return res.status(400).json({ error: 'Stock no longer available (expired or insufficient quantity)' }); }
      med.quantity -= r.quantityRequested;                                // quantity 0 hides the listing from search
      await med.save({ transaction: t });
      r.status = 'approved'; r.history = log(r, 'approved', center.orgName); await r.save({ transaction: t });
      await t.commit();
      const agent = await assignNearestAgent(r, center);
      await notify(r.receiverId, 'request', `Your request for ${med.medicineName} was APPROVED${agent ? '; agent ' + agent.name + ' assigned' : ' (awaiting delivery agent)'}.`);
      return res.json(await Request.findByPk(r.id, { include: full }));
    }
    r.status = 'rejected'; r.history = log(r, 'rejected', center.orgName); await r.save({ transaction: t }); await t.commit();
    await notify(r.receiverId, 'request', 'Your medicine request was rejected by the center.');
    res.json(r);
  } catch (e) { await t.rollback().catch(() => {}); res.status(500).json({ error: e.message }); }
});

router.post('/:id/assign-agent', auth('center'), async (req, res) => {
  const center = await CollectionCenter.findOne({ where: { userId: req.user.id } });
  const r = await Request.findByPk(req.params.id, { include: [Medicine] });
  if (!r || r.Medicine.centerId !== center.id || r.status !== 'approved') return res.status(400).json({ error: 'Request not approvable for assignment' });
  const a = await assignNearestAgent(r, center);
  if (!a) return res.status(404).json({ error: 'No available delivery agent right now' });
  res.json(await Request.findByPk(r.id, { include: full }));
});

router.post('/:id/agent-status', auth('agent'), async (req, res) => {
  const r = await Request.findOne({ where: { id: req.params.id, deliveryAgentId: req.user.id }, include: [Medicine] });
  if (!r) return res.status(404).json({ error: 'Not your delivery' });
  const next = req.body.status;
  const ok = (r.status === 'approved' && next === 'picked_up') || (r.status === 'picked_up' && next === 'delivered');
  if (!ok) return res.status(400).json({ error: `Cannot move from ${r.status} to ${next}` });
  r.status = next; r.history = log(r, next, req.user.name); await r.save();
  await notify(r.receiverId, 'delivery', `Your medicine is now ${next.replace('_', ' ')}.`);
  res.json(await Request.findByPk(r.id, { include: full }));
});
module.exports = router;
