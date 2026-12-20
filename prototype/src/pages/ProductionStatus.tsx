import React from 'react';
import { useDB, stockOf } from '../data/store';
import { runMT, downtimeHours, isToday, silos as siloRows, millTotal, productionToday } from '../data/derive';
import { fmt, hm, shiftOf, STD_RATE, PRODUCT_LABEL, todayISO, localDay, GRADES } from '../data/calc';
import { Page, Card, Badge } from '../ui';

const PCOL: Record<string, string> = { PCC: '#2e75b6', 'OPC-ACSL': '#7b5ea7', OPC: '#16a085', 'OPC(FF)': '#b8860b', 'PPC-BIS': '#c0392b' };
const minsOfDay = (iso: string) => { const d = new Date(iso); return d.getHours() * 60 + d.getMinutes(); };
const nowMin = () => { const d = new Date(); return d.getHours() * 60 + d.getMinutes(); };
const pctOfDay = (m: number) => `${Math.max(0, Math.min(100, (m / 1440) * 100))}%`;

function Progress({ value, max, tone }: any) {
  const p = max ? Math.min(100, (value / max) * 100) : 0;
  return <div className="prog"><div className={`prog-bar ${tone || (p >= 90 ? 'g' : p >= 60 ? 'a' : 'r')}`} style={{ width: `${p}%` }} /></div>;
}

function Timeline({ rows, legend }: any) {
  const now = nowMin();
  return (
    <div className="tl">
      <div className="tl-axis">{[0, 4, 8, 12, 16, 20, 24].map((h) => <span key={h} style={{ left: pctOfDay(h * 60) }}>{String(h).padStart(2, '0')}:00</span>)}</div>
      {rows.map((r: any) => (
        <div className="tl-row" key={r.label}>
          <div className="tl-label"><b>{r.label}</b><small>{r.sub}</small></div>
          <div className="tl-track">
            {[8, 16].map((h) => <i key={h} className="tl-shift" style={{ left: pctOfDay(h * 60) }} />)}
            {r.segs.map((s: any, i: number) => (
              <div key={i} className={`tl-seg ${s.kind}`} title={s.title} style={{ left: pctOfDay(s.from), width: `calc(${pctOfDay(Math.max(s.to - s.from, 6))})`, background: s.color }}>{s.to - s.from > 110 ? s.text : ''}</div>
            ))}
            <i className="tl-now" style={{ left: pctOfDay(now) }} />
          </div>
        </div>
      ))}
      <div className="tl-legend">{legend.map(([l, c]: any) => <span key={l}><i style={{ background: c }} />{l}</span>)}<span><i className="now" />Now {hm(new Date().toISOString())}</span></div>
    </div>
  );
}

export default function ProductionStatus({ code }: any) {
  const db = useDB();
  const c = db.companies[code];
  return code === 'ACL' ? <Cement c={c} /> : <Steel c={c} />;
}

// ------------------------------------------------------------- cement
function Cement({ c }: any) {
  const today = todayISO();
  const prod = productionToday(c);
  const plan: Record<string, number> = {};
  c.planLines.filter((p: any) => p.date === today).forEach((p: any) => (plan[p.mill] = (plan[p.mill] || 0) + p.hours * (STD_RATE[p.mill]?.[p.product] || 0)));
  const total = Object.values(prod).reduce((s: number, r: any) => s + millTotal(r), 0);
  const planT = Object.values(plan).reduce((a, b) => a + b, 0);
  const elapsed = nowMin() / 1440;
  const expected = planT * elapsed;
  const sh = shiftOf(new Date());
  const shiftStart = { A: 0, B: 480, C: 960 }[sh] as number;
  const shiftPct = ((nowMin() - shiftStart) / 480) * 100;
  const rows = c.mills.map((m: any) => {
    const runs = c.runs.filter((r: any) => r.mill === m.code && isToday(r.start));
    const dts = c.downtime.filter((d: any) => d.mill === m.code && (isToday(d.from) || !d.to));
    const segs = [
      ...runs.map((r: any) => ({ kind: 'run', from: minsOfDay(r.start), to: r.stop ? minsOfDay(r.stop) : nowMin(), color: PCOL[r.product], text: `${PRODUCT_LABEL[r.product]}${r.close ? ` · ${fmt(runMT(r), 0)} MT` : ' · running'}`, title: `${r.id} ${PRODUCT_LABEL[r.product]} ${hm(r.start)}–${r.stop ? hm(r.stop) : 'now'}` })),
      ...dts.map((d: any) => ({ kind: 'down', from: isToday(d.from) ? minsOfDay(d.from) : 0, to: d.to && isToday(d.to) ? minsOfDay(d.to) : nowMin(), color: '#d64545', text: d.reason, title: `${d.reason} ${hm(d.from)}–${d.to ? hm(d.to) : 'open'}` })),
    ];
    const open = runs.find((r: any) => r.status === 'Open');
    const stop = c.downtime.find((d: any) => d.mill === m.code && !d.to);
    return { m, segs, mt: millTotal(prod[m.code]), plan: plan[m.code] || 0, state: stop ? 'Stopped' : open ? 'Running' : 'Idle', open, stop };
  });
  const sl = siloRows(c);
  const shiftsClosed = (c.shifts || {})[today] || {};
  const shiftTotals = ['A', 'B', 'C'].map((s) => ({ s, mt: c.runs.filter((r: any) => isToday(r.start) && r.shift === s).reduce((a: number, r: any) => a + runMT(r), 0), down: c.downtime.filter((d: any) => isToday(d.from) && shiftOf(new Date(d.from)) === s).reduce((a: number, d: any) => a + downtimeHours(d), 0) }));
  return (
    <Page title="Production Status" sub={`Live view of the grinding plant · Shift ${sh} · ${Math.round(shiftPct)}% of the shift elapsed`}>
      <div className="status-hero">
        <div className="hero-main">
          <div className="muted">Cement ground today</div>
          <div className="hero-v">{fmt(total, 0)} <span>/ {fmt(planT, 0)} MT plan</span></div>
          <Progress value={total} max={planT} />
          <div className="hero-sub"><span>Expected by now <b>{fmt(expected, 0)} MT</b></span><span>{total >= expected ? <Badge tone="g">Ahead of plan by {fmt(total - expected, 0)} MT</Badge> : <Badge tone="r">Behind plan by {fmt(expected - total, 0)} MT</Badge>}</span></div>
        </div>
        {rows.map((r: any) => (
          <div key={r.m.code} className={`hero-mill st-${r.state}`}>
            <div className="hm-h"><b>{r.m.code}</b><Badge tone={r.state === 'Running' ? 'g' : r.state === 'Stopped' ? 'r' : 'a'}>{r.state}</Badge></div>
            <div className="hm-v">{fmt(r.mt, 0)}<span> / {fmt(r.plan, 0)} MT</span></div>
            <Progress value={r.mt} max={r.plan} />
            <small>{r.stop ? `${r.stop.reason} since ${hm(r.stop.from)}` : r.open ? `${PRODUCT_LABEL[r.open.product]} → ${r.open.silo} · std ${STD_RATE[r.m.code][r.open.product]} MT/h` : 'No open run'}</small>
          </div>
        ))}
      </div>
      <Card title="Mill timeline — today (runs by product, downtime in red)">
        <Timeline rows={rows.map((r: any) => ({ label: r.m.code, sub: r.m.unit, segs: r.segs }))} legend={[...Object.entries(PCOL).map(([k, v]) => [PRODUCT_LABEL[k], v]), ['Downtime', '#d64545']]} />
      </Card>
      <div className="grid g2" style={{ marginTop: 16 }}>
        <Card title="Silo levels (book stock vs capacity)">
          {sl.map((s: any) => { const p = (s.now / s.capacity) * 100; return (
            <div key={s.code} className="silo-row">
              <div className="silo-l"><b>{s.code}</b><small>{PRODUCT_LABEL[s.product]}</small></div>
              <div className="silo-bar"><div style={{ width: `${Math.min(100, p)}%`, background: p > 90 ? '#d64545' : p < 15 ? '#b26a00' : PCOL[s.product] }} /></div>
              <div className="silo-v">{fmt(s.now, 0)} / {fmt(s.capacity, 0)} MT<small>{fmt(p, 0)}%{p > 90 ? ' · near full' : p < 15 ? ' · low' : ''}</small></div>
            </div>); })}
        </Card>
        <Card title="Shift summary — today">
          <table className="t"><thead><tr><th>Shift</th><th>Window</th><th className="n">Produced MT</th><th className="n">Downtime h</th><th>Status</th></tr></thead>
            <tbody>{shiftTotals.map((x) => <tr key={x.s}><td><b>{x.s}</b></td><td>{({ A: '00–08', B: '08–16', C: '16–24' } as any)[x.s]}</td><td className="n">{fmt(x.mt, 1)}</td><td className="n">{fmt(x.down, 1)}</td>
              <td>{shiftsClosed[x.s] ? <Badge tone="g">Closed by {shiftsClosed[x.s].by}</Badge> : x.s === sh ? <Badge tone="a">Running</Badge> : x.s < sh ? <Badge tone="r">Not closed</Badge> : <Badge tone="n">Upcoming</Badge>}</td></tr>)}</tbody></table>
          <div className="kpi-row" style={{ marginTop: 14 }}><div>Clinker cover<b>{fmt(stockOf(c, '6841') / Math.max(1, c.history.slice(-7).reduce((s: number, h: any) => s + (h.m1 + h.m2 + h.m3) * 0.62, 0) / 7), 1)} days</b></div><div>Open stoppages<b>{c.downtime.filter((d: any) => !d.to).length}</b></div><div>Day status<b>{(c.dayClose || {})[today] ? 'Closed' : (c.daySubmit || {})[today]?.status === 'Pending' ? 'Submitted' : 'Open'}</b></div></div>
        </Card>
      </div>
    </Page>
  );
}

// ------------------------------------------------------------- steel
const STEPS = ['Charged', '50% QC', 'Alloys', '100% QC', 'Approved', 'Released', 'Billet', 'Rolled', 'Cut / FG'];
function heatStep(c: any, h: any) {
  const st = c.stage;
  if (st.cutting.some((x: any) => x.heat === h.no)) return 8;
  if (st.rolling.some((x: any) => x.heat === h.no)) return 7;
  if (st.billet.some((x: any) => x.heat === h.no)) return 6;
  if (h.status === 'Released') return 5;
  if (h.status === 'Approved') return 4;
  if (h.status === 'Waiting for QC (100%)' || h.status === 'Waiting for QC (Correction)' || h.status === 'Correction Required') return 3;
  if (h.status === 'Add alloys (50% result)') return 2;
  if (h.status === 'Waiting for QC (50%)') return 1;
  return 0;
}
function Steel({ c }: any) {
  const today = todayISO();
  const st = c.stage;
  const sum = (a: any[], k: string) => a.reduce((s, x) => s + (+x[k] || 0), 0);
  const heats = c.heats.filter((h: any) => h.date === today);
  const furnaceFG = sum(heats, 'fgMT');
  const inFurnace = c.heats.filter((h: any) => !['Released'].includes(h.status)).reduce((s: number, h: any) => s + h.charge, 0);
  const released = sum(c.heats.filter((h: any) => h.status === 'Released'), 'released');
  const stages = [
    { k: 'Furnace', wip: inFurnace, out: furnaceFG, unit: `${c.heats.filter((h: any) => h.status !== 'Released').length} heats open`, y: null },
    { k: 'Billet', wip: released - sum(st.billet, 'receivedMT'), out: sum(st.billet, 'mt'), unit: `${sum(st.billet, 'pcs')} PCS`, y: sum(st.billet, 'receivedMT') ? sum(st.billet, 'mt') / sum(st.billet, 'receivedMT') : null },
    { k: 'Roughing Mill', wip: sum(st.billet, 'releasedMT') - sum(st.rolling, 'recvMT'), out: sum(st.rolling, 'outMT'), unit: `${sum(st.rolling, 'rolledPcs')} billets rolled`, y: sum(st.rolling, 'recvMT') ? sum(st.rolling, 'outMT') / sum(st.rolling, 'recvMT') : null },
    { k: 'Cooling Pad', wip: sum(st.rolling, 'outMT') - sum(st.cooling, 'recvMT') + st.cooling.reduce((s: number, p: any) => s + p.recvMT - p.toCutting - p.loss, 0), out: sum(st.cooling, 'toCutting'), unit: 'on beds', y: null },
    { k: 'Cutting Pad', wip: sum(st.cooling, 'toCutting') - sum(st.cutting, 'recvMT'), out: sum(st.cutting, 'bendMT') + sum(st.cutting, 'straightMT'), unit: `Bend ${fmt(sum(st.cutting, 'bendMT'), 1)} · Straight ${fmt(sum(st.cutting, 'straightMT'), 1)}`, y: sum(st.cutting, 'recvMT') ? (sum(st.cutting, 'bendMT') + sum(st.cutting, 'straightMT')) / sum(st.cutting, 'recvMT') : null },
    { k: 'Finished Goods', wip: sum(c.fg, 'mt') - (c.fgOut || []).reduce((s: number, o: any) => s + o.mt, 0), out: null, unit: 'in stock', y: null },
  ];
  const target = c.dailyTargetMT || 80;
  const fgToday = sum(st.cutting.filter((x: any) => x.date === today), 'bendMT') + sum(st.cutting.filter((x: any) => x.date === today), 'straightMT');
  const HCOL: Record<string, string> = { Released: '#2e7d32', Approved: '#43a047', HOLD: '#d64545', 'Correction Required': '#e67e22' };
  const rows = c.furnaces.map((f: any) => ({ label: f.code, sub: f.display, segs: c.heats.filter((h: any) => h.furnace === f.code && h.date === today).map((h: any) => ({ kind: 'run', from: minsOfDay(h.opened), to: h.closed ? minsOfDay(h.closed) : nowMin(), color: HCOL[h.status] || '#b8860b', text: `${h.no} · ${h.status}`, title: `${h.no} ${h.grade} ${h.status}` })) }));
  return (
    <Page title="Production Status" sub="Live view of the melt shop and rolling mill: work in progress at every stage, furnace timeline and heat tracker">
      <div className="status-hero">
        <div className="hero-main">
          <div className="muted">Finished goods cut today</div>
          <div className="hero-v">{fmt(fgToday, 1)} <span>/ {fmt(target, 0)} MT daily target</span></div>
          <Progress value={fgToday} max={target} />
          <div className="hero-sub"><span>Furnace FG today <b>{fmt(furnaceFG, 1)} MT</b></span><span>Heats today <b>{heats.length}</b></span></div>
        </div>
        {[['Waiting for QC', c.heats.filter((h: any) => h.status.startsWith('Waiting')).length, 'a'], ['Correction / alloys', c.heats.filter((h: any) => h.status === 'Correction Required' || h.status === 'Add alloys (50% result)').length, 'a'], ['On HOLD', c.heats.filter((h: any) => h.status === 'HOLD').length, 'r']].map(([l, v, t]: any) => (
          <div key={l} className={`hero-mill st-${t === 'r' && v ? 'Stopped' : 'Idle'}`}><div className="hm-h"><b>{l}</b></div><div className="hm-v">{v}<span> heats</span></div></div>
        ))}
      </div>
      <Card title="Production pipeline — work in progress and output by stage (MT)">
        <div className="pipe">
          {stages.map((s, i) => (
            <React.Fragment key={s.k}>
              {i > 0 && <div className="pipe-arrow">→</div>}
              <div className={`pipe-st ${s.wip > 0.05 ? 'busy' : ''}`}>
                <div className="pipe-k">{s.k}</div>
                <div className="pipe-wip">{fmt(Math.max(0, s.wip), 1)}<span>MT {s.k === 'Finished Goods' ? 'stock' : 'WIP'}</span></div>
                {s.out != null && <div className="pipe-out">Output {fmt(s.out, 1)} MT</div>}
                <div className="pipe-u">{s.unit}</div>
                {s.y != null && <div className="pipe-y">Yield {fmt(s.y * 100, 1)}%</div>}
              </div>
            </React.Fragment>
          ))}
        </div>
      </Card>
      <Card title="Furnace timeline — today's heats" className="mt">
        <Timeline rows={rows} legend={[['Released', '#2e7d32'], ['Approved', '#43a047'], ['In progress / QC', '#b8860b'], ['Correction', '#e67e22'], ['HOLD', '#d64545']]} />
      </Card>
      <Card title="Heat tracker" className="mt">
        <table className="t"><thead><tr><th>Heat</th><th>Furnace</th><th>Grade</th><th style={{ minWidth: 520 }}>Progress</th><th>Status</th></tr></thead>
          <tbody>{c.heats.map((h: any) => { const s = heatStep(c, h); const hold = h.status === 'HOLD'; return (
            <tr key={h.no}><td><b>{h.no}</b></td><td>{h.furnace}</td><td>{GRADES[h.grade]?.label}</td>
              <td><div className="stepper">{STEPS.map((x, i) => <div key={x} className={`step ${i < s ? 'done' : i === s ? (hold ? 'hold' : 'cur') : ''}`}><i />{x}</div>)}</div></td>
              <td><Badge>{h.status}</Badge></td></tr>); })}</tbody></table>
      </Card>
    </Page>
  );
}
