import React, { useState } from 'react';
import { useDB, act, stockOut } from '../data/store';
import { runMT, runEstimate, runFeederMT, downtimeHours, FEEDER_ITEM, isToday } from '../data/derive';
import { fmt, hm, shiftOf, STD_RATE, FEEDERS, PRODUCTS, PRODUCT_LABEL, nowISO, hoursBetween, todayISO } from '../data/calc';
import { Page, Card, Btn, Badge, Modal, Field, Inp, Sel, attempt, ViewOnly, Tile, num } from '../ui';
import DayControl from './DayControl';

const TOL = 1.5; // percentage points

export default function CCR({ code, canEdit, role }: any) {
  const db = useDB();
  const c = db.companies[code];
  const [start, setStart] = useState(false);
  const [read, setRead] = useState<any>(null);
  const [dt, setDt] = useState(false);
  const [closeDt, setCloseDt] = useState<any>(null);
  const runs = c.runs.filter((r: any) => isToday(r.start));
  const dayClosed = (c.dayClose || {})[todayISO()];
  const edit = canEdit && !dayClosed;
  const mixDev = (r: any) => {
    if (!r.close) return null;
    const fm = runFeederMT(r), t = runMT(r), rec = c.recipes.find((x: any) => x.id === r.recipe);
    if (!t || !rec) return null;
    let worst = { f: '', d: 0 };
    FEEDERS.forEach((f) => { const d = (fm[f] / t) * 100 - (rec.mix[f] || 0); if (Math.abs(d) > Math.abs(worst.d)) worst = { f, d }; });
    return worst;
  };
  return (
    <Page title="CCR Mill Log" sub={`Shift ${shiftOf(new Date())} · shifts A 00–08 · B 08–16 · C 16–24 · production = Σ feeder totaliser deltas`}
      right={edit && <><Btn kind="s" onClick={() => setDt(true)}>+ Downtime</Btn><Btn onClick={() => setStart(true)}>+ Start product run</Btn></>}>
      {!canEdit && <ViewOnly />}
      {(c.alerts || []).filter((a: any) => isToday(a.at)).slice(0, 3).map((a: any, i: number) => <div key={i} className="err" role="alert">QC alert {hm(a.at)} — {a.text}</div>)}
      {dayClosed && <div className="viewonly">Today is closed and locked by the Plant Head. Re-opening requires a reason and approval.</div>}
      <div className="tiles">
        {c.mills.map((m: any) => {
          const open = runs.find((r: any) => r.mill === m.code && r.status === 'Open');
          const stop = c.downtime.find((d: any) => d.mill === m.code && !d.to);
          const mt = runs.filter((r: any) => r.mill === m.code).reduce((s: number, r: any) => s + runMT(r), 0);
          return <Tile key={m.code} label={`${m.code} · ${m.unit}`} value={fmt(mt, 0)} unit="MT today" tone={stop ? 'r' : open ? 'g' : 'a'}
            sub={stop ? `Stopped — ${stop.reason} since ${hm(stop.from)}` : open ? `Running ${PRODUCT_LABEL[open.product]} · ${open.recipe} · since ${hm(open.start)} · std ${STD_RATE[m.code][open.product]} MT/h` : 'Idle — no open run'} />;
        })}
      </div>
      <Card title="Shift log and day close" className="mb">
        <DayControl c={c} role={role} />
      </Card>
      <Card title="Product runs today">
        <table className="t"><thead><tr><th>Run</th><th>Shift</th><th>Mill</th><th>Product</th><th>Silo</th><th>Time</th><th className="n">Run h</th><th className="n">Measured MT</th><th className="n">Estimate (h × rate)</th><th className="n">Diff</th><th>Mix vs recipe</th><th>Status</th><th /></tr></thead>
          <tbody>{runs.map((r: any) => { const mt = runMT(r), est = runEstimate(r), md = mixDev(r); return (
            <tr key={r.id}><td style={{ fontSize: 12 }}>{r.id}</td><td>{r.shift}</td><td>{r.mill}</td><td>{PRODUCT_LABEL[r.product]}</td><td>{r.silo}</td><td>{hm(r.start)}–{r.stop ? hm(r.stop) : '…'}</td>
              <td className="n">{r.hours ?? '—'}</td><td className="n"><b>{r.close ? fmt(mt) : '—'}</b></td><td className="n">{r.close ? fmt(est) : '—'}</td><td className="n">{r.close ? fmt(mt - est) : '—'}</td>
              <td>{md ? (Math.abs(md.d) <= TOL ? <Badge tone="g">Within ±{TOL} pp</Badge> : <Badge tone="r">{md.f} {md.d > 0 ? '+' : ''}{fmt(md.d)} pp</Badge>) : '—'}</td>
              <td><Badge>{r.status}</Badge></td><td>{r.status === 'Open' && edit && <Btn kind="s" className="btn s sm" onClick={() => setRead(r)}>Readings</Btn>}</td></tr>); })}</tbody></table>
      </Card>
      <div className="grid g2" style={{ marginTop: 16 }}>
        <Card title="Downtime (coded)">
          <table className="t"><thead><tr><th>Mill</th><th>Equipment</th><th>From</th><th>To</th><th className="n">h</th><th>Reason</th><th>Detail</th><th /></tr></thead>
            <tbody>{c.downtime.filter((d: any) => isToday(d.from) || !d.to).map((d: any) => (
              <tr key={d.id}><td>{d.mill}</td><td>{d.equipment}</td><td>{hm(d.from)}</td><td>{d.to ? hm(d.to) : <Badge tone="a">open</Badge>}</td><td className="n">{fmt(downtimeHours(d))}</td><td>{d.category} · {d.reason}</td><td>{d.detail}</td>
                <td>{!d.to && edit && <Btn kind="s" className="btn s sm" onClick={() => setCloseDt(d)}>Close</Btn>}</td></tr>))}</tbody></table>
        </Card>
        <Card title="Approved recipes (lab-approved versions only)">
          <table className="t"><thead><tr><th>Version</th><th>Product</th><th>Mills</th>{FEEDERS.map((f) => <th key={f} className="n">{f} %</th>)}</tr></thead>
            <tbody>{c.recipes.map((r: any) => <tr key={r.id}><td style={{ fontSize: 12 }}>{r.id}</td><td>{PRODUCT_LABEL[r.product]}</td><td style={{ fontSize: 12 }}>{r.mills.join(', ')}</td>{FEEDERS.map((f) => <td key={f} className="n">{r.mix[f]}</td>)}</tr>)}</tbody></table>
        </Card>
      </div>
      {start && <StartRun c={c} onClose={() => setStart(false)} />}
      {read && <Readings c={c} run={read} onClose={() => setRead(null)} />}
      {dt && <Downtime c={c} onClose={() => setDt(false)} />}
      {closeDt && <CloseDowntime d={closeDt} onClose={() => setCloseDt(null)} />}
    </Page>
  );
}

function StartRun({ c, onClose }: any) {
  const [f, setF] = useState<any>({ mill: 'Mill-1', product: 'PCC', silo: '' });
  const prods = PRODUCTS.filter((p) => STD_RATE[f.mill]?.[p]);
  const recipe = c.recipes.find((r: any) => r.product === f.product && r.mills.includes(f.mill) && r.status === 'Active');
  const silos = c.silos.filter((s: any) => s.product === f.product);
  const save = () => attempt(() => act('Product run started', (x) => {
    if (x.runs.some((r: any) => r.mill === f.mill && r.status === 'Open')) throw new Error(`${f.mill} already has an open run. Close it before starting another.`);
    const stop = x.downtime.find((d: any) => d.mill === f.mill && !d.to);
    if (stop) throw new Error(`${f.mill} has an open stoppage (${stop.reason}). Close the stoppage first.`);
    if (!recipe) throw new Error('No lab-approved recipe exists for this product and mill.');
    const silo = f.silo || silos[0]?.code;
    if (!silo) throw new Error('No silo is assigned to this product.');
    const last = [...x.runs].reverse().find((r: any) => r.mill === f.mill && r.close);
    const sh = shiftOf(new Date());
    const n = x.runs.filter((r: any) => r.mill === f.mill && isToday(r.start) && r.shift === sh).length + 1;
    const id = `MR-${f.mill.replace('Mill-', 'M')}-${todayISO().slice(2).replace(/-/g, '')}-${sh}-${n}`;
    x.runs.push({ id, mill: f.mill, product: f.product, recipe: recipe.id, silo, shift: sh, start: nowISO(), stop: null, status: 'Open', open: last ? { ...last.close } : Object.fromEntries(FEEDERS.map((k) => [k, 0])), close: null, hours: null });
    onClose();
    return `Run ${id} started on ${f.mill} (${f.product}, ${recipe.id})`;
  }), 'Run started. Opening totalisers carried from the last closed run.');
  return (
    <Modal title="Start product run" onClose={onClose}>
      <div className="form">
        <Field label="Mill" req><Sel options={c.mills.map((m: any) => m.code)} value={f.mill} onChange={(e: any) => setF({ ...f, mill: e.target.value, product: 'PCC', silo: '' })} /></Field>
        <Field label="Product" req><Sel options={prods.map((p) => ({ value: p, label: PRODUCT_LABEL[p] }))} value={f.product} onChange={(e: any) => setF({ ...f, product: e.target.value, silo: '' })} /></Field>
        <Field label="Recipe version" hint="Read-only: current lab-approved recipe"><Inp readOnly value={recipe ? recipe.id : 'No approved recipe'} /></Field>
        <Field label="Destination silo" req><Sel options={silos.map((s: any) => s.code)} value={f.silo || silos[0]?.code || ''} onChange={(e: any) => setF({ ...f, silo: e.target.value })} /></Field>
      </div>
      <div className="actions"><Btn kind="s" onClick={onClose}>Cancel</Btn><Btn onClick={save}>Start run</Btn></div>
    </Modal>
  );
}

function Readings({ c, run, onClose }: any) {
  const rec = c.recipes.find((r: any) => r.id === run.recipe);
  const [vals, setVals] = useState<any>(Object.fromEntries(FEEDERS.map((f) => [f, ''])));
  const elapsed = Math.max(0.1, Math.round(hoursBetween(run.start, nowISO()) * 10) / 10);
  const [hours, setHours] = useState<any>(Math.min(8, elapsed));
  const delta = (f: string) => (vals[f] === '' ? 0 : num(vals[f]) - run.open[f]);
  const total = FEEDERS.reduce((s, f) => s + Math.max(0, delta(f)), 0);
  const est = (num(hours) || 0) * (STD_RATE[run.mill][run.product] || 0);
  const close = () => attempt(() => act('Run closed & signed', (x) => {
    const r = x.runs.find((y: any) => y.id === run.id);
    const h = num(hours);
    if (!(h > 0) || h > 8) throw new Error('Run hours must be between 0 and 8 (one shift).');
    FEEDERS.forEach((f) => { if (vals[f] === '') throw new Error(`Enter the closing totaliser for ${f}.`); if (num(vals[f]) < run.open[f]) throw new Error(`${f}: closing totaliser ${vals[f]} is lower than opening ${run.open[f]}.`); });
    r.close = Object.fromEntries(FEEDERS.map((f) => [f, num(vals[f])]));
    r.hours = h; r.stop = nowISO(); r.status = 'Closed';
    FEEDERS.forEach((f) => { const q = num(vals[f]) - run.open[f]; if (q > 0) stockOut(x, FEEDER_ITEM[f], Math.round(q * 1000) / 1000, `Consumption ${run.id}`); });
    onClose();
    return `Run ${run.id} closed: ${fmt(total)} MT measured (estimate ${fmt(est)} MT)`;
  }), 'Run closed. Production posted to the silo; consumption posted to raw-material stock.');
  return (
    <Modal title={`Feeder readings — ${run.id}`} onClose={onClose} wide>
      <div className="hint">Enter the closing totaliser (MT) for each feeder. Opening values come from the previous closed run. Recipe {rec?.id}.</div>
      <table className="t"><thead><tr><th>Feeder</th><th className="n">Opening</th><th>Closing totaliser</th><th className="n">Feeder MT</th><th className="n">Recipe %</th><th className="n">Actual %</th></tr></thead>
        <tbody>{FEEDERS.map((f) => { const d = Math.max(0, delta(f)); const pct = total ? (d / total) * 100 : 0; const dev = pct - (rec?.mix[f] || 0); return (
          <tr key={f}><td>{f}</td><td className="n">{fmt(run.open[f], 1)}</td><td><Inp aria-label={`${f} closing`} type="number" value={vals[f]} onChange={(e: any) => setVals({ ...vals, [f]: e.target.value })} style={{ maxWidth: 160 }} /></td>
            <td className="n">{fmt(d)}</td><td className="n">{rec?.mix[f]}</td><td className={`n ${total && Math.abs(dev) > TOL ? 'warn' : ''}`}>{total ? fmt(pct) : '—'}</td></tr>); })}</tbody></table>
      <div className="form" style={{ marginTop: 12 }}>
        <Field label="Run hours" req hint="≤ 8 h (one shift)"><Inp type="number" step="0.1" value={hours} onChange={(e: any) => setHours(e.target.value)} /></Field>
        <div className="kpi-row" style={{ alignSelf: 'end' }}><div>Cement produced (Σ feeders)<b>{fmt(total)} MT</b></div><div>Excel method (h × rate)<b>{fmt(est)} MT</b></div><div>Rate<b>{num(hours) ? fmt(total / num(hours)) : '—'} MT/h</b></div></div>
      </div>
      <div className="actions"><Btn kind="s" onClick={onClose}>Cancel</Btn><Btn onClick={close}>Close run & sign</Btn></div>
    </Modal>
  );
}

function Downtime({ c, onClose }: any) {
  const nowLocal = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16);
  const [f, setF] = useState<any>({ mill: 'Mill-1', equipment: '', category: 'Mechanical', reason: c.reasonCodes.Mechanical[0], from: nowLocal, to: '', detail: '' });
  const s = (k: string) => (e: any) => setF({ ...f, [k]: e.target.value });
  const save = () => attempt(() => act('Downtime recorded', (x) => {
    if (!f.from) throw new Error('"From" is required.');
    if (f.to && new Date(f.to) <= new Date(f.from)) throw new Error('"To" must be later than "From".');
    if (f.reason === 'Other' && !f.detail.trim()) throw new Error('Detail is mandatory when the reason is Other.');
    if (!f.to && x.downtime.some((d: any) => d.mill === f.mill && !d.to)) throw new Error(`${f.mill} already has an open stoppage. Close it instead of re-entering.`);
    const open = x.runs.find((r: any) => r.mill === f.mill && r.status === 'Open');
    x.downtime.push({ id: 'DT-' + Date.now(), mill: f.mill, equipment: f.equipment || '—', category: f.category, reason: f.reason, from: new Date(f.from).toISOString(), to: f.to ? new Date(f.to).toISOString() : null, detail: f.detail });
    onClose();
    return `Downtime ${f.mill} ${f.reason}${open && !f.to ? ' (open run continues; close it with actual run hours)' : ''}`;
  }), 'Downtime saved.');
  return (
    <Modal title="Record downtime" onClose={onClose}>
      <div className="form">
        <Field label="Mill" req><Sel options={c.mills.map((m: any) => m.code)} value={f.mill} onChange={s('mill')} /></Field>
        <Field label="Equipment"><Sel placeholder="— select —" options={['RB', 'ID fan', 'Bucket elevator', 'Bag filter', 'Separator', 'Compressor', 'Feeder', 'Mill drive']} value={f.equipment} onChange={s('equipment')} /></Field>
        <Field label="Category" req><Sel options={Object.keys(c.reasonCodes)} value={f.category} onChange={(e: any) => setF({ ...f, category: e.target.value, reason: c.reasonCodes[e.target.value][0] })} /></Field>
        <Field label="Reason code" req><Sel options={c.reasonCodes[f.category]} value={f.reason} onChange={s('reason')} /></Field>
        <Field label="From" req><Inp type="datetime-local" value={f.from} onChange={s('from')} /></Field>
        <Field label="To" hint="Leave blank if the mill is still stopped"><Inp type="datetime-local" value={f.to} onChange={s('to')} /></Field>
        <Field label="Detail" req={f.reason === 'Other'}><Inp value={f.detail} onChange={s('detail')} className="inp full" /></Field>
      </div>
      <div className="actions"><Btn kind="s" onClick={onClose}>Cancel</Btn><Btn onClick={save}>Save</Btn></div>
    </Modal>
  );
}

function CloseDowntime({ d, onClose }: any) {
  const nowLocal = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16);
  const [to, setTo] = useState(nowLocal);
  const save = () => attempt(() => act('Stoppage closed', (x) => {
    const r = x.downtime.find((y: any) => y.id === d.id);
    if (new Date(to) <= new Date(d.from)) throw new Error('"To" must be later than "From".');
    r.to = new Date(to).toISOString();
    onClose();
    return `Stoppage ${d.mill} ${d.reason} closed (${fmt(downtimeHours(r))} h)`;
  }), 'Stoppage closed.');
  return (
    <Modal title={`Close stoppage — ${d.mill} ${d.reason}`} onClose={onClose}>
      <Field label="Stopped until" req><Inp type="datetime-local" value={to} onChange={(e: any) => setTo(e.target.value)} /></Field>
      <div className="actions"><Btn kind="s" onClick={onClose}>Cancel</Btn><Btn onClick={save}>Close stoppage</Btn></div>
    </Modal>
  );
}
