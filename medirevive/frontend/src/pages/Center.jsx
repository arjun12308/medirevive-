import React, { useEffect, useState } from 'react';
import { api } from '../api.js';
import { Badge, Msg, Timeline, useFlash } from '../common.jsx';

function VerifyCard({ x, done, flash }) {
  const [cond, setCond] = useState('1'); const [note, setNote] = useState(''); const [pharm, setPharm] = useState(false);
  const act = async (decision) => { try { await api(`/medicines/${x.id}/verify`, { method: 'POST', body: { decision, conditionScore: cond, note, pharmacistReviewed: pharm } }); flash.ok(`Listing ${decision === 'approve' ? 'processed' : 'rejected'}`); done(); } catch (e) { flash.err(e); } };
  return (<div className="card"><h3>{x.medicineName} {x.controlled && <span className="badge b-controlled">controlled</span>}</h3>
    <div className="muted">Batch {x.batchNo || '-'} · expires {x.expiryDate} ({x.daysRemaining} days) · qty {x.quantity} · donor {x.donor?.name} · donor trust {Math.round(x.donorTrust * 100)}%</div>
    {x.reviewNote && <div className="warnbox">{x.reviewNote}</div>}
    {x.imagePath && <a href={'/uploads/' + x.imagePath} target="_blank" rel="noreferrer">View uploaded photo</a>} {x.slipPath && <> · <a href={'/uploads/' + x.slipPath} target="_blank" rel="noreferrer">View prescription slip</a></>}
    <div className="row"><div><label>Packaging condition</label><select value={cond} onChange={(e) => setCond(e.target.value)}><option value="1">Sealed / intact (1.0)</option><option value="0.5">Minor wear (0.5)</option><option value="0">Damaged (0) - rejects</option></select></div>
      <div><label>Note</label><input value={note} onChange={(e) => setNote(e.target.value)} /></div></div>
    {x.controlled && <label style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 14, color: '#a3321f' }}><input type="checkbox" style={{ width: 18 }} checked={pharm} onChange={(e) => setPharm(e.target.checked)} /> Pharmacist-level review completed (mandatory)</label>}
    <div className="row" style={{ marginTop: 10 }}><button className="btn fit" onClick={() => act('approve')}>Verify</button><button className="btn warn fit" onClick={() => act('reject')}>Reject</button></div></div>);
}

export default function Center({ user, tab }) {
  const [fresh, setFresh] = useState(user.center);
  const [q, setQ] = useState([]); const [reqs, setReqs] = useState([]); const [stock, setStock] = useState([]); const [m, flash] = useFlash();
  const load = () => { api('/medicines/pending').then(setQ).catch(flash.err); api('/requests/center').then(setReqs).catch(() => {}); api('/medicines/center-stock').then(setStock).catch(() => {}); };
  useEffect(() => { load(); api('/auth/me').then((d) => setFresh(d.user.center)); }, [tab]);
  const verified = fresh?.verifiedByAdmin;
  const decide = async (id, decision) => { try { await api(`/requests/${id}/decision`, { method: 'POST', body: { decision } }); flash.ok('Request ' + decision + 'd'); load(); } catch (e) { flash.err(e); } };
  const assign = async (id) => { try { await api(`/requests/${id}/assign-agent`, { method: 'POST' }); flash.ok('Agent assigned'); load(); } catch (e) { flash.err(e); } };

  const banner = !verified && <div className="warnbox">Your center is <b>awaiting Admin verification</b>. You can receive listings only after approval.</div>;
  if (tab === 'requests') return (<div className="card"><h2>Receiver requests</h2>{banner}<Msg {...m} />
    {reqs.length === 0 && <div className="muted">No requests yet.</div>}
    {reqs.map((r) => <div key={r.id} style={{ borderBottom: '1px solid #eef3f1', padding: '10px 0' }}>
      <b>{r.quantityRequested} x {r.Medicine?.medicineName}</b> <Badge s={r.status} /> <span className="muted">receiver {r.receiver?.name} ({r.receiver?.phone || '-'}){r.agent ? ` · agent ${r.agent.name}` : ''}</span>
      <Timeline h={r.history} />
      <div className="row" style={{ marginTop: 6 }}>
        {r.status === 'requested' && <><button className="btn sm fit" onClick={() => decide(r.id, 'approve')}>Approve &amp; auto-assign nearest agent</button><button className="btn warn sm fit" onClick={() => decide(r.id, 'reject')}>Reject</button></>}
        {r.status === 'approved' && !r.agent && <button className="btn gold sm fit" onClick={() => assign(r.id)}>Assign nearest agent</button>}</div></div>)}</div>);
  if (tab === 'stock') return (<div className="card"><h2>Center stock</h2><table><thead><tr><th>Medicine</th><th>Expiry</th><th>Qty</th><th>Condition</th><th>Status</th></tr></thead>
    <tbody>{stock.map((x) => <tr key={x.id}><td>{x.medicineName}</td><td>{x.expiryDate}</td><td>{x.quantity}</td><td>{x.conditionScore ?? '-'}</td><td><Badge s={x.status} /></td></tr>)}</tbody></table></div>);
  return (<div><h2>Verification queue - {fresh?.orgName}</h2>{banner}<Msg {...m} />
    {q.length === 0 && <div className="card muted">No pending listings.</div>}
    <div className="grid g2">{q.map((x) => <VerifyCard key={x.id} x={x} done={load} flash={flash} />)}</div></div>);
}
