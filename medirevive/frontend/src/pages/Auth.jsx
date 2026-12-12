import React, { useState } from 'react';
import { api } from '../api.js';
import { Msg, getGps } from '../common.jsx';

const DEMO = [['Admin', 'admin@medirevive.com', 'Admin@123'], ['Donor', 'donor1@demo.com', 'Demo@123'], ['Center (verified)', 'center1@demo.com', 'Demo@123'], ['Receiver', 'receiver@demo.com', 'Demo@123'], ['Delivery agent', 'agent1@demo.com', 'Demo@123']];

export default function Auth({ onLogin }) {
  const [mode, setMode] = useState('login');
  const [f, setF] = useState({ email: '', password: '', role: 'donor', name: '', phone: '', latitude: '', longitude: '', orgName: '', registrationNumber: '', address: '' });
  const [err, setErr] = useState('');
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const submit = async (e) => {
    e.preventDefault(); setErr('');
    try { onLogin(await api(mode === 'login' ? '/auth/login' : '/auth/register', { method: 'POST', body: f })); } catch (x) { setErr(x.message); }
  };
  return (<div className="wrap" style={{ maxWidth: 980 }}>
    <div className="hero"><h1>Medi<i>Revive</i></h1>
      <div>An end-to-end, safety-first pipeline that turns unused household medicine into verified, trackable help for patients who need it.</div>
      <div className="pills"><span>From Waste → Wellness</span><span>Faster Verification</span><span>Smarter Ranking (MFSSS)</span><span>Safer Redistribution</span></div></div>
    <div className="grid g2">
      <form className="card" onSubmit={submit}>
        <h3>{mode === 'login' ? 'Login' : 'Create account'}</h3>
        {mode === 'register' && <>
          <label>Full name</label><input value={f.name} onChange={set('name')} required />
          <label>Role</label><select value={f.role} onChange={set('role')}><option value="donor">Donor</option><option value="receiver">Receiver</option><option value="center">Collection Center (NGO / Pharmacy)</option><option value="agent">Delivery Agent</option></select>
          <label>Phone</label><input value={f.phone} onChange={set('phone')} />
          {f.role === 'center' && <><label>Organisation name</label><input value={f.orgName} onChange={set('orgName')} required /><label>Registration number</label><input value={f.registrationNumber} onChange={set('registrationNumber')} /><label>Address</label><input value={f.address} onChange={set('address')} /></>}
          <div className="row"><div><label>Latitude</label><input value={f.latitude} onChange={set('latitude')} /></div><div><label>Longitude</label><input value={f.longitude} onChange={set('longitude')} /></div>
            <button type="button" className="btn alt sm fit" onClick={() => getGps((a, b) => setF({ ...f, latitude: a, longitude: b }), setErr)}>Use my GPS</button></div></>}
        <label>Email</label><input type="email" value={f.email} onChange={set('email')} required />
        <label>Password</label><input type="password" value={f.password} onChange={set('password')} required />
        <Msg err={err} />
        <div className="row" style={{ marginTop: 12 }}><button className="btn fit">{mode === 'login' ? 'Login' : 'Register'}</button>
          <button type="button" className="btn alt fit" onClick={() => { setMode(mode === 'login' ? 'register' : 'login'); setErr(''); }}>{mode === 'login' ? 'New here? Register' : 'Have an account? Login'}</button></div>
      </form>
      <div className="card"><h3>Demo accounts (click to fill)</h3>
        {DEMO.map(([r, e, p]) => <div key={e} style={{ marginBottom: 8 }}><button className="btn sm gold" onClick={() => { setMode('login'); setF({ ...f, email: e, password: p }); }}>{r}</button> <span className="muted">{e} / {p}</span></div>)}
        <p className="muted">Receiver demo location is Rohini, Delhi. Admin can reset all demo data in one click.</p></div>
    </div></div>);
}
