// Stage 1 - AI-OCR extraction: Tesseract OCR + pattern parsing of name / batch / expiry
const MONTHS = { jan:1,feb:2,mar:3,apr:4,may:5,jun:6,jul:7,aug:8,sep:9,oct:10,nov:11,dec:12 };
const pad = (n) => String(n).padStart(2, '0');
const lastDay = (y, m) => new Date(y, m, 0).getDate();
const fullYear = (y) => (y < 100 ? 2000 + y : y);

function parseExpiry(text) {
  const re = /(?:exp(?:iry)?\.?(?:\s*date)?|use\s*before|best\s*before)\s*[:\-.]?\s*([A-Za-z]{3,9}[\s.\-\/,]*\d{2,4}|\d{1,2}\s*[\/\-.]\s*\d{2,4}(?:\s*[\/\-.]\s*\d{2,4})?)/i;
  const m = text.match(re);
  if (!m) return null;
  const raw = m[1].trim();
  const named = raw.match(/^([A-Za-z]{3,9})[\s.\-\/,]*(\d{2,4})$/);
  if (named) {
    const mon = MONTHS[named[1].slice(0, 3).toLowerCase()];
    if (!mon) return null;
    const y = fullYear(+named[2]);
    return `${y}-${pad(mon)}-${pad(lastDay(y, mon))}`;
  }
  const nums = raw.split(/[\/\-.]/).map((s) => parseInt(s.trim(), 10));
  if (nums.length === 3) { const [d, mo, y] = nums; const yy = fullYear(y); return mo >= 1 && mo <= 12 ? `${yy}-${pad(mo)}-${pad(d)}` : null; }
  if (nums.length === 2) { const [mo, y] = nums; const yy = fullYear(y); return mo >= 1 && mo <= 12 ? `${yy}-${pad(mo)}-${pad(lastDay(yy, mo))}` : null; }
  return null;
}
function parseBatch(text) {
  const m = text.match(/(?:b\.?\s*no\.?|batch(?:\s*no\.?)?|lot)\s*[:\-.]?\s*([A-Z0-9][A-Z0-9\-\/]{2,})/i);
  return m ? m[1].toUpperCase() : null;
}
function parseName(text) {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter((l) => l.length >= 4);
  const skip = /(exp|batch|b\.?\s*no|mfg|mrp|price|lot|manufactur|marketed|store|keep|schedule|rx|each)/i;
  const dose = /\b\d+(\.\d+)?\s?(mg|mcg|ml|g)\b/i;
  const cands = lines.filter((l) => /[A-Za-z]{4,}/.test(l) && !skip.test(l));
  const pick = cands.find((l) => dose.test(l)) || cands[0];
  if (!pick) return null;
  return pick.replace(/[^A-Za-z0-9 .\-\/]/g, ' ').replace(/\s+/g, ' ').trim().toLowerCase().replace(/\b([a-z])/g, (c) => c.toUpperCase());
}
function parseMedicineText(text = '') {
  return { medicineName: parseName(text), batchNo: parseBatch(text), expiryDate: parseExpiry(text) };
}
async function recognizeImage(buffer) {
  const { createWorker } = require('tesseract.js');
  const worker = await createWorker('eng');
  try { const { data } = await worker.recognize(buffer); return data.text || ''; }
  finally { await worker.terminate(); }
}
module.exports = { parseMedicineText, parseExpiry, parseBatch, parseName, recognizeImage };
