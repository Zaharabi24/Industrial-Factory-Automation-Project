import React, { useState } from 'react';
import { useDB, act, stockOf, user } from '../data/store';
import { productionToday, millTotal, consumptionToday, dispatchToday, downtimeToday, downtimeHours, silos, FEEDER_ITEM, runMT } from '../data/derive';
import { localDay, fmt, PRODUCTS, PRODUCT_LABEL, FEEDERS, STD_RATE, todayISO, dmy, nowISO, hm } from '../data/calc';
import { Page, Card, Badge, Btn, Sel, attempt } from '../ui';

export default function DailyReport({ code, canEdit }: any) {
  const db = useDB();
  const c = db.companies[code];
  const today = todayISO();
  const days = [today, ...c.history.map((h: any) => h.date).reverse()];
  const [day, setDay] = useState(today);
  const closed = (c.dayClose || {})[today];
  const live = day === today;
  return (
    <Page title="Daily Production Report" sub="Built automatically from the CCR Mill Log, laboratory, store and dispatch records. Nobody types it; closed days are locked."
      right={<>
        <Sel aria-label="Report date" style={{ width: 230 }} value={day} onChange={(e: any) => setDay(e.target.value)} options={days.map((d) => ({ value: d, label: d === today ? `${dmy(d)} (today${closed ? ', closed' : ', live'})` : `${dmy(d)} (closed & locked)` }))} />
        <Btn kind="s" onClick={() => window.print()}>Print / PDF</Btn>
      </>}>
      <Card>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
          <div><b>Anwar Cement Ltd — Gazaria</b><div className="muted" style={{ fontSize: 13 }}>Daily production report · {dmy(day)}</div></div>
          {live && !closed ? <Badge tone="a">Live — day not closed</Badge> : <Badge tone="g">Closed & locked</Badge>}
        </div>
      </Card>
      {live ? <Live c={c} closed={closed} canEdit={canEdit} /> : <Past h={c.history.find((x: any) => x.date === day)} />}
    </Page>
  );
}

function Live({ c, closed, canEdit }: any) {
  const prod = productionToday(c);
  const today = todayISO();
  const planBy: Record<string, number> = {};
  c.planLines.filter((p: any) => p.date === today).forEach((p: any) => (planBy[p.mill] = (planBy[p.mill] || 0) + p.hours * (STD_RATE[p.mill]?.[p.product] || 0)));
  const used = consumptionToday(c);
  const disp = dispatchToday(c);
  const dts = downtimeToday(c);
  const tot = (p: string) => Object.values(prod).reduce((s: number, r: any) => s + (r[p] || 0), 0);
  const grand = Object.values(prod).reduce((s: number, r: any) => s + millTotal(r), 0);
  const planT = Object.values(planBy).reduce((a, b) => a + b, 0);
  const runH = (m: string) => c.runs.filter((r: any) => r.mill === m && localDay(r.start) === today).reduce((s: number, r: any) => s + (r.hours || 0), 0);
  const dtH = (m: string) => dts.filter((d: any) => d.mill === m).reduce((s: number, d: any) => s + downtimeHours(d), 0);
  const recvToday = (item: string) => c.movements.filter((m: any) => m.item === item && m.type === 'Stock In' && m.date === today).reduce((s: number, m: any) => s + m.qty, 0);
  const chain = ['Plant Head'];
  const approvals = (c.dayApprovals || {})[today] || [];
  const approve = () => attempt(() => act('Daily report approved', (x) => {
    x.dayApprovals = x.dayApprovals || {}; x.dayApprovals[today] = x.dayApprovals[today] || [];
    x.dayApprovals[today].push({ step: 'Plant Head', by: user().name, at: nowISO() });
    x.dayClose = x.dayClose || {}; x.dayClose[today] = { by: user().name, at: nowISO() };
    return `Daily report ${today} approved and day closed`;
  }), 'Day closed and report locked. Distributed by e-mail to the configured list.');
  return (
    <>
      <div className="grid" style={{ marginTop: 16 }}>
        <Card title="1. Production (MT)">
          <table className="t"><thead><tr><th>Mill</th>{PRODUCTS.map((p) => <th key={p} className="n">{PRODUCT_LABEL[p]}</th>)}<th className="n">Total</th><th className="n">Plan</th><th className="n">vs plan</th><th className="n">Run h</th><th className="n">Down h</th><th className="n">Rate MT/h</th></tr></thead>
            <tbody>
              {c.mills.map((m: any) => { const t = millTotal(prod[m.code]); const rh = runH(m.code); return (
                <tr key={m.code}><td>{m.code}</td>{PRODUCTS.map((p) => <td key={p} className="n">{fmt(prod[m.code][p] || 0)}</td>)}<td className="n"><b>{fmt(t)}</b></td><td className="n">{fmt(planBy[m.code] || 0, 0)}</td>
                  <td className="n" style={{ color: planBy[m.code] && t / planBy[m.code] < 0.85 ? '#c62828' : undefined }}>{planBy[m.code] ? fmt((t / planBy[m.code]) * 100, 0) + '%' : '—'}</td><td className="n">{fmt(rh)}</td><td className="n">{fmt(dtH(m.code))}</td><td className="n">{rh ? fmt(t / rh) : '—'}</td></tr>); })}
              <tr className="tot"><td>Total</td>{PRODUCTS.map((p) => <td key={p} className="n">{fmt(tot(p))}</td>)}<td className="n">{fmt(grand)}</td><td className="n">{fmt(planT, 0)}</td><td className="n">{planT ? fmt((grand / planT) * 100, 0) + '%' : '—'}</td><td /><td /><td /></tr>
            </tbody></table>
          <p className="muted" style={{ fontSize: 12, marginBottom: 0 }}>Production = Σ feeder totaliser deltas of closed runs (measured). Open runs post when closed.</p>
        </Card>
        <div className="grid g2">
          <Card title="2. Raw material (MT)">
            <table className="t"><thead><tr><th>Material</th><th className="n">Open</th><th className="n">Recv</th><th className="n">Used</th><th className="n">Close</th><th className="n">Mix %</th></tr></thead>
              <tbody>{FEEDERS.map((f) => { const close = stockOf(c, FEEDER_ITEM[f]); const u = used[f]; const r = recvToday(FEEDER_ITEM[f]); return (
                <tr key={f}><td>{f}</td><td className="n">{fmt(close + u - r)}</td><td className="n">{fmt(r)}</td><td className="n">{fmt(u)}</td><td className="n"><b>{fmt(close)}</b></td><td className="n">{grand ? fmt((u / grand) * 100) : '—'}</td></tr>); })}</tbody></table>
          </Card>
          <Card title="3. Dispatch">
            <div className="kpi-row"><div>Bagged (DN issued)<b>{fmt(disp.bags, 0)} bags = {fmt(disp.bags / 20)} MT</b></div><div>Bulk<b>{fmt(disp.bulk)} MT</b></div></div>
            <table className="t"><thead><tr><th>Silo</th><th className="n">Open</th><th className="n">Close</th></tr></thead>
              <tbody>{silos(c).map((s: any) => <tr key={s.code}><td>{PRODUCT_LABEL[s.product]}</td><td className="n">{fmt(s.open, 0)}</td><td className="n">{fmt(s.now, 0)}</td></tr>)}</tbody></table>
          </Card>
        </div>
        <Card title="4. Downtime">
          <table className="t"><thead><tr><th>Mill</th><th>From</th><th>To</th><th className="n">h</th><th>Category</th><th>Reason</th><th>Detail</th></tr></thead>
            <tbody>{dts.map((d: any) => <tr key={d.id}><td>{d.mill}</td><td>{hm(d.from)}</td><td>{d.to ? hm(d.to) : <Badge tone="a">open</Badge>}</td><td className="n">{fmt(downtimeHours(d))}</td><td>{d.category}</td><td>{d.reason}</td><td>{d.detail}</td></tr>)}</tbody></table>
        </Card>
        <Card title="5. Approval">
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            {chain.map((s, i) => { const done = approvals.find((a: any) => a.step === s); return <span key={s} className="chip">{s}: {done ? '✔ approved' : 'pending'}</span>; })}
            <div style={{ flex: 1 }} />
            {closed ? <span className="muted" style={{ fontSize: 13 }}>Closed by {closed.by} at {hm(closed.at)}. Re-opening needs a reason and approval.</span>
              : canEdit ? <Btn onClick={approve}>Approve & close day</Btn> : <span className="muted" style={{ fontSize: 13 }}>Waiting for the Plant Head.</span>}
          </div>
        </Card>
      </div>
    </>
  );
}

function Past({ h }: any) {
  if (!h) return null;
  return (
    <div className="grid" style={{ marginTop: 16 }}>
      <Card title="1. Production (MT)">
        <table className="t"><thead><tr><th>Mill</th><th className="n">Production</th><th className="n">Run h</th><th className="n">Rate MT/h</th></tr></thead>
          <tbody>{[['Mill-1', h.m1, h.h1], ['Mill-2', h.m2, h.h2], ['Mill-3', h.m3, h.h3]].map(([m, p, rh]: any) => <tr key={m}><td>{m}</td><td className="n">{fmt(p)}</td><td className="n">{fmt(rh)}</td><td className="n">{rh ? fmt(p / rh) : '—'}</td></tr>)}
            <tr className="tot"><td>Total</td><td className="n">{fmt(h.m1 + h.m2 + h.m3)}</td><td /><td /></tr></tbody></table>
      </Card>
      <div className="grid g2">
        <Card title="3. Dispatch"><div className="kpi-row"><div>Bags delivered<b>{fmt(h.bags, 0)} = {fmt(h.bags / 20)} MT</b></div><div>Bulk (ACSL)<b>{fmt(h.bulkACSL)} MT</b></div><div>Bulk PCC<b>{fmt(h.bulkPCC)} MT</b></div><div>Bags packed<b>{fmt(h.packed, 0)}</b></div></div></Card>
        <Card title="4. Downtime">{h.down ? h.down.split(';').map((s: string, i: number) => <div key={i} style={{ fontSize: 13 }}>{s.trim()}</div>) : <div className="empty">No downtime.</div>}</Card>
      </div>
      <p className="muted" style={{ fontSize: 12 }}>History loaded as summary records. The raw-material block is not shown for history because it was based on typed recipes, not measurements.</p>
    </div>
  );
}
