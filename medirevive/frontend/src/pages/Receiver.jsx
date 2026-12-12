import React, { useEffect, useState } from 'react';
import { api } from '../api.js';
import { Badge, Msg, Ring, Factors, Timeline, useFlash, getGps } from '../common.jsx';

function Listing({ x, best, onRequest }) {
  const [q, setQ] = useState(1);
  return (<div className={'lst' + (best ? ' best' : '')}>
    <Ring score={x.mfsss} />
    <div className="main">
      <h4>{x.medicineName} {best && <span className="badge b-ok">Top pick</span>} {x.controlled && <span className="badge b-controlled">controlled</span>}</h4>
      <div className="muted">{x.center.orgName} · {x.distanceKm} km · donor {x.donor}</div>
      <div style={{ marginTop: 6 }}>
        <span className={'chip ' + (x.daysRemaining <= 45 ? 'danger' : 'good')}>{x.daysRemaining} days left</span>
        <span className="chip">trust {Math.round(x.trust * 100)}%</span><span className="chip">{x.conditionScore === 1 ? 'sealed' : 'minor wear'}</span><span className="chip">batch {x.batchNo || '-'}</span><span className="chip">{x.quantity} units</span>
        {x.daysRemaining <= 30 && <span className="chip danger">near-expiry</span>}</div>
      {onRequest && <div className="row" style={{ marginTop: 8 }}><input type="number" min="1" max={x.quantity} value={q} onChange={(e) => setQ(e.target.value)} style={{ maxWidth: 90 }} /><button className="btn sm fit" onClick={() => onRequest(x.id, q)}>Request</button></div>}
    </div>
    <Factors parts={x.parts} points={x.points} />
  </div>);
}

export default function Receiver({ user, setUser, tab }) {
  const [loc, setLoc] = useState({ lat: user.latitude ?? '', lng: user.longitude ?? '' });
  const [q, setQ] = useState(''); const [radius, setRadius] = useState(25); const [sort, setSort] = useState('mfsss');
  const [res, setRes] = useState(null); const [cmp, setCmp] = useState(null); const [reqs, setReqs] = useState([]); const [m, flash] = useFlash();
  const query = (s) => `/medicines/search?lat=${loc.lat}&lng=${loc.lng}&radius=${radius}&sort=${s}&q=${encodeURIComponent(q)}`;
  const search = async () => { flash.clear(); try { setRes(await api(query(sort))); } catch (e) { flash.err(e); } };
  const compare = async () => { flash.clear(); try { const [a, b] = await Promise.all([api(query('distance')), api(query('mfsss'))]); setCmp({ near: a.results.slice(0, 5), best: b.results.slice(0, 5) }); } catch (e) { flash.err(e); } };
  const loadReqs = () => api('/requests/mine').then(setReqs);
  useEffect(() => { loadReqs(); }, [tab]);
  useEffect(() => { if (loc.lat !== '') { (tab === 'compare' ? compare : search)(); } }, [tab]);
  const saveLoc = async (lat, lng) => { setLoc({ lat, lng }); try { const d = await api('/auth/me/location', { method: 'PUT', body: { latitude: lat, longitude: lng } }); setUser(d.user); flash.ok('Location saved'); } catch (e) { flash.err(e); } };
  const request = async (id, quantity) => { try { await api('/requests', { method: 'POST', body: { medicineId: id, quantity } }); flash.ok('Request sent to the collection center.'); loadReqs(); } catch (e) { flash.err(e); } };

  const bar = (<div className="card" style={{ marginBottom: 16 }}>
    <div className="row"><div><label>Medicine (optional)</label><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="e.g. paracetamol" /></div>
      <div><label>Latitude</label><input value={loc.lat} onChange={(e) => setLoc({ ...loc, lat: e.target.value })} /></div><div><label>Longitude</label><input value={loc.lng} onChange={(e) => setLoc({ ...loc, lng: e.target.value })} /></div>
      <div><label>Search radius: {radius} km</label><input type="range" min="2" max="60" value={radius} onChange={(e) => setRadius(e.target.value)} /></div>
      {tab === 'search' && <div><label>Sort by</label><select value={sort} onChange={(e) => setSort(e.target.value)}><option value="mfsss">MFSSS (safest &amp; most suitable)</option><option value="distance">Nearest first</option><option value="expiry">Soonest expiry</option></select></div>}
      <button className="btn alt fit" onClick={() => getGps(saveLoc, flash.err)}>Use my GPS</button>
      <button className="btn fit" onClick={tab === 'compare' ? compare : search}>Search</button></div>
    <Msg {...m} /></div>);

  if (tab === 'requests') return (<div className="card"><h2>My requests</h2><Msg {...m} />
    {reqs.length === 0 && <div className="muted">No requests yet.</div>}
    {reqs.map((r) => <div key={r.id} style={{ borderBottom: '1px solid #eef3f1', padding: '10px 0' }}>
      <b>{r.quantityRequested} x {r.Medicine?.medicineName}</b> <Badge s={r.status} /> <span className="muted">from {r.Medicine?.CollectionCenter?.orgName}{r.agent ? ` · agent ${r.agent.name} (${r.agent.phone || '-'})` : ''}</span>
      <Timeline h={r.history} /></div>)}</div>);

  if (tab === 'compare') return (<div>{bar}
    <div className="card" style={{ marginBottom: 16 }}><b>The MFSSS difference:</b> a normal donation portal shows the nearest medicine first - even if it is almost expired or from an unverified-history donor. MediRevive fuses shelf-life, donor trust, packaging condition and distance into one 0-100 score.</div>
    {cmp && <div className="cmp"><div><div className="col-h" style={{ background: '#fde1dd', color: '#a3321f' }}>Typical portal: nearest first</div>{cmp.near.map((x) => <Listing key={x.id} x={x} />)}</div>
      <div><div className="col-h" style={{ background: '#d9f3e9', color: '#0b6b4f' }}>MediRevive: ranked by MFSSS</div>{cmp.best.map((x, i) => <Listing key={x.id} x={x} best={i === 0} />)}</div></div>}</div>);

  return (<div><h2>Find medicine near you</h2>{bar}
    {res && <div className="muted" style={{ marginBottom: 8 }}>{res.results.length} result(s) within {res.radius} km · weights: shelf {res.weights.shelf}, trust {res.weights.trust}, condition {res.weights.condition}, distance {res.weights.distance}</div>}
    {res?.results.map((x, i) => <Listing key={x.id} x={x} best={i === 0 && res.sort === 'mfsss'} onRequest={request} />)}
    {res && res.results.length === 0 && <div className="card muted">No verified, non-expired stock in this radius. Try a larger radius.</div>}</div>);
}
