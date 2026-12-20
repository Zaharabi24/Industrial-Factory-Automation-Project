import React, { useState } from 'react';
import { act } from '../data/store';
import { Btn, Modal, Field, Inp, attempt, num } from '../ui';
import { ComposedChart, Bar, Line, XAxis, YAxis, Tooltip, Legend, ResponsiveContainer, CartesianGrid, PieChart, Pie, Cell } from 'recharts';
import { useDB } from '../data/store';
import { fmt } from '../data/calc';
import { Page, Card, Tabs, Sel } from '../ui';

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export default function Dashboard({ code, canEdit }: any) {
  const db = useDB();
  const c = db.companies[code];
  const [unit, setUnit] = useState('Quantity (MT)');
  const [tab, setTab] = useState('Monthly');
  const [sp, setSp] = useState(false);
  const isC = code === 'ACL';
  const [A, Bk] = isC ? ['PCC', 'OPC'] : ['Bend', 'Straight'];
  const rows = c.salesPlan.map((p: any, i: number) => {
    const planQ = p[A] + p[Bk], prodQ = p['actual' + A] + p['actual' + Bk];
    const salesQ = prodQ * 0.985;
    const pa = p['price' + A], pb = p['price' + Bk];
    const planV = p[A] * pa + p[Bk] * pb, prodV = p['actual' + A] * pa + p['actual' + Bk] * pb;
    const amt = unit !== 'Quantity (MT)';
    const div = 1e7; // crore BDT
    return { m: MON[i], plan: amt ? planV / div : planQ, production: amt ? prodV / div : prodQ, sales: amt ? (prodV * 0.985) / div : salesQ, att: planQ ? (prodQ / planQ) * 100 : null, done: prodQ > 0 };
  });
  let cumP = 0, cumA = 0;
  const ytd = rows.map((r: any) => { cumP += r.plan; cumA += r.production; return { m: r.m, 'Cumulative plan': cumP, 'Cumulative production': r.done ? cumA : null }; });
  const doneRows = rows.filter((r: any) => r.done);
  const T = (k: string) => doneRows.reduce((s: number, r: any) => s + r[k], 0);
  const U = unit === 'Quantity (MT)' ? 'MT' : 'Cr BDT';
  const dg = unit === 'Quantity (MT)' ? 0 : 2;
  const mix = [{ n: A, v: c.salesPlan.reduce((s: number, p: any) => s + p['actual' + A], 0) }, { n: Bk, v: c.salesPlan.reduce((s: number, p: any) => s + p['actual' + Bk], 0) }];
  return (
    <Page title={`Production Dashboard — ${isC ? 'Cement' : 'Steel'}`} sub="Production performance against the Sales Plan, yearly and monthly, in quantity and amount"
      right={<>{canEdit && <Btn kind="s" onClick={() => setSp(true)}>Sales plan input</Btn>}<Sel aria-label="Measure" style={{ width: 200 }} options={['Quantity (MT)', 'Amount (Cr BDT)']} value={unit} onChange={(e: any) => setUnit(e.target.value)} /></>}>
      <div className="tiles">
        <div className="tile"><div className="tile-l">Sales plan YTD</div><div className="tile-v">{fmt(T('plan'), dg)}<span>{U}</span></div></div>
        <div className="tile g"><div className="tile-l">Production YTD</div><div className="tile-v">{fmt(T('production'), dg)}<span>{U}</span></div><div className="tile-s">Attainment {fmt((T('production') / T('plan')) * 100, 1)}%</div></div>
        <div className="tile"><div className="tile-l">Sales YTD</div><div className="tile-v">{fmt(T('sales'), dg)}<span>{U}</span></div></div>
        <div className="tile a"><div className="tile-l">Gap to plan YTD</div><div className="tile-v">{fmt(T('plan') - T('production'), dg)}<span>{U}</span></div></div>
      </div>
      <Tabs tabs={['Monthly', 'Yearly (cumulative)', 'Mix']} value={tab} onChange={setTab} />
      {sp && <SalesPlanForm c={c} A={A} B={Bk} onClose={() => setSp(false)} />}
      {tab === 'Monthly' && (
        <Card title={`Monthly production vs sales vs sales plan (${U})`}>
          <div style={{ height: 340 }}><ResponsiveContainer><ComposedChart data={rows}><CartesianGrid strokeDasharray="3 3" vertical={false} /><XAxis dataKey="m" fontSize={12} /><YAxis yAxisId="a" fontSize={11} /><YAxis yAxisId="b" orientation="right" domain={[80, 105]} unit="%" fontSize={11} /><Tooltip formatter={(v: any) => (typeof v === 'number' ? fmt(v, dg) : v)} /><Legend />
            <Bar yAxisId="a" dataKey="plan" name="Sales plan" fill="#c9d6ea" /><Bar yAxisId="a" dataKey="production" name="Production" fill={isC ? '#c55a11' : '#00807f'} /><Bar yAxisId="a" dataKey="sales" name="Sales" fill="#1f3864" />
            <Line yAxisId="b" dataKey="att" name="Attainment %" stroke="#2e7d32" strokeWidth={2} dot /></ComposedChart></ResponsiveContainer></div>
        </Card>
      )}
      {tab === 'Yearly (cumulative)' && (
        <Card title={`Year-to-date: cumulative production vs plan (${U})`}>
          <div style={{ height: 340 }}><ResponsiveContainer><ComposedChart data={ytd}><CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="m" fontSize={12} /><YAxis fontSize={11} /><Tooltip formatter={(v: any) => fmt(v, dg)} /><Legend />
            <Line dataKey="Cumulative plan" stroke="#7f8fa6" strokeDasharray="5 5" strokeWidth={2} /><Line dataKey="Cumulative production" stroke={isC ? '#c55a11' : '#00807f'} strokeWidth={3} /></ComposedChart></ResponsiveContainer></div>
        </Card>
      )}
      {tab === 'Mix' && (
        <div className="grid g2">
          <Card title={`Production mix YTD — ${A} vs ${Bk} (MT)`}>
            <div style={{ height: 300 }}><ResponsiveContainer><PieChart><Pie data={mix} dataKey="v" nameKey="n" outerRadius={110} label={(e: any) => `${e.n} ${fmt((e.v / (mix[0].v + mix[1].v)) * 100, 0)}%`}>{mix.map((_, i) => <Cell key={i} fill={i ? '#1f3864' : isC ? '#c55a11' : '#00807f'} />)}</Pie><Tooltip formatter={(v: any) => fmt(v, 0)} /></PieChart></ResponsiveContainer></div>
          </Card>
          <Card title="Monthly table">
            <table className="t"><thead><tr><th>Month</th><th className="n">Plan</th><th className="n">Production</th><th className="n">Sales</th><th className="n">Attainment</th></tr></thead>
              <tbody>{doneRows.map((r: any) => <tr key={r.m}><td>{r.m}</td><td className="n">{fmt(r.plan, dg)}</td><td className="n">{fmt(r.production, dg)}</td><td className="n">{fmt(r.sales, dg)}</td><td className="n">{fmt(r.att, 1)}%</td></tr>)}</tbody></table>
          </Card>
        </div>
      )}
    </Page>
  );
}

function SalesPlanForm({ c, A, B, onClose }: any) {
  const [month, setMonth] = useState(new Date().toISOString().slice(0, 7));
  const row = c.salesPlan.find((p: any) => p.month === month) || {};
  const [f, setF] = useState<any>({ a: row[A] ?? '', b: row[B] ?? '', pa: row['price' + A] ?? '', pb: row['price' + B] ?? '' });
  const pick = (m: string) => { setMonth(m); const r = c.salesPlan.find((p: any) => p.month === m) || {}; setF({ a: r[A] ?? '', b: r[B] ?? '', pa: r['price' + A] ?? '', pb: r['price' + B] ?? '' }); };
  const save = () => attempt(() => act('Sales plan updated', (x) => {
    const vals = [f.a, f.b, f.pa, f.pb].map(num);
    if (vals.some((v) => !(v >= 0))) throw new Error('All quantities and unit values must be 0 or more.');
    let r = x.salesPlan.find((p: any) => p.month === month);
    if (!r) { r = { month, ['actual' + A]: 0, ['actual' + B]: 0 }; x.salesPlan.push(r); x.salesPlan.sort((p: any, q: any) => p.month.localeCompare(q.month)); }
    r[A] = vals[0]; r[B] = vals[1]; r['price' + A] = vals[2]; r['price' + B] = vals[3];
    onClose(); return `Sales plan ${month}: ${A} ${vals[0]} MT @ ${vals[2]}, ${B} ${vals[1]} MT @ ${vals[3]}`;
  }), 'Sales plan saved.');
  const amt = (num(f.a) || 0) * (num(f.pa) || 0) + (num(f.b) || 0) * (num(f.pb) || 0);
  return (
    <Modal title="Sales plan input" onClose={onClose}>
      <div className="form">
        <Field label="Month" req><Inp type="month" value={month} onChange={(e: any) => pick(e.target.value)} /></Field>
        <Field label="Planned amount"><Inp readOnly value={`${fmt(amt / 1e7, 2)} Cr BDT`} /></Field>
        <Field label={`${A} plan (MT)`} req><Inp type="number" value={f.a} onChange={(e: any) => setF({ ...f, a: e.target.value })} /></Field>
        <Field label={`${A} unit value (BDT/MT)`} req><Inp type="number" value={f.pa} onChange={(e: any) => setF({ ...f, pa: e.target.value })} /></Field>
        <Field label={`${B} plan (MT)`} req><Inp type="number" value={f.b} onChange={(e: any) => setF({ ...f, b: e.target.value })} /></Field>
        <Field label={`${B} unit value (BDT/MT)`} req><Inp type="number" value={f.pb} onChange={(e: any) => setF({ ...f, pb: e.target.value })} /></Field>
      </div>
      <div className="actions"><Btn kind="s" onClick={onClose}>Cancel</Btn><Btn onClick={save}>Save plan</Btn></div>
    </Modal>
  );
}
