import React, { useEffect, useState } from 'react';
import { api } from './api.js';
import Auth from './pages/Auth.jsx';
import Donor from './pages/Donor.jsx';
import Receiver from './pages/Receiver.jsx';
import Center from './pages/Center.jsx';
import Agent from './pages/Agent.jsx';
import Admin from './pages/Admin.jsx';

const TABS = {
  donor: [['upload', 'Donate medicine'], ['mine', 'My listings']],
  receiver: [['search', 'Find medicine'], ['compare', 'Why MFSSS? (compare)'], ['requests', 'My requests']],
  center: [['queue', 'Verification queue'], ['requests', 'Requests'], ['stock', 'Center stock']],
  agent: [['jobs', 'My deliveries']],
  admin: [['dash', 'Dashboard'], ['centers', 'Centers'], ['mfsss', 'MFSSS settings'], ['expiry', 'Expiry engine']]
};

function Bell() {
  const [items, setItems] = useState([]); const [open, setOpen] = useState(false);
  const load = () => api('/auth/alerts').then(setItems).catch(() => {});
  useEffect(() => { load(); const t = setInterval(load, 8000); return () => clearInterval(t); }, []);
  const unread = items.filter((a) => !a.read).length;
  return <div className="bell"><button className="ghost" onClick={() => { setOpen(!open); if (!open) api('/auth/alerts/read', { method: 'POST' }).then(() => setTimeout(load, 1500)); }}>Alerts</button>
    {unread > 0 && <span className="dot">{unread}</span>}
    {open && <div className="pop">{items.length === 0 ? <div className="muted">No alerts</div> : items.map((a) => <div key={a.id}><b>{a.type.replace(/_/g, ' ')}</b><br />{a.message}<br /><small className="muted">{new Date(a.createdAt).toLocaleString()}</small></div>)}</div>}</div>;
}

export default function App() {
  const [user, setUser] = useState(null); const [ready, setReady] = useState(false); const [tab, setTab] = useState('');
  useEffect(() => { if (localStorage.getItem('mr_token')) api('/auth/me').then((d) => { setUser(d.user); setTab(TABS[d.user.role][0][0]); }).catch(() => localStorage.removeItem('mr_token')).finally(() => setReady(true)); else setReady(true); }, []);
  const login = (d) => { localStorage.setItem('mr_token', d.token); setUser(d.user); setTab(TABS[d.user.role][0][0]); };
  const logout = () => { localStorage.removeItem('mr_token'); setUser(null); };
  if (!ready) return null;
  if (!user) return <Auth onLogin={login} />;
  const P = { donor: Donor, receiver: Receiver, center: Center, agent: Agent, admin: Admin }[user.role];
  return (<>
    <div className="top">
      <div><div className="brand">Medi<i>Revive</i></div><small>AI-assisted medicine donation & redistribution</small></div>
      <div className="tabs">{TABS[user.role].map(([k, l]) => <button key={k} className={'tab ' + (tab === k ? 'on' : '')} onClick={() => setTab(k)}>{l}</button>)}</div>
      <div className="sp" /><small>{user.name} · {user.role}</small><Bell /><button className="ghost" onClick={logout}>Logout</button>
    </div>
    <div className="wrap"><P user={user} setUser={setUser} tab={tab} onLogout={logout} /></div>
  </>);
}
