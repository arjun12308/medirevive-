import React, { useEffect, useState } from 'react';
import { api } from '../api.js';
import { Badge, Msg, useFlash } from '../common.jsx';

const empty = { medicineName: '', batchNo: '', expiryDate: '', quantity: 1, centerId: '', ocrText: '', imagePath: '' };

export default function Donor({ tab }) {
  const [f, setF] = useState(empty); const [centers, setCenters] = useState([]); const [mine, setMine] = useState([]);
  const [img, setImg] = useState(null); const [slip, setSlip] = useState(null); const [elig, setElig] = useState(null);
  const [busy, setBusy] = useState(false); const [m, flash] = useFlash();
  const load = () => { api('/medicines/mine').then(setMine); api('/medicines/centers').then(setCenters); };
  useEffect(load, []);
  const apply = (d) => { setF((p) => ({ ...p, medicineName: d.medicineName || p.medicineName, batchNo: d.batchNo || p.batchNo, expiryDate: d.expiryDate || p.expiryDate, ocrText: d.text ?? p.ocrText, imagePath: d.imagePath || p.imagePath })); setElig(d.eligibility); };
  const runOcr = async (file) => {
    setImg(file); setBusy(true); flash.clear();
    try { const fd = new FormData(); fd.append('image', file); const d = await api('/medicines/ocr', { method: 'POST', form: fd }); apply(d); flash.ok('AI-OCR extracted the medicine details - please review them.'); }
    catch (e) { flash.err(e.message); } finally { setBusy(false); }
  };
  const reparse = async () => { try { apply(await api('/medicines/parse-text', { method: 'POST', body: { text: f.ocrText } })); flash.ok('Fields re-parsed from text'); } catch (e) { flash.err(e); } };
  const submit = async (e) => {
    e.preventDefault(); flash.clear();
    try {
      const fd = new FormData(); Object.entries(f).forEach(([k, v]) => fd.append(k, v));
      if (img) fd.append('image', img); if (slip) fd.append('slip', slip);
      await api('/medicines', { method: 'POST', form: fd });
      flash.ok('Listing submitted. A verified collection center will review it.'); setF(empty); setImg(null); setSlip(null); setElig(null); load();
    } catch (x) { flash.err(x); }
  };
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  if (tab === 'mine') return (<div className="card"><h2>My listings</h2><Msg {...m} />
    <table><thead><tr><th>Medicine</th><th>Batch</th><th>Expiry</th><th>Qty</th><th>Center</th><th>Status</th><th>Note</th></tr></thead>
      <tbody>{mine.map((x) => <tr key={x.id}><td><b>{x.medicineName}</b>{x.controlled && <> <span className="badge b-controlled">controlled</span></>}</td><td>{x.batchNo}</td><td>{x.expiryDate}</td><td>{x.quantity}</td><td>{x.CollectionCenter?.orgName}</td><td><Badge s={x.status} /></td><td className="muted">{x.reviewNote}</td></tr>)}</tbody></table></div>);

  return (<div className="grid g2">
    <form className="card" onSubmit={submit}>
      <h2>Donate unused medicine</h2>
      <div className="muted">Step 1 - Upload a clear photo of the strip/bottle. AI-OCR reads the name, batch and expiry for you.</div>
      <label>Strip / bottle photo</label><input type="file" accept="image/*" onChange={(e) => e.target.files[0] && runOcr(e.target.files[0])} />
      {busy && <div className="warnbox">Reading photo with OCR... (first run downloads language data)</div>}
      <label>OCR text (editable - paste text here if you have no photo, then click Re-parse)</label>
      <textarea value={f.ocrText} onChange={set('ocrText')} placeholder={'PARACETAMOL TABLETS IP 500 mg\nB.No: PCT2417\nExp: 08/2027'} />
      <button type="button" className="btn sm alt" onClick={reparse}>Re-parse fields from text</button>
      {elig?.reason && <div className={elig.blocked ? 'err' : 'warnbox'}><b>Eligibility check:</b> {elig.reason}</div>}
      <h3 style={{ marginTop: 16 }}>Step 2 - Confirm details</h3>
      <label>Medicine name</label><input value={f.medicineName} onChange={set('medicineName')} required />
      <div className="row"><div><label>Batch number</label><input value={f.batchNo} onChange={set('batchNo')} /></div><div><label>Expiry date</label><input type="date" value={f.expiryDate} onChange={set('expiryDate')} required /></div><div><label>Quantity</label><input type="number" min="1" value={f.quantity} onChange={set('quantity')} /></div></div>
      <label>Verified collection center</label>
      <select value={f.centerId} onChange={set('centerId')} required><option value="">Select center...</option>{centers.map((c) => <option key={c.id} value={c.id}>{c.orgName} - {c.address}</option>)}</select>
      {elig?.controlled && <><label>Prescription slip (recommended for controlled drugs)</label><input type="file" accept="image/*" onChange={(e) => setSlip(e.target.files[0])} /></>}
      <Msg {...m} /><button className="btn" style={{ marginTop: 12 }}>Submit for verification</button>
    </form>
    <div className="card"><h3>How your donation is protected</h3>
      <ol className="muted" style={{ lineHeight: 1.8 }}><li>AI-OCR reads name, batch and expiry from your photo</li><li>Eligibility check flags controlled drugs and blocks cold-chain items (insulin, vaccines)</li><li>A verified NGO/pharmacy inspects it and scores packaging condition</li><li>Expiry-Alert Engine removes unsafe stock automatically every 24h</li><li>Receivers see the safest, most suitable medicine first (MFSSS)</li><li>A delivery agent collects and hands it over</li></ol></div>
  </div>);
}
