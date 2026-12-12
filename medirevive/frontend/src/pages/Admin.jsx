import React, { useEffect, useState } from 'react';
import { api } from '../api.js';
import { Msg, Badge, useFlash } from '../common.jsx';

const W = ['shelf', 'trust', 'condition', 'distance'];

export default function Admin({ tab, onLogout }) {
  const [st, setSt] = useState(null); const [centers, setCenters] = useState([]); const [cfg, setCfg] = useState(null); const [logs, setLogs] = useState([]);
  const [asOf, setAsOf] = useState(''); const [m, flash] = useFlash();
  const load = () => { api('/admin/stats').then(setSt); api('/admin/centers').then(setCenters); api('/admin/settings').then(setCfg); api('/admin/expiry/logs').then(setLogs); };
  useEffect(load, [tab]);
  const verify = async (id, verified) => { await api(`/admin/centers/${id}/verify`, { method: 'POST', body: { verified } }); load(); };
  const sum = cfg ? W.reduce((s, k) => s + Number(cfg.weights[k] || 0), 0) : 0;
  const save = async () => { try { setCfg(await api('/admin/settings', { method: 'PUT', body: cfg })); flash.ok('Settings saved - applied to every search immediately (no code change).'); } catch (e) { flash.err(e); } };
  const run = async () => { try { const l = await api('/admin/expiry/run', { method: 'POST', body: { asOf: asOf || null } }); flash.ok(`Expiry-Alert Engine ran: scanned ${l.scanned}, removed ${l.removed}, reminders ${l.reminded}`); load(); } catch (e) { flash.err(e); } };
  const reset = async () => { if (!confirm('Reset ALL data to the demo dataset? You will be logged out.')) return; await api('/admin/reset-demo', { method: 'POST' }); onLogout(); };
  if (!st || !cfg) return <div className="muted">Loading...</div>;

  if (tab === 'centers') return (<div className="card"><h2>Collection centers (NGO / pharmacy verification)</h2><Msg {...m} />
    <table><thead><tr><th>Organisation</th><th>Registration</th><th>Contact</th><th>Status</th><th /></tr></thead>
      <tbody>{centers.map((c) => <tr key={c.id}><td><b>{c.orgName}</b><div className="muted">{c.address}</div></td><td>{c.registrationNumber}</td><td>{c.User?.email}<div className="muted">{c.User?.phone}</div></td>
        <td><Badge s={c.verifiedByAdmin ? 'verified' : 'pending'} /></td><td>{c.verifiedByAdmin ? <button className="btn warn sm" onClick={() => verify(c.id, false)}>Revoke</button> : <button className="btn sm" onClick={() => verify(c.id, true)}>Verify center</button>}</td></tr>)}</tbody></table></div>);

  if (tab === 'mfsss') return (<div className="grid g2"><div className="card"><h2>MFSSS weights (configurable)</h2>
    <div className="muted">MFSSS = 100 × (w1·S<sub>shelf</sub> + w2·S<sub>trust</sub> + w3·S<sub>condition</sub> + w4·S<sub>distance</sub>), with w1+w2+w3+w4 = 1</div>
    {W.map((k) => <div key={k}><label>{k} weight</label><input type="number" step="0.01" min="0" max="1" value={cfg.weights[k]} onChange={(e) => setCfg({ ...cfg, weights: { ...cfg.weights, [k]: e.target.value } })} /></div>)}
    <div className={Math.abs(sum - 1) < 0.001 ? 'ok' : 'err'}>Sum = {sum.toFixed(2)} {Math.abs(sum - 1) < 0.001 ? '✓' : '(must equal 1.00)'}</div>
    <div className="row"><div><label>Full-safety horizon Dmax (days)</label><input type="number" value={cfg.shelfHorizonDays} onChange={(e) => setCfg({ ...cfg, shelfHorizonDays: e.target.value })} /></div><div><label>Default radius dmax (km)</label><input type="number" value={cfg.defaultRadiusKm} onChange={(e) => setCfg({ ...cfg, defaultRadiusKm: e.target.value })} /></div></div>
    <div className="row"><div><label>Donor reminder window (days)</label><input type="number" value={cfg.reminderWindowDays} onChange={(e) => setCfg({ ...cfg, reminderWindowDays: e.target.value })} /></div><div><label>Auto-removal threshold (days left)</label><input type="number" value={cfg.removalThresholdDays} onChange={(e) => setCfg({ ...cfg, removalThresholdDays: e.target.value })} /></div></div>
    <Msg {...m} /><button className="btn" onClick={save} style={{ marginTop: 10 }}>Save settings</button></div>
    <div className="card"><h3>Component scores (each normalised to [0,1])</h3><ul className="muted" style={{ lineHeight: 1.9 }}>
      <li><b>S_shelf</b> = min(1, daysRemaining / Dmax)</li><li><b>S_trust</b> = verified &amp; fulfilled prior listings / total prior listings (neutral 0.5 for first-time donors)</li>
      <li><b>S_condition</b> = 1 sealed, 0.5 minor wear (0 = damaged, rejected outright)</li><li><b>S_distance</b> = max(0, 1 − d / dmax), d = Haversine distance receiver → center</li></ul>
      <div className="warnbox">Thresholds are configurable software values - not a universal clinical or regulatory standard. Real donation eligibility remains subject to law and pharmacist review.</div></div></div>);

  if (tab === 'expiry') return (<div className="grid g2"><div className="card"><h2>Expiry-Alert Engine</h2>
    <div className="muted">Runs automatically every 24h at 02:00 via node-cron, independent of HTTP traffic. It removes verified <i>and</i> pending records at or below {cfg.removalThresholdDays} days of shelf life and queues donor reminders inside the {cfg.reminderWindowDays}-day window. Output gates which records can be MFSSS-scored.</div>
    <label>Demo: simulate today's date (shows removal live)</label><input type="date" value={asOf} onChange={(e) => setAsOf(e.target.value)} />
    <div className="warnbox">Simulated runs really change record status - use "Reset demo data" on the Dashboard afterwards.</div>
    <Msg {...m} /><button className="btn" onClick={run}>Run Expiry Engine now</button></div>
    <div className="card"><h3>Run log</h3><table><thead><tr><th>When</th><th>As-of</th><th>Scanned</th><th>Removed</th><th>Reminders</th><th>Trigger</th></tr></thead>
      <tbody>{logs.map((l) => <tr key={l.id}><td>{new Date(l.createdAt).toLocaleTimeString()}</td><td>{l.runDate}</td><td>{l.scanned}</td><td>{l.removed}</td><td>{l.reminded}</td><td className="muted">{l.trigger}</td></tr>)}</tbody></table>
      {logs[0]?.details?.length > 0 && <><h3 style={{ marginTop: 14 }}>Latest run details</h3>{logs[0].details.map((d, i) => <div key={i} className="muted">{d.name}: {d.days} days left → <b>{d.action.replace('_', ' ')}</b></div>)}</>}</div></div>);

  const max = Math.max(1, ...Object.values(st.byStatus));
  return (<div><h2>Admin dashboard</h2><Msg {...m} />
    <div className="grid g3">{[['Users', st.users], ['Centers', st.centers], ['Pending centers', st.pendingCenters], ['Listings', st.listings], ['Live units in stock', st.liveUnits], ['Avg shelf-life (days)', st.avgShelfDays], ['Unsafe stock auto-removed', st.nearExpiryAvoided]]
      .map(([l, v]) => <div className="card stat" key={l}><b>{v}</b><span className="muted">{l}</span></div>)}</div>
    <div className="grid g2" style={{ marginTop: 16 }}><div className="card"><h3>Listings by status</h3>{Object.entries(st.byStatus).map(([k, v]) => <div key={k}><div className="muted"><Badge s={k} /> {v}</div><div className="bar"><span style={{ width: (v / max) * 100 + '%', background: '#14a37f' }} /></div></div>)}</div>
      <div className="card"><h3>Requests by status</h3>{Object.keys(st.requestsByStatus).length === 0 ? <div className="muted">No requests yet</div> : Object.entries(st.requestsByStatus).map(([k, v]) => <div key={k}><Badge s={k} /> {v}</div>)}
        <hr /><button className="btn warn sm" onClick={reset}>Reset demo data</button></div></div></div>);
}
