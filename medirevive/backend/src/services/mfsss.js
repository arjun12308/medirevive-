// Multi-Factor Safety and Suitability Score (MFSSS)
// MFSSS = 100 x (w1*Sshelf + w2*Strust + w3*Scondition + w4*Sdistance), w1+w2+w3+w4 = 1, each S in [0,1]
const clamp01 = (x) => Math.max(0, Math.min(1, x));
const sShelf = (daysRemaining, Dmax = 180) => clamp01(daysRemaining / Dmax);
const sDistance = (d, dmax = 25) => (d === null || d === undefined ? 0 : clamp01(1 - d / dmax));
const sTrust = (good, total) => (total > 0 ? clamp01(good / total) : 0.5); // neutral 0.5 for first-time donors

function computeMfsss({ daysRemaining, trust, condition, distanceKm }, cfg) {
  const w = cfg.weights;
  const parts = {
    shelf: sShelf(daysRemaining, cfg.shelfHorizonDays),
    trust: clamp01(trust),
    condition: clamp01(condition),
    distance: sDistance(distanceKm, cfg.searchRadiusKm || cfg.defaultRadiusKm)
  };
  const weighted = {
    shelf: w.shelf * parts.shelf, trust: w.trust * parts.trust,
    condition: w.condition * parts.condition, distance: w.distance * parts.distance
  };
  const total = 100 * (weighted.shelf + weighted.trust + weighted.condition + weighted.distance);
  const r1 = (x) => Math.round(x * 10) / 10;
  return {
    score: r1(total),
    parts: Object.fromEntries(Object.entries(parts).map(([k, v]) => [k, Math.round(v * 1000) / 1000])),
    points: Object.fromEntries(Object.entries(weighted).map(([k, v]) => [k, r1(v * 100)]))
  };
}
module.exports = { computeMfsss, sShelf, sDistance, sTrust };
