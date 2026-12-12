const { Setting, Alert, Medicine } = require('../models');
const cfg = require('../config');

const todayStr = (d = new Date()) => d.toISOString().slice(0, 10);
const daysBetween = (isoDate, asOf = new Date()) => {
  const a = new Date(isoDate + 'T00:00:00Z').getTime();
  const b = new Date(todayStr(asOf) + 'T00:00:00Z').getTime();
  return Math.round((a - b) / 86400000);
};
async function getConfig() {
  const row = await Setting.findByPk('config');
  const v = row ? row.value : {};
  return { ...cfg.defaults, ...v, weights: { ...cfg.defaults.weights, ...(v.weights || {}) } };
}
async function saveConfig(patch) {
  const cur = await getConfig();
  const next = { ...cur, ...patch, weights: { ...cur.weights, ...(patch.weights || {}) } };
  await Setting.upsert({ key: 'config', value: next });
  return next;
}
const notify = (userId, type, message) => Alert.create({ userId, type, message });

// Trust score = verified/fulfilled prior listings / total prior (non-pending) listings; neutral 0.5 for first-timers
async function trustFor(donorId, cache = {}) {
  if (cache[donorId] !== undefined) return cache[donorId];
  const rows = await Medicine.findAll({ where: { donorId }, attributes: ['status'] });
  const settled = rows.filter((r) => r.status !== 'pending');
  const good = settled.filter((r) => ['verified', 'delivered'].includes(r.status)).length;
  cache[donorId] = settled.length ? Math.max(0, Math.min(1, good / settled.length)) : 0.5;
  return cache[donorId];
}
module.exports = { todayStr, daysBetween, getConfig, saveConfig, notify, trustFor };
