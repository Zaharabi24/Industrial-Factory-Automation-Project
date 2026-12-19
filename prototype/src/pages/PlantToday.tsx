import React from 'react';
import { useNavigate } from 'react-router-dom';
import { BarChart, Bar, XAxis, YAxis, Tooltip, Legend, ResponsiveContainer, CartesianGrid } from 'recharts';
import { useDB, stockOf } from '../data/store';
import { productionToday, millTotal, dispatchToday, downtimeToday, downtimeHours, silos, consumptionToday } from '../data/derive';
import { fmt, hm, shiftOf, PRODUCT_LABEL, STD_RATE, todayISO } from '../data/calc';
import { Page, Card, Tile, Badge } from '../ui';

export default function PlantToday({ code }: any) {
  const db = useDB();
  const c = db.companies[code];
  const nav = useNavigate();
  const prod = productionToday(c);
  const total = Object.values(prod).reduce((s: number, r: any) => s + millTotal(r), 0);
  const plan = c.planLines.filter((p: any) => p.date === todayISO()).reduce((s: number, p: any) => s + p.hours * (STD_RATE[p.mill]?.[p.product] || 0), 0);
  const disp = dispatchToday(c);
  const dts = downtimeToday(c);
  const openStops = c.downtime.filter((d: any) => !d.to);
  const clinker = stockOf(c, '6841');
  const avgUse = c.history.slice(-7).reduce((s: number, h: any) => s + (h.m1 + h.m2 + h.m3) * 0.62, 0) / 7;
  const qcFails = c.millTests.filter((t: any) => t.residue > c.cementSpec.residue[1] || t.fineness < c.cementSpec.fineness[0]).length + c.packTests.filter((t: any) => t.residue > c.cementSpec.residue[1]).length;
  const pend = c.approvals.filter((a: any) => a.status === 'Pending');
  const hist = c.history.map((h: any) => ({ d: h.date.slice(8, 10) + '/' + h.date.slice(5, 7), 'Mill-3': h.m3, 'Mill-1': h.m1, 'Mill-2': h.m2 }));
  const causes: Record<string, number> = {};
  c.history.forEach((h: any) => (h.down || '').split(';').filter(Boolean).forEach((s: string) => {
    const m = s.match(/([\d.]+)h (.*)$/); if (!m) return;
    const t = m[2].toLowerCase();
    const k = t.includes('rb') ? 'RB jam / check' : /sm|mm/.test(t) ? 'Scheduled maintenance' : t.includes('id') ? 'ID fan motor burn / trip' : t.includes('pf') || t.includes('reb') ? 'Power failure' : t.includes('b/e') || t.includes('b.e') ? 'Bucket elevator' : t.includes('manhole') ? 'Manhole / liner work' : 'Other';
    causes[k] = (causes[k] || 0) + +m[1];
  }));
  const causeData = Object.entries(causes).sort((a, b) => b[1] - a[1]).map(([k, v]) => ({ k, h: v }));
  const now = new Date();
  return (
    <Page title="Plant Today" sub={`ACL Gazaria · ${now.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })} · Shift ${shiftOf(now)} running`}>
      <div className="tiles">
        <Tile label="Cement ground today" value={fmt(total, 0)} unit="MT" sub={`Plan ${fmt(plan, 0)} MT · ${Object.entries(prod).map(([m, r]) => `${m.replace('Mill-', 'M')} ${fmt(millTotal(r), 0)}`).join(' · ')}`} />
        <Tile label="Dispatched today" value={fmt(disp.mt, 0)} unit="MT" sub={`${disp.trips.length} delivery notes · ${disp.inProgress} in progress`} />
        <Tile label="Mill downtime today" value={fmt(dts.reduce((s: number, d: any) => s + downtimeHours(d), 0), 1)} unit="h" sub={`${openStops.length} stoppage${openStops.length === 1 ? '' : 's'} still open`} tone={openStops.length ? 'a' : ''} />
        <Tile label="Clinker in yard" value={fmt(clinker, 0)} unit="MT" sub={`≈ ${fmt(clinker / avgUse, 1)} days at current rate`} />
        <Tile label="Waiting for you" value={pend.length} sub={`${qcFails} QC results out of spec`} tone={pend.length || qcFails ? 'r' : ''} />
      </div>
      <div className="grid g2" style={{ gridTemplateColumns: '1.6fr 1fr' }}>
        <Card title="Production by mill — last 30 days (MT/day)">
          <div style={{ height: 260 }}>
            <ResponsiveContainer><BarChart data={hist}><CartesianGrid strokeDasharray="3 3" vertical={false} /><XAxis dataKey="d" fontSize={11} interval={3} /><YAxis fontSize={11} /><Tooltip /><Legend />
              <Bar dataKey="Mill-3" stackId="a" fill="#2e75b6" /><Bar dataKey="Mill-1" stackId="a" fill="#ed7d31" /><Bar dataKey="Mill-2" stackId="a" fill="#16a085" /></BarChart></ResponsiveContainer>
          </div>
        </Card>
        <Card title="Needs a decision" right={<a href="#" onClick={(e) => { e.preventDefault(); nav('../approvals'); }}>All approvals →</a>}>
          {pend.length === 0 ? <div className="empty">Nothing waiting.</div> : pend.map((a: any) => (
            <div key={a.id} style={{ display: 'flex', gap: 8, padding: '6px 0', borderBottom: '1px solid #eee' }}><Badge tone="r">{a.type}</Badge><span style={{ fontSize: 14 }}>{a.title}</span></div>
          ))}
        </Card>
      </div>
      <div className="grid g3" style={{ marginTop: 16 }}>
        <Card title="Downtime by cause — 30 days (h)">
          <div style={{ height: 240 }}>
            <ResponsiveContainer><BarChart data={causeData} layout="vertical" margin={{ left: 40 }}><XAxis type="number" fontSize={11} /><YAxis type="category" dataKey="k" fontSize={11} width={120} /><Tooltip /><Bar dataKey="h" fill="#ed7d31" /></BarChart></ResponsiveContainer>
          </div>
        </Card>
        <Card title="Cement silos (book, MT)">
          <table className="t"><thead><tr><th>Product</th><th className="n">Open</th><th className="n">+ Made</th><th className="n">− Sent</th><th className="n">Now</th></tr></thead>
            <tbody>{silos(c).map((s: any) => <tr key={s.code}><td>{PRODUCT_LABEL[s.product]}</td><td className="n">{fmt(s.open, 0)}</td><td className="n">{fmt(s.made, 0)}</td><td className="n">{fmt(s.sent, 0)}</td><td className="n"><b>{fmt(s.now, 0)}</b></td></tr>)}</tbody></table>
        </Card>
        <Card title="Latest activity">
          {c.audit.slice(0, 7).map((a: any, i: number) => <div key={i} style={{ fontSize: 13, padding: '5px 0', borderBottom: '1px solid #f0f0f0' }}><span className="muted">{hm(a.at)}</span> <b>{a.role}</b> {a.detail}</div>)}
          {c.audit.length === 0 && <div className="empty">No activity yet today.</div>}
        </Card>
      </div>
    </Page>
  );
}
