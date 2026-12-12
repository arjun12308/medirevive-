const assert = require('assert');
const { haversineKm } = require('../src/services/haversine');
const { computeMfsss } = require('../src/services/mfsss');
const { parseMedicineText } = require('../src/services/ocr');
const { checkEligibility } = require('../src/services/eligibility');
const cfg = require('../src/config').defaults;
const C = { ...cfg, searchRadiusKm: 25 };

const d = haversineKm(28.6139, 77.2090, 19.0760, 72.8777); // Delhi -> Mumbai ~1150 km
assert(d > 1100 && d < 1200, 'haversine distance');

const base = { trust: 0.5, condition: 1, distanceKm: 5 };
assert(computeMfsss({ ...base, daysRemaining: 150 }, C).score > computeMfsss({ ...base, daysRemaining: 30 }, C).score, 'shelf');
const b2 = { trust: 0.5, condition: 1, daysRemaining: 90 };
assert(computeMfsss({ ...b2, distanceKm: 2 }, C).score > computeMfsss({ ...b2, distanceKm: 20 }, C).score, 'distance');
const near = computeMfsss({ daysRemaining: 22, trust: 0.33, condition: 0.5, distanceKm: 2 }, C).score;
const far = computeMfsss({ daysRemaining: 160, trust: 0.9, condition: 1, distanceKm: 18 }, C).score;
assert(far > near, 'MFSSS differs from nearest-first');
assert(computeMfsss({ daysRemaining: 999, trust: 1, condition: 1, distanceKm: 0 }, C).score === 100, 'max 100');

let p = parseMedicineText('PARACETAMOL TABLETS IP 500 mg\nB.No: PCT2417\nMfg: 03/2025  Exp: 08/2027\nMRP Rs 30');
assert.strictEqual(p.batchNo, 'PCT2417'); assert.strictEqual(p.expiryDate, '2027-08-31'); assert(/Paracetamol/i.test(p.medicineName));
p = parseMedicineText('Metformin 500mg\nBatch No. MF-9981\nEXP: AUG 2026');
assert.strictEqual(p.expiryDate, '2026-08-31'); assert.strictEqual(p.batchNo, 'MF-9981');
p = parseMedicineText('Cetirizine 10 mg\nLot A77B1\nExpiry Date 31/12/2026');
assert.strictEqual(p.expiryDate, '2026-12-31');

assert(checkEligibility('Tramadol 50mg').controlled);
assert(checkEligibility('Insulin Glargine').blocked);
assert(!checkEligibility('Paracetamol 500mg').controlled);
console.log('All core tests passed (haversine, MFSSS, OCR parsing, eligibility).');
