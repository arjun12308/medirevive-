import React, { useEffect, useState } from 'react';
import { api } from '../api.js';
import { Badge, Msg, Timeline, useFlash } from '../common.jsx';

export default function Agent({ user, setUser }) {
  const [jobs, setJobs] = useState([]); const [m, flash] = useFlash();
  const load = () => api('/requests/agent').then(setJobs).catch(flash.err);
  useEffect(() => { load(); const t = setInterval(load, 8000); return () => clearInterval(t); }, []);
  const move = async (id, status) => { try { await api(`/requests/${id}/agent-status`, { method: 'POST', body: { status } }); flash.ok('Updated'); load(); } catch (e) { flash.err(e); } };
  const toggle = async () => { const d = await api('/auth/me/availability', { method: 'PUT', body: { available: !user.available } }); setUser({ ...user, available: d.user.available }); };
  return (<div><div className="row" style={{ marginBottom: 12 }}><h2 style={{ margin: 0 }}>My deliveries</h2>
    <button className={'btn fit ' + (user.available ? '' : 'warn')} onClick={toggle}>{user.available ? 'Available for pickups' : 'Offline - click to go available'}</button></div><Msg {...m} />
    {jobs.length === 0 && <div className="card muted">No deliveries assigned yet.</div>}
    {jobs.map((r) => <div className="card" key={r.id} style={{ marginBottom: 12 }}>
      <h3>{r.quantityRequested} x {r.Medicine?.medicineName} <Badge s={r.status} /></h3>
      <div><b>Pickup:</b> {r.Medicine?.CollectionCenter?.orgName} - {r.Medicine?.CollectionCenter?.address}</div>
      <div><b>Deliver to:</b> {r.receiver?.name} ({r.receiver?.phone || '-'}) · {r.receiver?.latitude?.toFixed(3)}, {r.receiver?.longitude?.toFixed(3)}</div>
      <Timeline h={r.history} />
      <div className="row" style={{ marginTop: 8 }}>{r.status === 'approved' && <button className="btn fit" onClick={() => move(r.id, 'picked_up')}>Mark picked up</button>}
        {r.status === 'picked_up' && <button className="btn fit" onClick={() => move(r.id, 'delivered')}>Mark delivered</button>}</div></div>)}</div>);
}
