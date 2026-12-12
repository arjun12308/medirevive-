import React from 'react';
export const Badge = ({ s }) => <span className={'badge b-' + s}>{String(s).replace(/_/g, ' ')}</span>;
export const Msg = ({ err, ok }) => (<>{err && <div className="err">{err}</div>}{ok && <div className="ok">{ok}</div>}</>);
export function Ring({ score }) {
  const c = score >= 70 ? '#14a37f' : score >= 50 ? '#f2b84b' : '#ee6c5a';
  return <div className="ring" style={{ background: `conic-gradient(${c} ${score * 3.6}deg,#e5efeb 0)` }}><div><span>{Math.round(score)}<small>MFSSS</small></span></div></div>;
}
const COLORS = { shelf: '#14a37f', trust: '#2b7db8', condition: '#7b5ea7', distance: '#f2b84b' };
const LABELS = { shelf: 'Shelf-life', trust: 'Donor trust', condition: 'Condition', distance: 'Distance' };
export function Factors({ parts, points }) {
  return <div style={{ minWidth: 190 }}>{Object.keys(COLORS).map((k) => (
    <div key={k}><div className="muted" style={{ display: 'flex', justifyContent: 'space-between' }}><span>{LABELS[k]}</span><span>{Math.round(parts[k] * 100)}% - {points[k]} pts</span></div>
      <div className="bar"><span style={{ width: parts[k] * 100 + '%', background: COLORS[k] }} /></div></div>))}</div>;
}
export const Timeline = ({ h = [] }) => <div className="tl">{h.map((e, i) => <span key={i}>{e.status.replace(/_/g, ' ')} <small className="muted">{new Date(e.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</small></span>)}</div>;
export function useFlash() {
  const [m, setM] = React.useState({});
  return [m, { err: (e) => setM({ err: e.message || e }), ok: (o) => setM({ ok: o }), clear: () => setM({}) }];
}
export function getGps(cb, onErr) {
  if (!navigator.geolocation) return onErr('Geolocation not supported');
  navigator.geolocation.getCurrentPosition((p) => cb(p.coords.latitude, p.coords.longitude), () => onErr('Could not read GPS (allow location access)'));
}
