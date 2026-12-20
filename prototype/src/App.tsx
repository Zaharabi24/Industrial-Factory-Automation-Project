import React, { useState, useEffect } from 'react';
import { Routes, Route, Link, NavLink, Navigate, useNavigate, useParams, useLocation } from 'react-router-dom';
import { COMPANIES, USERS } from './data/seed';
import { useDB, useSession, login, logout, switchCompany, user, role, resetData } from './data/store';
import { Toasts, Btn, Sel } from './ui';
import PlantToday from './pages/PlantToday';
import DailyReport from './pages/DailyReport';
import Planning from './pages/Planning';
import CCR from './pages/CCR';
import QCCement from './pages/QCCement';
import Furnaces from './pages/Furnaces';
import Stages from './pages/Stages';
import QCSteel from './pages/QCSteel';
import Store from './pages/Store';
import Logistics from './pages/Logistics';
import Machinery from './pages/Machinery';
import Dashboard from './pages/Dashboard';
import Approvals from './pages/Approvals';
import Audit from './pages/Audit';
import ProductionStatus from './pages/ProductionStatus';
import MasterData from './pages/MasterData';
import { Icon } from './icons';

const PH = 'Plant Head', CCRO = 'CCR Operator', LAB = 'Lab & QC Manager', ST = 'Store Manager', SEC = 'Security Operator', LOG = 'Logistics & Distribution Manager';
const ALL = [PH, CCRO, LAB, ST, SEC, LOG];
// key, label, group, companies, roles that may open, roles that may edit
export const NAV: any[] = [
  { key: 'status', label: 'Production Status', icon: 'status', group: 'Production & Plan', co: ['ACL', 'AIL'], view: [PH, CCRO, LAB, ST, LOG], edit: [], C: ProductionStatus },
  { key: 'plant-today', label: 'Plant Today', icon: 'today', group: 'Production & Plan', co: ['ACL'], view: [PH, CCRO, LAB, ST, LOG], edit: [PH], C: PlantToday },
  { key: 'daily-report', label: 'Daily Report', icon: 'report', group: 'Production & Plan', co: ['ACL'], view: [PH, CCRO, LAB, ST, LOG], edit: [PH], C: DailyReport },
  { key: 'planning', label: 'SKU Demand & Planning', icon: 'plan', group: 'Production & Plan', co: ['ACL'], view: [PH, CCRO, LOG], edit: [PH], C: Planning },
  { key: 'furnaces', label: 'Furnace Production', icon: 'furnace', group: 'Production & Plan', co: ['AIL'], view: [PH, LAB, ST], edit: [PH], C: Furnaces },
  { key: 'stages', label: 'Production Stages & FG', icon: 'stages', group: 'Production & Plan', co: ['AIL'], view: [PH, LAB, LOG], edit: [PH], C: Stages },
  { key: 'dashboard', label: 'Production Dashboard', icon: 'dashboard', group: 'Production & Plan', co: ['ACL', 'AIL'], view: [PH, CCRO, LOG], edit: [PH], C: Dashboard },
  { key: 'ccr', label: 'CCR Mill Log', icon: 'ccr', group: 'CCR', co: ['ACL'], view: [PH, CCRO, LAB], edit: [CCRO], C: CCR },
  { key: 'qc', label: 'QC & Laboratory', icon: 'qc', group: 'Quality', co: ['ACL', 'AIL'], view: [PH, CCRO, LAB, ST, LOG], edit: [LAB], C: (p: any) => (p.code === 'ACL' ? <QCCement {...p} /> : <QCSteel {...p} />) },
  { key: 'store', label: 'Store & Inventory', icon: 'store', group: 'Store', co: ['ACL', 'AIL'], view: [PH, CCRO, LAB, ST, SEC, LOG], edit: [ST], C: Store },
  { key: 'logistics', label: 'Logistics & Distribution', icon: 'logistics', group: 'Logistics', co: ['ACL', 'AIL'], view: [PH, ST, SEC, LOG], edit: [LOG, SEC], C: Logistics },
  { key: 'machinery', label: 'Machinery & OEE', icon: 'machinery', group: 'Machinery', co: ['ACL', 'AIL'], view: [PH, CCRO], edit: [PH], C: Machinery },
  { key: 'approvals', label: 'Approvals', icon: 'approvals', group: 'Workflow', co: ['ACL', 'AIL'], view: [PH, LAB, ST], edit: [PH, LAB, ST], C: Approvals },
  { key: 'master', label: 'Master Data', icon: 'master', group: 'Workflow', co: ['ACL', 'AIL'], view: ALL, edit: [PH, ST, LAB, LOG, SEC], C: MasterData },
  { key: 'audit', label: 'Audit Trail', icon: 'audit', group: 'Workflow', co: ['ACL', 'AIL'], view: [PH], edit: [], C: Audit },
];
const HOME: Record<string, Record<string, string>> = {
  ACL: { [PH]: 'plant-today', [CCRO]: 'ccr', [LAB]: 'qc', [ST]: 'store', [SEC]: 'logistics', [LOG]: 'logistics' },
  AIL: { [PH]: 'furnaces', [LAB]: 'qc', [ST]: 'store', [SEC]: 'logistics', [LOG]: 'logistics' },
};

export default function App() {
  return (
    <>
      <Routes>
        <Route path="/" element={<Portal />} />
        <Route path="/:co" element={<Login />} />
        <Route path="/:co/app/:page" element={<Shell />} />
        <Route path="/:co/app" element={<Shell />} />
        <Route path="*" element={<Navigate to="/" />} />
      </Routes>
      <Toasts />
    </>
  );
}

function Portal() {
  return (
    <div className="portal">
      <div className="portal-in">
        <h1>Factory Automation Platform</h1>
        <p>One SaaS platform, separate company environments. Choose your company to open its landing page and sign in.</p>
        <div className="co-cards">
          <Link to="/acl" className="co-card" style={{ ['--c' as any]: COMPANIES.ACL.color }}>
            <h2>Anwar Cement Ltd.</h2>
            <p className="muted">{COMPANIES.ACL.site}</p>
            <ul><li>SKU-wise Production & Plan, Plant Today, Daily Report</li><li>CCR Mill Log</li><li>Cement QC, Store, Logistics, Machinery & OEE</li></ul>
          </Link>
          <Link to="/ail" className="co-card" style={{ ['--c' as any]: COMPANIES.AIL.color }}>
            <h2>Anwar Ispat Ltd.</h2>
            <p className="muted">{COMPANIES.AIL.site}</p>
            <ul><li>Furnace → Billet → Roughing → Cooling → Cutting → FG</li><li>Steel QC with SQC, Non-Ferrous classification</li><li>Store, Logistics (DN, VAT Copy, MTC), Machinery & OEE</li></ul>
          </Link>
        </div>
        <p style={{ marginTop: 26, fontSize: 13 }}>Prototype · sample data stored in this browser · all demo passwords: <b>demo</b></p>
      </div>
    </div>
  );
}

function Login() {
  const { co } = useParams();
  const code = (co || '').toUpperCase();
  const nav = useNavigate();
  const s = useSession();
  const [id, setId] = useState('');
  const [pw, setPw] = useState('');
  const [err, setErr] = useState('');
  const comp = (COMPANIES as any)[code];
  if (!comp) return <Navigate to="/" />;
  if (s && s.company === code) return <Navigate to={`/${co}/app`} />;
  const submit = (e: any) => { e.preventDefault(); const r = login(code, id, pw); if (!r.ok) setErr(r.msg); else nav(`/${co}/app`); };
  const demo = USERS.filter((u) => (u.companies as any)[code]);
  return (
    <div className="login-wrap" style={{ ['--accent' as any]: comp.color }}>
      <div className="login-brand">
        <div>
          <div className="logo">{code}</div>
          <h1>{comp.name}</h1>
          <p style={{ opacity: 0.85 }}>{comp.site}</p>
        </div>
        <div style={{ fontSize: 14, opacity: 0.9 }}>
          <b>Factory Automation Platform</b><br />
          {code === 'ACL' ? 'Production & Plan · CCR · Cement QC · Store · Logistics · Machinery' : 'Furnace & rolling stages · Steel QC & SQC · Store & Non-Ferrous · Logistics · Machinery'}
          <div style={{ marginTop: 14 }}><Link to="/" style={{ color: '#fff' }}>← Choose another company</Link></div>
        </div>
      </div>
      <form className="login-form" onSubmit={submit}>
        <h2>Sign in to {comp.short}</h2>
        <p className="muted" style={{ marginTop: 0 }}>Use your company account. Only accounts mapped to {comp.name} can sign in here.</p>
        {err && <div className="err" role="alert">{err}</div>}
        <label className="field"><span className="fl">User ID</span><input className="inp" value={id} onChange={(e) => setId(e.target.value)} autoFocus /></label>
        <label className="field" style={{ marginTop: 10 }}><span className="fl">Password</span><input className="inp" type="password" value={pw} onChange={(e) => setPw(e.target.value)} /></label>
        <div style={{ marginTop: 16 }}><Btn type="submit" style={{ width: '100%' }}>Sign in</Btn></div>
        <div className="demo-users">
          <div style={{ padding: '8px 12px', fontSize: 12, color: '#667085', background: '#fafbfc' }}>Demo accounts (password: demo) — click to fill</div>
          {demo.map((u) => (
            <button type="button" key={u.id} onClick={() => { setId(u.login); setPw('demo'); setErr(''); }}>
              <span>{u.login}</span><span className="muted">{(u.companies as any)[code]}{Object.keys(u.companies).length > 1 ? ' · multi-company' : ''}</span>
            </button>
          ))}
        </div>
      </form>
    </div>
  );
}

function Shell() {
  const { co, page } = useParams();
  const code = (co || '').toUpperCase();
  const s = useSession();
  const db = useDB();
  const nav = useNavigate();
  const loc = useLocation();
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [loc.pathname]);
  if (!s) return <Navigate to={`/${co}`} />;
  const u = user();
  // URL company must be the active company; switch if the user is mapped to it, else deny
  if (s.company !== code) {
    if ((u.companies as any)[code]) { switchCompany(code); return null; }
    return <Navigate to={`/${s.company.toLowerCase()}/app`} />;
  }
  const r = role(code);
  const comp = (COMPANIES as any)[code];
  const items = NAV.filter((n) => n.co.includes(code) && n.view.includes(r));
  const cur = items.find((n) => n.key === page);
  if (!cur) return <Navigate to={`/${co}/app/${HOME[code][r] || items[0]?.key}`} replace />;
  const groups = [...new Set(items.map((i) => i.group))];
  const myCos = Object.keys(u.companies);
  const cdata = db.companies[code];
  const mine = cdata.approvals.filter((a: any) => a.status === 'Pending' && a.chain[a.steps.length] === r && a.raisedBy !== u.name);
  const alerts = (cdata.alerts || []).filter((a: any) => (a.to || []).includes(r)).slice(0, 5);
  const C = cur.C;
  return (
    <div className="shell" style={{ ['--accent' as any]: comp.color, ['--accent-soft' as any]: code === 'ACL' ? '#fbefe6' : '#e3f3f2' }}>
      {open && <div className="scrim" onClick={() => setOpen(false)} />}
      <aside className={`side ${open ? 'open' : ''}`}>
        <div className="brand"><div className="logo">{code}</div><div>{comp.short}<small>Factory Automation Platform</small></div></div>
        <nav>
          {groups.map((g) => (
            <div key={g}>
              <div className="grp">{g}</div>
              {items.filter((i) => i.group === g).map((i) => (
                <NavLink key={i.key} to={`/${co}/app/${i.key}`} className={({ isActive }) => (isActive ? 'active' : '')}>
                  <Icon name={i.icon} /><span>{i.label}</span>{i.key === 'approvals' && mine.length ? <em className="nav-count">{mine.length}</em> : null}
                </NavLink>
              ))}
            </div>
          ))}
        </nav>
        <div className="side-foot">
          <a href="#" onClick={(e) => { e.preventDefault(); if (confirm('Reset all sample data for both companies?')) resetData(); }}><Icon name="reset" /><span>Reset sample data</span></a>
          <div className="ver">Prototype v0.2</div>
        </div>
      </aside>
      <div className="main">
        <header className="topbar">
          <button className="icon-btn menu-btn" onClick={() => setOpen(!open)} aria-label="Menu"><Icon name="menu" /></button>
          <div className="crumbs"><span className="co-dot" />{comp.name}<Icon name="chevron" size={14} /><span className="muted">{cur.group}</span><Icon name="chevron" size={14} /><b>{cur.label}</b></div>
          <div className="sp" />
          {myCos.length > 1 && (
            <Sel aria-label="Company selector" className="inp co-sel" value={code} onChange={(e: any) => { switchCompany(e.target.value); nav(`/${e.target.value.toLowerCase()}/app`); }}
              options={myCos.map((c) => ({ value: c, label: (COMPANIES as any)[c].name }))} />
          )}
          <Bell mine={mine} alerts={alerts} co={co} canOpen={items.some((i) => i.key === 'approvals')} />
          <div className="who"><div className="avatar">{u.name.split(' ').filter((w: string) => /^[A-Z]/.test(w)).slice(-2).map((w: string) => w[0]).join('')}</div><div>{u.name}<small>{r}</small></div></div>
          <button className="icon-btn" onClick={() => { logout(); nav(`/${co}`); }} aria-label="Sign out" title="Sign out"><Icon name="logout" /></button>
        </header>
        <C code={code} canEdit={cur.edit.includes(r)} role={r} />
      </div>
    </div>
  );
}

function Bell({ mine, alerts, co, canOpen }: any) {
  const [open, setOpen] = useState(false);
  const nav = useNavigate();
  const n = mine.length + alerts.length;
  return (
    <div className="bell">
      <button className="icon-btn" onClick={() => setOpen(!open)} aria-label={`Notifications (${n})`}><Icon name="bell" />{n > 0 && <em>{n}</em>}</button>
      {open && (
        <div className="bell-pop" onMouseLeave={() => setOpen(false)}>
          <div className="bell-h">Notifications</div>
          {n === 0 && <div className="empty">You are all caught up.</div>}
          {mine.map((a: any) => <button key={a.id} className="bell-i" onClick={() => { setOpen(false); if (canOpen) nav(`/${co}/app/approvals`); }}><b>{a.type}</b><span>{a.title}</span><small>Waiting for your approval · {a.id}</small></button>)}
          {alerts.map((a: any, i: number) => <div key={i} className="bell-i alert"><b>QC alert</b><span>{a.text}</span></div>)}
        </div>
      )}
    </div>
  );
}
