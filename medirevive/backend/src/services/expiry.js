// Stage 4 - Expiry-Alert Engine (independent scheduled job). Hard eligibility gate BEFORE MFSSS ranking.
const cron = require('node-cron');
const { Op } = require('sequelize');
const { Medicine } = require('../models');
const { getConfig, daysBetween, notify } = require('./common');

async function runDailyExpiryCheck({ asOf = null, trigger = 'cron' } = {}) {
  const { ExpiryLog } = require('../models');
  const cfg = await getConfig();
  const today = asOf ? new Date(asOf + 'T00:00:00Z') : new Date();
  const todayIso = today.toISOString().slice(0, 10);
  const meds = await Medicine.findAll({ where: { status: { [Op.in]: ['pending', 'verified'] } } });
  let removed = 0, reminded = 0; const details = [];
  for (const m of meds) {                                   // verified OR still pending - independent of human review
    const days = daysBetween(m.expiryDate, today);
    if (days <= cfg.removalThresholdDays) {
      m.status = 'expired_removed'; await m.save(); removed++;
      details.push({ id: m.id, name: m.medicineName, days, action: 'expired_removed' });
      await notify(m.donorId, 'expiry_removed', `${m.medicineName} (batch ${m.batchNo || '-'}) was auto-removed: ${days <= 0 ? 'expired' : days + ' day(s) of shelf life left'}.`);
    } else if (days <= cfg.reminderWindowDays && !m.reminderSent) {
      m.reminderSent = true; await m.save(); reminded++;
      details.push({ id: m.id, name: m.medicineName, days, action: 'reminder_queued' });
      await notify(m.donorId, 'expiry_reminder', `${m.medicineName} expires in ${days} days - donate/hand over soon.`);
    }
  }
  const log = await ExpiryLog.create({ runDate: todayIso, scanned: meds.length, removed, reminded, trigger, details });
  return log;
}
function startExpiryScheduler(cronExpr) {
  cron.schedule(cronExpr, () => runDailyExpiryCheck({ trigger: 'cron' }).catch((e) => console.error('Expiry job failed', e)));
  console.log(`[Expiry-Alert Engine] scheduled (${cronExpr}) - runs independent of HTTP traffic`);
}
module.exports = { runDailyExpiryCheck, startExpiryScheduler };
