// Stage 2 - Prescription / Eligibility check (configurable keyword + category lookup, advisory to the Center)
const CONTROLLED = ['alprazolam','clonazepam','diazepam','lorazepam','zolpidem','tramadol','tapentadol','morphine','codeine',
  'oxycodone','fentanyl','methylphenidate','pregabalin','gabapentin','phenobarbital','buprenorphine','nitrazepam','escitalopram'];
const BLOCKED = { insulin: 'cold-chain product', vaccine: 'cold-chain product', 'eye drop': 'opened/sterile product risk', injection: 'sterile injectable - not accepted' };

function checkEligibility(name = '') {
  const n = name.toLowerCase();
  const controlled = CONTROLLED.find((c) => n.includes(c));
  const blockedKey = Object.keys(BLOCKED).find((b) => n.includes(b));
  return {
    controlled: !!controlled,
    matched: controlled || null,
    blocked: !!blockedKey,
    reason: blockedKey ? `${blockedKey}: ${BLOCKED[blockedKey]} (cold-chain / sterility cannot be verified)` :
            controlled ? `Controlled / prescription-only substance (${controlled}) - mandatory pharmacist review before verification` : null
  };
}
module.exports = { checkEligibility };
