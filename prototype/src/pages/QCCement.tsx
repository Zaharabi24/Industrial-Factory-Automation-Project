import React, { useState } from 'react';
import { LineChart, Line, XAxis, YAxis, Tooltip, ReferenceLine, ResponsiveContainer, CartesianGrid, Legend } from 'recharts';
import { useDB, act, user } from '../data/store';
import { fmt, FEEDERS, todayISO, nowISO, dmy } from '../data/calc';
import { Page, Card, Btn, Badge, Modal, Field, Inp, Sel, attempt, ViewOnly, Tabs, num } from '../ui';

const SLOTS = ['07:00', '08:00', '09:00', '10:00', '11:00', '12:00', '13:00', '14:00', '15:00', '16:00', '17:00', '18:00', '19:00', '20:00', '21:00', '22:00', '23:00', '00:00', '01:00', '02:00', '03:00', '04:00', '05:00', '06:00'];
const BLOCKS = [SLOTS.slice(0, 8), SLOTS.slice(8, 16), SLOTS.slice(16)];
const avg = (a: number[]) => { const v = a.filter((x) => x != null && !isNaN(x)); return v.length ? v.reduce((s, x) => s + x, 0) / v.length : null; };

export default function QCCement({ code, canEdit }: any) {
  const db = useDB();
  const c = db.companies[code];
  const [tab, setTab] = useState('Mill physical test (hourly)');
  const [mill, setMill] = useState('Mill-3');
  const [form, setForm] = useState<string | null>(null);
  const spec = c.cementSpec;
  const cls = (k: string, v: any) => (v == null || v === '' ? '' : spec[k] && (v < spec[k][0] || v > spec[k][1]) ? 'bad' : '');
  const tests = c.millTests.filter((t: any) => t.mill === mill && t.date === todayISO());
  const byTime = Object.fromEntries(tests.map((t: any) => [t.time, t]));
  return (
    <Page title="QC & Laboratory — Cement" sub="Hourly mill tests, packing samples and shift / 24-hour chemistry, auto-checked against the active product specification"
      right={canEdit && <><Btn kind="s" onClick={() => setForm('chem')}>+ Chemical analysis</Btn><Btn kind="s" onClick={() => setForm('pack')}>+ Packing sample</Btn><Btn onClick={() => setForm('mill')}>+ Mill test</Btn></>}>
      {!canEdit && <ViewOnly />}
      <Tabs tabs={['Mill physical test (hourly)', 'Packing sample', 'Chemical analysis', 'SQC charts', 'Specification']} value={tab} onChange={setTab} />
      {tab === 'Mill physical test (hourly)' && (
        <Card title={`Physical Test Report — Cement Grinding ${mill} · Date of testing ${dmy(todayISO())}`} right={<Sel aria-label="Mill" style={{ width: 130 }} options={c.mills.map((m: any) => m.code)} value={mill} onChange={(e: any) => setMill(e.target.value)} />}>
          <table className="t"><thead><tr><th>Time</th><th>Tested by</th><th className="n">Fineness cm²/g</th><th className="n">Residue 45µm %</th><th className="n">Feed t/h</th>{FEEDERS.map((f) => <th key={f} className="n">{f} %</th>)}<th className="n">Separator rpm</th><th className="n">Initial set min</th><th className="n">H₂O %</th><th>Silo</th></tr></thead>
            <tbody>{BLOCKS.map((b, bi) => (
              <React.Fragment key={bi}>
                {b.map((s) => { const t = byTime[s]; return (
                  <tr key={s}><td>{s}</td><td>{t?.by || ''}</td><td className={`n ${cls('fineness', t?.fineness)}`}>{t?.fineness ?? ''}</td><td className={`n ${cls('residue', t?.residue)}`}>{t?.residue ?? ''}</td><td className="n">{t?.feed ?? ''}</td>
                    {FEEDERS.map((f) => <td key={f} className="n">{t ? t.mix[f] : ''}</td>)}<td className="n">{t?.sep ?? ''}</td><td className="n">{t?.initialSet ?? ''}</td><td className="n">{t?.h2o ?? ''}</td><td>{t?.silo || ''}</td></tr>); })}
                <tr className="tot"><td>Avg {['A', 'B', 'C'][bi]}</td><td className="muted" style={{ fontWeight: 400 }}>{b.filter((s) => !byTime[s]).length} blank</td>
                  {['fineness', 'residue', 'feed'].map((k) => <td key={k} className="n">{fmt(avg(b.map((s) => byTime[s]?.[k])) as any, k === 'fineness' ? 0 : 2)}</td>)}
                  {FEEDERS.map((f) => <td key={f} className="n">{fmt(avg(b.map((s) => byTime[s]?.mix[f])) as any, 1)}</td>)}<td /><td className="n">{fmt(avg(b.map((s) => byTime[s]?.initialSet)) as any, 0)}</td><td className="n">{fmt(avg(b.map((s) => byTime[s]?.h2o)) as any, 2)}</td><td /></tr>
              </React.Fragment>))}
              <tr className="tot"><td colSpan={2}>Total average</td>{['fineness', 'residue', 'feed'].map((k) => <td key={k} className="n">{fmt(avg(tests.map((t: any) => t[k])) as any, k === 'fineness' ? 0 : 2)}</td>)}<td colSpan={9} /></tr>
            </tbody></table>
          <p className="muted" style={{ fontSize: 12 }}>Red cells are outside the product specification. Averages exclude blank slots; the number of blanks is shown.</p>
        </Card>
      )}
      {tab === 'Packing sample' && (
        <Card title={`Physical Test Report of Packing Sample · ${dmy(todayISO())}`}>
          <table className="t"><thead><tr><th>Time</th><th>Tested by</th><th className="n">Fineness</th><th className="n">Residue 45µm %</th><th className="n">Initial set min</th><th className="n">H₂O %</th><th>Silo</th><th>Sampling truck / cargo</th><th>Remarks</th></tr></thead>
            <tbody>{c.packTests.filter((t: any) => t.date === todayISO()).map((t: any) => <tr key={t.id}><td>{t.time}</td><td>{t.by}</td><td className={`n ${cls('fineness', t.fineness)}`}>{t.fineness}</td><td className={`n ${cls('residue', t.residue)}`}>{t.residue}</td><td className="n">{t.initialSet ?? ''}</td><td className="n">{t.h2o ?? ''}</td><td>{t.silo}</td><td>{t.truck}</td><td>{t.remarks || ''}</td></tr>)}
              <tr className="tot"><td colSpan={2}>Total average</td><td className="n">{fmt(avg(c.packTests.map((t: any) => t.fineness)) as any, 0)}</td><td className="n">{fmt(avg(c.packTests.map((t: any) => t.residue)) as any, 2)}</td><td colSpan={5} /></tr></tbody></table>
        </Card>
      )}
      {tab === 'Chemical analysis' && (
        <Card title="Shift average CaO and 24-hour average (%) — Mill and Packing">
          <table className="t"><thead><tr><th>Date of sample</th><th>Point</th><th className="n">CaO A</th><th className="n">CaO B</th><th className="n">CaO C</th><th className="n">24 h CaO</th><th className="n">SO₃</th><th className="n">IR</th><th className="n">LOI</th><th className="n">Cl⁻</th><th>Remarks (mix)</th></tr></thead>
            <tbody>{[...c.chem].reverse().map((r: any) => <tr key={r.id}><td>{dmy(r.date)}</td><td>{r.point}</td><td className="n">{r.A}</td><td className="n">{r.B}</td><td className="n">{r.C}</td><td className="n"><b>{fmt(avg([r.A, r.B, r.C]) as any, 2)}</b></td><td className={`n ${cls('SO3', r.SO3)}`}>{r.SO3}</td><td className="n">{r.IR}</td><td className={`n ${cls('LOI', r.LOI)}`}>{r.LOI}</td><td className="n">{r.Cl}</td><td>{r.remarks}</td></tr>)}</tbody></table>
        </Card>
      )}
      {tab === 'SQC charts' && <SQC c={c} />}
      {tab === 'Specification' && (
        <Card title="Active product specification (PCC / OPC)">
          <table className="t"><thead><tr><th>Parameter</th><th className="n">Min</th><th className="n">Max</th></tr></thead>
            <tbody>{Object.entries(spec).map(([k, v]: any) => <tr key={k}><td>{k}</td><td className="n">{v[0]}</td><td className="n">{v[1]}</td></tr>)}</tbody></table>
          <p className="muted" style={{ fontSize: 12 }}>Limits are maintained by the Lab & QC Manager per product with effective dates.</p>
        </Card>
      )}
      {form === 'mill' && <MillForm c={c} mill={mill} onClose={() => setForm(null)} />}
      {form === 'pack' && <PackForm c={c} onClose={() => setForm(null)} />}
      {form === 'chem' && <ChemForm onClose={() => setForm(null)} />}
    </Page>
  );
}

function alertIfFail(x: any, fails: string[], where: string) {
  if (!fails.length) return '';
  x.alerts = x.alerts || [];
  x.alerts.unshift({ at: nowISO(), text: `${where}: ${fails.join(', ')} out of spec`, to: ['CCR Operator', 'Plant Head'] });
  return ` — FAIL (${fails.join(', ')}), alert sent to CCR and Plant Head`;
}

function MillForm({ c, mill, onClose }: any) {
  const [f, setF] = useState<any>({ mill, time: '14:00', fineness: '', residue: '', feed: '', sep: '', initialSet: '', h2o: '', silo: 'Silo-6', mix: { Clinker: '', Gypsum: '', Slag: '', 'Fly ash': '', Limestone: '' } });
  const s = (k: string) => (e: any) => setF({ ...f, [k]: e.target.value });
  const sum = FEEDERS.reduce((a, k) => a + (num(f.mix[k]) || 0), 0);
  const save = () => attempt(() => act('Mill test recorded', (x) => {
    if (!(num(f.fineness) > 0) || !(num(f.residue) >= 0) || !(num(f.feed) > 0)) throw new Error('Fineness, residue and total feed are mandatory.');
    if (Math.abs(sum - 100) > 0.05) throw new Error(`Feeder proportions must total 100% (now ${fmt(sum)}%).`);
    if (x.millTests.some((t: any) => t.mill === f.mill && t.date === todayISO() && t.time === f.time)) throw new Error(`A result for ${f.mill} at ${f.time} already exists.`);
    const sp = x.cementSpec, fails: string[] = [];
    if (num(f.fineness) < sp.fineness[0] || num(f.fineness) > sp.fineness[1]) fails.push('Fineness');
    if (num(f.residue) > sp.residue[1]) fails.push('Residue 45µm');
    x.millTests.push({ id: 'QC-' + Date.now(), date: todayISO(), mill: f.mill, time: f.time, fineness: num(f.fineness), residue: num(f.residue), feed: num(f.feed), sep: num(f.sep) || null, initialSet: num(f.initialSet) || null, h2o: num(f.h2o) || null, silo: f.silo, by: user().name, mix: Object.fromEntries(FEEDERS.map((k) => [k, num(f.mix[k]) || 0])) });
    onClose();
    return `${f.mill} ${f.time} test saved${alertIfFail(x, fails, `${f.mill} ${f.time}`)}`;
  }), 'Result saved.');
  return (
    <Modal title="Hourly mill physical test" onClose={onClose} wide>
      <div className="form">
        <Field label="Mill" req><Sel options={c.mills.map((m: any) => m.code)} value={f.mill} onChange={s('mill')} /></Field>
        <Field label="Time slot" req><Sel options={SLOTS} value={f.time} onChange={s('time')} /></Field>
        <Field label="Fineness (cm²/g)" req><Inp type="number" value={f.fineness} onChange={s('fineness')} /></Field>
        <Field label="Residue on 45 µm (%)" req><Inp type="number" step="0.01" value={f.residue} onChange={s('residue')} /></Field>
        <Field label="Total feed (t/h)" req><Inp type="number" value={f.feed} onChange={s('feed')} /></Field>
        <Field label="Separator (rpm)"><Inp type="number" value={f.sep} onChange={s('sep')} /></Field>
        {FEEDERS.map((k) => <Field key={k} label={`${k} (%)`} req><Inp type="number" step="0.1" value={f.mix[k]} onChange={(e: any) => setF({ ...f, mix: { ...f.mix, [k]: e.target.value } })} /></Field>)}
        <Field label="Total proportion"><Inp readOnly value={`${fmt(sum)} %`} /></Field>
        <Field label="Initial setting time (min)"><Inp type="number" value={f.initialSet} onChange={s('initialSet')} /></Field>
        <Field label="H₂O (%)"><Inp type="number" step="0.01" value={f.h2o} onChange={s('h2o')} /></Field>
        <Field label="Silo No." req><Sel options={c.silos.map((x: any) => x.code)} value={f.silo} onChange={s('silo')} /></Field>
      </div>
      <div className="actions"><Btn kind="s" onClick={onClose}>Cancel</Btn><Btn onClick={save}>Save result</Btn></div>
    </Modal>
  );
}

function PackForm({ c, onClose }: any) {
  const trucks = c.trips.filter((t: any) => !t.gateOut).map((t: any) => t.vehicle);
  const [f, setF] = useState<any>({ time: '14:00', fineness: '', residue: '', initialSet: '', h2o: '', silo: 'Silo-6', truck: trucks[0] || '', remarks: '' });
  const s = (k: string) => (e: any) => setF({ ...f, [k]: e.target.value });
  const save = () => attempt(() => act('Packing sample recorded', (x) => {
    if (!(num(f.fineness) > 0) || !(num(f.residue) >= 0)) throw new Error('Fineness and residue are mandatory.');
    if (!f.truck) throw new Error('Select the sampling truck / cargo.');
    const fails: string[] = []; if (num(f.residue) > x.cementSpec.residue[1]) fails.push('Residue 45µm'); if (num(f.fineness) < x.cementSpec.fineness[0]) fails.push('Fineness');
    x.packTests.push({ id: 'QC-PK-' + Date.now(), date: todayISO(), time: f.time, fineness: num(f.fineness), residue: num(f.residue), initialSet: num(f.initialSet) || null, h2o: num(f.h2o) || null, silo: f.silo, truck: f.truck, remarks: f.remarks, by: user().name });
    onClose();
    return `Packing sample ${f.time} (${f.truck}) saved${alertIfFail(x, fails, 'Packing sample')}`;
  }), 'Packing sample saved.');
  return (
    <Modal title="Packing sample test" onClose={onClose}>
      <div className="form">
        <Field label="Time slot" req><Sel options={SLOTS} value={f.time} onChange={s('time')} /></Field>
        <Field label="Silo No." req><Sel options={c.silos.map((x: any) => x.code)} value={f.silo} onChange={s('silo')} /></Field>
        <Field label="Fineness (cm²/g)" req><Inp type="number" value={f.fineness} onChange={s('fineness')} /></Field>
        <Field label="Residue on 45 µm (%)" req><Inp type="number" step="0.01" value={f.residue} onChange={s('residue')} /></Field>
        <Field label="Initial setting time (min)"><Inp type="number" value={f.initialSet} onChange={s('initialSet')} /></Field>
        <Field label="H₂O (%)"><Inp type="number" step="0.01" value={f.h2o} onChange={s('h2o')} /></Field>
        <Field label="Sampling truck / cargo" req hint="Vehicles currently in the plant"><Sel placeholder="— select —" options={trucks} value={f.truck} onChange={s('truck')} /></Field>
        <Field label="Remarks"><Inp value={f.remarks} onChange={s('remarks')} /></Field>
      </div>
      <div className="actions"><Btn kind="s" onClick={onClose}>Cancel</Btn><Btn onClick={save}>Save</Btn></div>
    </Modal>
  );
}

function ChemForm({ onClose }: any) {
  const [f, setF] = useState<any>({ date: todayISO(), point: 'Mill', A: '', B: '', C: '', SO3: '', IR: '', LOI: '', Cl: '', remarks: '' });
  const s = (k: string) => (e: any) => setF({ ...f, [k]: e.target.value });
  const save = () => attempt(() => act('Chemical analysis recorded', (x) => {
    ['A', 'B', 'C', 'SO3', 'IR', 'LOI', 'Cl'].forEach((k) => { const v = num(f[k]); if (f[k] !== '' && (v < 0 || v > 100)) throw new Error(`${k} must be between 0 and 100 %.`); });
    if (f.A === '' && f.B === '' && f.C === '') throw new Error('Enter at least one shift CaO average.');
    x.chem.push({ id: 'CH-' + Date.now(), date: f.date, point: f.point, ...Object.fromEntries(['A', 'B', 'C', 'SO3', 'IR', 'LOI', 'Cl'].map((k) => [k, f[k] === '' ? null : num(f[k])])), remarks: f.remarks });
    onClose();
    return `Chemical analysis ${f.point} ${f.date} saved`;
  }), 'Chemical analysis saved.');
  return (
    <Modal title="Chemical analysis — shift & 24-hour" onClose={onClose}>
      <div className="form">
        <Field label="Date of sample" req><Inp type="date" value={f.date} onChange={s('date')} /></Field>
        <Field label="Sample point" req><Sel options={['Mill', 'Packing']} value={f.point} onChange={s('point')} /></Field>
        <Field label="CaO % — A shift"><Inp type="number" step="0.01" value={f.A} onChange={s('A')} /></Field>
        <Field label="CaO % — B shift"><Inp type="number" step="0.01" value={f.B} onChange={s('B')} /></Field>
        <Field label="CaO % — C shift"><Inp type="number" step="0.01" value={f.C} onChange={s('C')} /></Field>
        <Field label="SO₃ % (24 h)"><Inp type="number" step="0.01" value={f.SO3} onChange={s('SO3')} /></Field>
        <Field label="IR % (24 h)"><Inp type="number" step="0.01" value={f.IR} onChange={s('IR')} /></Field>
        <Field label="LOI % (24 h)"><Inp type="number" step="0.01" value={f.LOI} onChange={s('LOI')} /></Field>
        <Field label="Cl⁻ % (24 h)"><Inp type="number" step="0.001" value={f.Cl} onChange={s('Cl')} /></Field>
        <Field label="Remarks (mix in use)" hint="e.g. C-59, G-5, F-15, L-13, S-8"><Inp value={f.remarks} onChange={s('remarks')} /></Field>
      </div>
      <div className="actions"><Btn kind="s" onClick={onClose}>Cancel</Btn><Btn onClick={save}>Save</Btn></div>
    </Modal>
  );
}

function SQC({ c }: any) {
  const data = c.millTests.filter((t: any) => t.mill === 'Mill-3').map((t: any) => ({ t: t.time, fineness: t.fineness, residue: t.residue }));
  const stat = (k: string) => { const v = data.map((d: any) => d[k]); const m = v.reduce((a: number, b: number) => a + b, 0) / v.length; const mr = v.slice(1).map((x: number, i: number) => Math.abs(x - v[i])); const s = (mr.reduce((a: number, b: number) => a + b, 0) / Math.max(1, mr.length)) / 1.128; return { m, ucl: m + 3 * s, lcl: m - 3 * s, s }; };
  const F = stat('fineness'), R = stat('residue');
  const cpk = (st: any, lo: number, hi: number) => Math.min(hi - st.m, st.m - lo) / (3 * st.s);
  const ch = c.chem.map((r: any) => ({ d: dmy(r.date).slice(0, 5), CaO: avg([r.A, r.B, r.C]), SO3: r.SO3 }));
  return (
    <div className="grid g2">
      <Card title={`Mill-3 fineness — I-MR chart · Cpk ${fmt(cpk(F, c.cementSpec.fineness[0], c.cementSpec.fineness[1]), 2)}`}>
        <div style={{ height: 240 }}><ResponsiveContainer><LineChart data={data}><CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="t" fontSize={11} /><YAxis domain={['auto', 'auto']} fontSize={11} /><Tooltip />
          <ReferenceLine y={F.ucl} stroke="#c62828" strokeDasharray="4 4" label={{ value: 'UCL', fontSize: 10 }} /><ReferenceLine y={F.m} stroke="#2e7d32" label={{ value: 'CL', fontSize: 10 }} /><ReferenceLine y={F.lcl} stroke="#c62828" strokeDasharray="4 4" label={{ value: 'LCL', fontSize: 10 }} />
          <Line dataKey="fineness" stroke="#2e75b6" strokeWidth={2} /></LineChart></ResponsiveContainer></div>
      </Card>
      <Card title={`Mill-3 residue 45 µm — I-MR chart · Cpk ${fmt(cpk(R, 0, c.cementSpec.residue[1]), 2)}`}>
        <div style={{ height: 240 }}><ResponsiveContainer><LineChart data={data}><CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="t" fontSize={11} /><YAxis domain={['auto', 'auto']} fontSize={11} /><Tooltip />
          <ReferenceLine y={R.ucl} stroke="#c62828" strokeDasharray="4 4" /><ReferenceLine y={R.m} stroke="#2e7d32" /><ReferenceLine y={R.lcl} stroke="#c62828" strokeDasharray="4 4" /><ReferenceLine y={c.cementSpec.residue[1]} stroke="#b26a00" label={{ value: 'USL', fontSize: 10 }} />
          <Line dataKey="residue" stroke="#ed7d31" strokeWidth={2} /></LineChart></ResponsiveContainer></div>
      </Card>
      <Card title="24-hour CaO and SO₃ trend" className="">
        <div style={{ height: 240 }}><ResponsiveContainer><LineChart data={ch}><CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="d" fontSize={11} /><YAxis yAxisId="a" domain={['auto', 'auto']} fontSize={11} /><YAxis yAxisId="b" orientation="right" domain={[0, 4]} fontSize={11} /><Tooltip /><Legend />
          <Line yAxisId="a" dataKey="CaO" stroke="#1f3864" /><Line yAxisId="b" dataKey="SO3" stroke="#c55a11" /></LineChart></ResponsiveContainer></div>
      </Card>
    </div>
  );
}
