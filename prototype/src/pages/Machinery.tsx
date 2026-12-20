import React, { useState } from 'react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, Legend } from 'recharts';
import { useDB, act } from '../data/store';
import { runMT, downtimeHours } from '../data/derive';
import { localDay } from '../data/calc';
import { fmt, oee, toHours, todayISO, dmy } from '../data/calc';
import { Page, Card, Btn, Badge, Modal, Field, Inp, Sel, attempt, ViewOnly, Tabs, num } from '../ui';

const STATUSES = ['Running', 'Idle', 'Under Maintenance', 'Out of Service', 'Not in Use'];
const AVAIL = ['Available', 'Partially Available', 'Not Available'];
const pct = (v: number) => fmt(v * 100, 1) + '%';

export default function Machinery({ code, canEdit, role }: any) {
  const db = useDB();
  const c = db.companies[code];
  const [tab, setTab] = useState('Machinery register');
  const [m, setM] = useState<any>(null);
  const canPeriod = canEdit || role === 'CCR Operator';
  const calc = c.machinePeriods.map((p: any) => { const mc = c.machines.find((x: any) => x.code === p.machine); const r = oee({ planned: p.planned, idle: toHours(p.idle, p.idleUnit), downtime: p.downtime, capacity: mc?.capacity || 0, actual: p.actual, good: p.good }); return { ...p, mc, ...r }; });
  const latest = (code2: string) => [...calc].reverse().find((p: any) => p.machine === code2);
  return (
    <Page title="Factory Machinery & OEE" sub="OEE = Availability × Performance × Quality · Efficiency (%) is calculated, never typed"
      right={<>{canPeriod && <Btn kind="s" onClick={() => setM(<PeriodForm c={c} onClose={() => setM(null)} />)}>+ Operational inputs (period)</Btn>}{canEdit && <Btn onClick={() => setM(<MachineForm onClose={() => setM(null)} />)}>+ Register machine</Btn>}</>}>
      {!canEdit && !canPeriod && <ViewOnly />}
      <Tabs tabs={['Machinery register', 'OEE by period', 'OEE chart']} value={tab} onChange={setTab} />
      {tab === 'Machinery register' && (
        <Card title={`Machinery register (${c.machines.length})`}>
          <table className="t"><thead><tr><th>SL</th><th>Category</th><th>Machine name</th><th>ID / code</th><th>Department / area</th><th>Details / specifications</th><th>Status</th><th className="n">Capacity</th><th>Unit</th><th className="n">Actual output</th><th className="n">Efficiency (OEE)</th><th className="n">Idle (h)</th><th>Availability</th>{canEdit && <th />}</tr></thead>
            <tbody>{c.machines.map((x: any, i: number) => { const l = latest(x.code); return (
              <tr key={x.code}><td>{i + 1}</td><td><Badge tone={x.cat === 'Prime Machine' ? 'g' : 'n'}>{x.cat}</Badge></td><td>{x.name}</td><td>{x.code}</td><td>{x.area}</td><td style={{ fontSize: 12 }}>{x.spec}</td>
                <td>{canEdit ? <Sel aria-label={`${x.code} status`} options={STATUSES} value={x.status} onChange={(e: any) => attempt(() => act('Machine status changed', (d) => { const mm = d.machines.find((y: any) => y.code === x.code); const old = mm.status; mm.status = e.target.value; return `${x.code}: ${old} → ${e.target.value}`; }))} style={{ minWidth: 150 }} /> : <Badge>{x.status}</Badge>}</td>
                <td className="n">{x.capacity}</td><td>{x.unit}</td><td className="n">{l ? fmt(l.actual, 0) : '—'}</td><td className="n">{l ? <b>{pct(l.OEE)}</b> : '—'}</td><td className="n">{l ? fmt(toHours(l.idle, l.idleUnit), 1) : '—'}</td><td><Badge>{x.availability}</Badge></td>{canEdit && <td><Btn kind="s" className="btn s sm" onClick={() => setM(<MachineForm machine={x} onClose={() => setM(null)} />)}>Edit</Btn></td>}</tr>); })}</tbody></table>
        </Card>
      )}
      {tab === 'OEE by period' && (
        <Card title="OEE calculation per machine and period">
          <table className="t"><thead><tr><th>Date</th><th>Machine</th><th className="n">Planned h</th><th className="n">Idle</th><th className="n">Downtime h</th><th className="n">Run h</th><th className="n">Capacity /h</th><th className="n">Actual</th><th className="n">Good</th><th className="n">Availability</th><th className="n">Performance</th><th className="n">Quality</th><th className="n">OEE</th></tr></thead>
            <tbody>{[...calc].reverse().map((p: any) => <tr key={p.id}><td>{dmy(p.date)}</td><td>{p.mc?.name}</td><td className="n">{p.planned}</td><td className="n">{p.idle} {p.idleUnit === 'Minutes' ? 'min' : 'h'}</td><td className="n">{p.downtime}</td><td className="n">{fmt(p.run, 2)}</td><td className="n">{p.mc?.capacity} {p.mc?.unit.split('/')[0]}</td><td className="n">{fmt(p.actual, 0)}</td><td className="n">{fmt(p.good, 0)}</td>
              <td className="n">{pct(p.A)}</td><td className={`n ${p.perfOver ? 'warn' : ''}`}>{pct(p.P)}{p.perfOver ? ' ⚠' : ''}</td><td className="n">{pct(p.Q)}</td><td className="n"><b>{pct(p.OEE)}</b></td></tr>)}</tbody></table>
          <p className="muted" style={{ fontSize: 12 }}>Run time = planned − downtime − idle · Availability = run ÷ planned · Performance = actual ÷ (capacity × run) · Quality = good ÷ actual · ⚠ performance above 100% flags the rated capacity for review.</p>
        </Card>
      )}
      {tab === 'OEE chart' && (
        <Card title="Latest OEE components by machine">
          <div style={{ height: 320 }}><ResponsiveContainer><BarChart data={c.machines.map((x: any) => { const l = latest(x.code); return { m: x.code, Availability: l ? +(l.A * 100).toFixed(1) : 0, Performance: l ? +(Math.min(l.P, 1.2) * 100).toFixed(1) : 0, Quality: l ? +(l.Q * 100).toFixed(1) : 0, OEE: l ? +(l.OEE * 100).toFixed(1) : 0 }; }).filter((d: any) => d.OEE)}>
            <CartesianGrid strokeDasharray="3 3" vertical={false} /><XAxis dataKey="m" fontSize={11} /><YAxis unit="%" fontSize={11} /><Tooltip /><Legend />
            <Bar dataKey="Availability" fill="#2e75b6" /><Bar dataKey="Performance" fill="#ed7d31" /><Bar dataKey="Quality" fill="#16a085" /><Bar dataKey="OEE" fill="#1f3864" /></BarChart></ResponsiveContainer></div>
        </Card>
      )}
      {m}
    </Page>
  );
}

function MachineForm({ onClose, machine }: any) {
  const [f, setF] = useState<any>(machine ? { remarks: '', ...machine } : { cat: 'Prime Machine', name: '', code: '', area: '', spec: '', status: 'Running', capacity: '', unit: 'tonnes/hour', availability: 'Available', remarks: '' });
  const s = (k: string) => (e: any) => setF({ ...f, [k]: e.target.value });
  const save = () => attempt(() => act(machine ? 'Machine edited' : 'Machine registered', (x) => {
    if (!f.name || !f.code || !f.area) throw new Error('Machine name, ID / code and department / area are required.');
    if (!machine && x.machines.some((y: any) => y.code === f.code)) throw new Error('Machine ID / code must be unique within the company.');
    if (f.cat === 'Prime Machine' && !(num(f.capacity) > 0)) throw new Error('Production capacity is required for prime machines.');
    if (machine) Object.assign(x.machines.find((y: any) => y.code === machine.code), { ...f, capacity: num(f.capacity) || 0 });
    else x.machines.push({ ...f, capacity: num(f.capacity) || 0 });
    onClose(); return `Machine ${f.code} (${f.name}) ${machine ? 'updated' : 'registered'}`;
  }), 'Machine saved.');
  return (
    <Modal title={machine ? `Edit machine ${machine.code}` : 'Register machine'} onClose={onClose} wide>
      <div className="form">
        <Field label="Machine category" req><Sel options={['Prime Machine', 'Additional Machine']} value={f.cat} onChange={s('cat')} /></Field>
        <Field label="Machine name" req><Inp value={f.name} onChange={s('name')} /></Field>
        <Field label="Machine ID / code" req><Inp value={f.code} onChange={s('code')} readOnly={!!machine} /></Field>
        <Field label="Department / production area" req><Inp value={f.area} onChange={s('area')} /></Field>
        <Field label="Machine details / specifications" hint="Type, make/model, manufacturer, year"><Inp value={f.spec} onChange={s('spec')} /></Field>
        <Field label="Operational status" req><Sel options={STATUSES} value={f.status} onChange={s('status')} /></Field>
        <Field label="Production capacity" req={f.cat === 'Prime Machine'}><Inp type="number" value={f.capacity} onChange={s('capacity')} /></Field>
        <Field label="Capacity unit" req={f.cat === 'Prime Machine'}><Sel options={['tonnes/hour', 'pieces/hour', 'bags/hour', 'kW']} value={f.unit} onChange={s('unit')} /></Field>
        <Field label="Availability" req><Sel options={AVAIL} value={f.availability} onChange={s('availability')} /></Field>
        <Field label="Remarks"><Inp value={f.remarks} onChange={s('remarks')} /></Field>
      </div>
      <div className="actions"><Btn kind="s" onClick={onClose}>Cancel</Btn><Btn onClick={save}>{machine ? 'Save changes' : 'Register'}</Btn></div>
    </Modal>
  );
}

function PeriodForm({ c, onClose }: any) {
  const [f, setF] = useState<any>({ machine: c.machines[0].code, date: todayISO(), planned: 24, idle: 0, idleUnit: 'Hours', downtime: 0, actual: '', good: '' });
  const s = (k: string) => (e: any) => setF({ ...f, [k]: e.target.value });
  const mc = c.machines.find((x: any) => x.code === f.machine);
  const autoFill = () => {
    const runs = (c.runs || []).filter((r: any) => r.mill === f.machine && localDay(r.start) === f.date && r.close);
    const dts = (c.downtime || []).filter((d: any) => d.mill === f.machine && localDay(d.from) === f.date);
    const heats = (c.heats || []).filter((h: any) => h.furnace === f.machine && h.date === f.date && h.fgMT);
    if (runs.length || dts.length) { const a = runs.reduce((s: number, r: any) => s + runMT(r), 0); setF({ ...f, planned: 24, idle: 0, idleUnit: 'Hours', downtime: Math.round(dts.reduce((s: number, d: any) => s + downtimeHours(d), 0) * 100) / 100, actual: Math.round(a * 10) / 10, good: Math.round(a * 10) / 10 }); return; }
    if (heats.length) { const a = heats.reduce((s: number, h: any) => s + h.fgMT, 0); setF({ ...f, planned: 24, idle: 0, downtime: 0, actual: a, good: a }); return; }
    alert0();
  };
  const alert0 = () => setF({ ...f, note: 'No production records for this machine and date.' });
  const r = oee({ planned: num(f.planned) || 0, idle: toHours(num(f.idle) || 0, f.idleUnit), downtime: num(f.downtime) || 0, capacity: mc?.capacity || 0, actual: num(f.actual) || 0, good: f.good === '' ? num(f.actual) || 0 : num(f.good) });
  const save = () => attempt(() => act('OEE inputs recorded', (x) => {
    const P = num(f.planned), idle = toHours(num(f.idle) || 0, f.idleUnit), dt = num(f.downtime) || 0, a = num(f.actual), g = f.good === '' ? a : num(f.good);
    if (!(P > 0) || P > 24) throw new Error('Planned production time must be between 0 and 24 hours per day.');
    if (idle + dt > P) throw new Error('Idle + downtime cannot exceed planned production time.');
    if (!(a >= 0) || g > a) throw new Error('Good output cannot exceed actual output.');
    x.machinePeriods.push({ id: 'MP' + Date.now(), machine: f.machine, date: f.date, planned: P, idle: num(f.idle) || 0, idleUnit: f.idleUnit, downtime: dt, actual: a, good: g });
    onClose(); return `${f.machine} ${f.date}: OEE ${pct(r.OEE)} (A ${pct(r.A)} · P ${pct(r.P)} · Q ${pct(r.Q)})`;
  }), 'Inputs saved and OEE calculated.');
  return (
    <Modal title="Operational inputs per period" onClose={onClose} wide>
      <div className="form">
        <Field label="Machine" req><Sel options={c.machines.map((x: any) => ({ value: x.code, label: `${x.code} · ${x.name}` }))} value={f.machine} onChange={s('machine')} /></Field>
        <Field label="Date" req hint={f.note || 'Auto-fill reads CCR runs / downtime (mills) or heats (furnaces)'}><div style={{ display: 'flex', gap: 6 }}><Inp type="date" value={f.date} onChange={s('date')} /><Btn kind="s" type="button" onClick={autoFill}>Auto-fill</Btn></div></Field>
        <Field label="Planned production time (h)" req><Inp type="number" value={f.planned} onChange={s('planned')} /></Field>
        <Field label="Downtime (h)"><Inp type="number" value={f.downtime} onChange={s('downtime')} /></Field>
        <Field label="Idle time"><Inp type="number" value={f.idle} onChange={s('idle')} /></Field>
        <Field label="Idle time unit"><Sel options={['Hours', 'Minutes']} value={f.idleUnit} onChange={s('idleUnit')} /></Field>
        <Field label={`Actual output (${mc?.unit.split('/')[0]})`} req><Inp type="number" value={f.actual} onChange={s('actual')} /></Field>
        <Field label="Good output" hint="Blank = actual (no rejects)"><Inp type="number" value={f.good} onChange={s('good')} /></Field>
      </div>
      <div className="kpi-row" style={{ marginTop: 12 }}><div>Run time<b>{fmt(r.run, 2)} h</b></div><div>Availability<b>{pct(r.A)}</b></div><div>Performance<b>{pct(r.P)}</b></div><div>Quality<b>{pct(r.Q)}</b></div><div>OEE<b>{pct(r.OEE)}</b></div></div>
      <div className="actions"><Btn kind="s" onClick={onClose}>Cancel</Btn><Btn onClick={save}>Save</Btn></div>
    </Modal>
  );
}
