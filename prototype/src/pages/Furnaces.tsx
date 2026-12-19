import React, { useState } from 'react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts';
import { useDB, act, stockOut, raiseApproval, user } from '../data/store';
import { fmt, hm, GRADES, todayISO, nowISO, shiftOf, evaluateHeat } from '../data/calc';
import { Page, Card, Btn, Badge, Modal, Field, Inp, Sel, attempt, ViewOnly, Tile, num } from '../ui';

const TONE: Record<string, string> = { Released: 'g', Approved: 'g', HOLD: 'r', 'Correction Required': 'r', Idle: 'n', 'Alloy addition': 'a' };
const tone = (s: string) => TONE[s] || 'a';
const kg = (q: number, u: string) => (u === 'gm' ? q / 1000 : q);

export default function Furnaces({ code, canEdit }: any) {
  const db = useDB();
  const c = db.companies[code];
  const [heat, setHeat] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const today = c.heats.filter((h: any) => h.date === todayISO());
  const active = (f: string) => c.heats.find((h: any) => h.furnace === f && !['Released'].includes(h.status));
  const fgBy = (f: string) => today.filter((h: any) => h.furnace === f).reduce((s: number, h: any) => s + (h.fgMT || 0), 0);
  const alloy = (h: any, k: string) => h.cycles.reduce((s: number, cy: any) => s + kg(cy[k] || 0, cy.uom), 0);
  const fgTot = today.reduce((s: number, h: any) => s + (h.fgMT || 0), 0);
  const mnTot = today.reduce((s: number, h: any) => s + alloy(h, 'Mn'), 0), simnTot = today.reduce((s: number, h: any) => s + alloy(h, 'SiMn'), 0);
  return (
    <Page title="Furnace Production" sub="6 × 20 MT and 2 × 12 MT induction furnaces · heat → 50% sample → alloy addition → 100% sample → QC approval (correction cycles until approved)"
      right={canEdit && <Btn onClick={() => setOpen(true)}>+ Open heat</Btn>}>
      {!canEdit && <ViewOnly />}
      <div className="tiles">
        <Tile label="Furnace FG today" value={fmt(fgTot, 1)} unit="MT" sub={`${today.length} heats · ${today.filter((h: any) => h.status === 'Released').length} released to billet`} />
        <Tile label="Waiting for QC" value={c.heats.filter((h: any) => h.status.startsWith('Waiting')).length} tone="a" />
        <Tile label="Correction required" value={c.heats.filter((h: any) => h.status === 'Correction Required' || h.status === 'Add alloys (50% result)').length} tone="r" />
        <Tile label="On HOLD" value={c.heats.filter((h: any) => h.status === 'HOLD').length} tone="r" />
        <Tile label="Alloy per MT FG" value={fgTot ? fmt(mnTot / fgTot, 2) : '—'} unit="kg Mn" sub={`SiMn ${fgTot ? fmt(simnTot / fgTot, 2) : '—'} kg/MT`} />
      </div>
      <Card title="Individual furnace monitoring">
        <div className="fboard">
          {c.furnaces.map((f: any) => { const h = active(f.code); const st = h ? h.status : 'Idle'; return (
            <div key={f.code} className={`furn st-${tone(st)}`} onClick={() => h && setHeat(h.no)} role={h ? 'button' : undefined} aria-label={`Furnace ${f.code}`}>
              <h4>{f.code} <Badge tone={tone(st)}>{st}</Badge></h4>
              <div className="muted" style={{ fontSize: 12, marginBottom: 6 }}>{f.display} · {f.type}</div>
              <div className="kv">Heat<b>{h ? h.no : '—'}</b></div>
              <div className="kv">Cycles<b>{h ? Math.max(...h.cycles.map((x: any) => x.n)) : '—'}</b></div>
              <div className="kv">Mn / SiMn (kg)<b>{h ? `${fmt(alloy(h, 'Mn'), 0)} / ${fmt(alloy(h, 'SiMn'), 0)}` : '—'}</b></div>
              <div className="kv">FG today<b>{fmt(fgBy(f.code), 1)} MT</b></div>
            </div>); })}
        </div>
      </Card>
      <div className="grid g2" style={{ marginTop: 16 }}>
        <Card title="Heats today">
          <table className="t"><thead><tr><th>Heat</th><th>Furnace</th><th>Shift</th><th>Grade</th><th className="n">Cycles</th><th className="n">Mn kg</th><th className="n">SiMn kg</th><th className="n">FG MT</th><th>QC status</th></tr></thead>
            <tbody>{today.map((h: any) => <tr key={h.no} onClick={() => setHeat(h.no)} style={{ cursor: 'pointer' }}><td><a href="#" onClick={(e) => e.preventDefault()}>{h.no}</a></td><td>{h.furnace}</td><td>{h.shift}</td><td>{h.grade}</td><td className="n">{Math.max(...h.cycles.map((x: any) => x.n))}</td><td className="n">{fmt(alloy(h, 'Mn'), 0)}</td><td className="n">{fmt(alloy(h, 'SiMn'), 0)}</td><td className="n">{h.fgMT ? fmt(h.fgMT) : '—'}</td><td><Badge tone={tone(h.status)}>{h.status}</Badge></td></tr>)}</tbody></table>
        </Card>
        <Card title="Furnace FG by furnace (MT, today)">
          <div style={{ height: 240 }}><ResponsiveContainer><BarChart data={c.furnaces.map((f: any) => ({ f: f.display, mt: fgBy(f.code) }))}><CartesianGrid strokeDasharray="3 3" vertical={false} /><XAxis dataKey="f" fontSize={11} /><YAxis fontSize={11} /><Tooltip /><Bar dataKey="mt" fill="#00807f" name="FG MT" /></BarChart></ResponsiveContainer></div>
        </Card>
      </div>
      {open && <OpenHeat c={c} onClose={() => setOpen(false)} />}
      {heat && <Heat c={c} no={heat} canEdit={canEdit} onClose={() => setHeat(null)} />}
    </Page>
  );
}

function OpenHeat({ c, onClose }: any) {
  const free = c.furnaces.filter((f: any) => !c.heats.some((h: any) => h.furnace === f.code && h.status !== 'Released'));
  const [f, setF] = useState<any>({ furnace: free[0]?.code || '', grade: '500DWR', charge: '', melter: '', shiftIC: '', hotLen: '6210 / 16mm' });
  const s = (k: string) => (e: any) => setF({ ...f, [k]: e.target.value });
  const fur = c.furnaces.find((x: any) => x.code === f.furnace);
  const save = () => attempt(() => act('Heat opened', (x) => {
    if (!fur) throw new Error('Select a furnace that is not running another open heat.');
    const ch = num(f.charge);
    if (!(ch > 0)) throw new Error('Ferrous charge (MT) is required.');
    if (ch > fur.capacity * 1.05) throw new Error(`Charge ${ch} MT exceeds the ${fur.type} furnace capacity (+5% tolerance).`);
    if (!f.melter || !f.shiftIC) throw new Error('Melter and shift in-charge are required.');
    const no = 'D-' + String(56 + x.heats.filter((h: any) => h.no.startsWith('D-') && +h.no.slice(2) >= 56).length).padStart(3, '0');
    x.heats.unshift({ no, furnace: f.furnace, date: todayISO(), shift: shiftOf(new Date()), grade: f.grade, charge: ch, melter: f.melter, shiftIC: f.shiftIC, hotLen: f.hotLen, opened: nowISO(), status: 'Charging / Melting', fgMT: null,
      cycles: [{ n: 1, type: 'Initial', point: '50%', test: null, Mn: 0, SiMn: 0, uom: 'kg', start: nowISO(), end: null }] });
    onClose();
    return `Heat ${no} opened on ${f.furnace} (${f.grade}, ${ch} MT ferrous charge)`;
  }), 'Heat opened. Cycle 1 started.');
  return (
    <Modal title="Open heat" onClose={onClose}>
      <div className="form">
        <Field label="Furnace code" req hint="Only furnaces without an open heat"><Sel options={free.map((x: any) => ({ value: x.code, label: `${x.code} (${x.display})` }))} value={f.furnace} onChange={s('furnace')} /></Field>
        <Field label="Furnace type"><Inp readOnly value={fur?.type || ''} /></Field>
        <Field label="Date / shift"><Inp readOnly value={`${todayISO()} · Shift ${shiftOf(new Date())}`} /></Field>
        <Field label="Target grade" req><Sel options={Object.keys(GRADES).map((g) => ({ value: g, label: GRADES[g].label }))} value={f.grade} onChange={s('grade')} /></Field>
        <Field label="Ferrous charge (MT)" req><Inp type="number" step="0.001" value={f.charge} onChange={s('charge')} /></Field>
        <Field label="Hot length / dia"><Inp value={f.hotLen} onChange={s('hotLen')} /></Field>
        <Field label="Melter" req><Inp value={f.melter} onChange={s('melter')} /></Field>
        <Field label="Shift in-charge" req><Inp value={f.shiftIC} onChange={s('shiftIC')} /></Field>
      </div>
      <div className="actions"><Btn kind="s" onClick={onClose}>Cancel</Btn><Btn onClick={save}>Open heat</Btn></div>
    </Modal>
  );
}

function Heat({ c, no, canEdit, onClose }: any) {
  const h = c.heats.find((x: any) => x.no === no);
  const tests = c.tests.filter((t: any) => t.heat === no);
  const [alloy, setAlloy] = useState<any>({ Mn: '', SiMn: '', uom: 'kg' });
  const [fg, setFg] = useState<any>('');
  const [grade, setGrade] = useState(h.grade);
  const last = tests[tests.length - 1];
  const lastCycle = h.cycles[h.cycles.length - 1];
  const ev = last ? evaluateHeat(last, h.grade) : null;
  const upd = (label: string, fn: (x: any, hh: any) => string, ok: string) => attempt(() => act(label, (x) => fn(x, x.heats.find((y: any) => y.no === no))), ok);
  const issueAlloy = (x: any, mn: number, simn: number, uom: string) => {
    if (mn > 0) stockOut(x, '5244', kg(mn, uom), `Heat ${no} Mn`);
    if (simn > 0) stockOut(x, '9936', kg(simn, uom), `Heat ${no} SiMn`);
  };
  const sendSample = (point: string) => upd('Sample sent to QC', (x, hh) => {
    const cy = hh.cycles[hh.cycles.length - 1];
    if (point === '100%') hh.cycles.push({ n: cy.n, type: cy.type, point: '100%', test: null, Mn: 0, SiMn: 0, uom: 'kg', start: nowISO(), end: null });
    hh.status = `Waiting for QC (${point})`;
    return `Heat ${no}: ${point} sample sent to QC`;
  }, `${point} sample registered and sent to the QC queue.`);
  const addAlloyAndContinue = () => upd('Alloys added', (x, hh) => {
    const mn = num(alloy.Mn) || 0, simn = num(alloy.SiMn) || 0;
    if (mn < 0 || simn < 0) throw new Error('Quantities cannot be negative.');
    const cy = hh.cycles[hh.cycles.length - 1];
    issueAlloy(x, mn, simn, alloy.uom);
    cy.Mn = mn; cy.SiMn = simn; cy.uom = alloy.uom; cy.end = nowISO();
    hh.cycles.push({ n: cy.n, type: cy.type, point: '100%', test: null, Mn: 0, SiMn: 0, uom: 'kg', start: nowISO(), end: null });
    hh.status = 'Waiting for QC (100%)';
    return `Heat ${no}: Mn ${mn} ${alloy.uom}, SiMn ${simn} ${alloy.uom} added per QC report ${cy.test}; 100% sample sent`;
  }, 'Alloy additions recorded (issued from stock) and 100% sample sent to QC.');
  const correction = () => upd('Correction cycle opened', (x, hh) => {
    const mn = num(alloy.Mn) || 0, simn = num(alloy.SiMn) || 0;
    if (mn + simn <= 0) throw new Error('Enter the Mn and/or SiMn quantities decided from the QC report.');
    const n = Math.max(...hh.cycles.map((y: any) => y.n)) + 1;
    issueAlloy(x, mn, simn, alloy.uom);
    hh.cycles.push({ n, type: 'Correction', point: 'Correction', test: null, Mn: mn, SiMn: simn, uom: alloy.uom, start: nowISO(), end: null, basedOn: last?.id });
    hh.status = 'Waiting for QC (Correction)';
    return `Heat ${no}: correction cycle ${n} opened (Mn ${mn}, SiMn ${simn} ${alloy.uom}) based on ${last?.id}`;
  }, 'Correction cycle opened; sample sent to QC.');
  const recordFG = () => upd('Furnace FG recorded', (x, hh) => {
    const q = num(fg);
    if (hh.status !== 'Approved') throw new Error('Furnace FG can be recorded only after QC approval.');
    if (!(q > 0) || q > hh.charge) throw new Error(`FG must be > 0 and ≤ the ferrous charge (${hh.charge} MT).`);
    hh.fgMT = q; hh.released = q; hh.status = 'Released'; hh.closed = nowISO();
    return `Heat ${no}: ${q} MT Furnace FG released to Billet Production`;
  }, 'Furnace FG recorded and released to Billet Production.');
  const downgrade = () => upd('Heat downgraded', (x, hh) => {
    const e = evaluateHeat(last, grade);
    if (e.decision !== 'Approved') throw new Error(`Heat chemistry does not meet ${GRADES[grade].label} either (${e.decision}).`);
    hh.grade = grade; hh.status = 'Approved'; hh.downgraded = true;
    return `Heat ${no} downgraded to ${grade} and approved`;
  }, 'Heat downgraded and approved.');
  const deviation = () => upd('Deviation raised', (x, hh) => {
    if (x.approvals.some((a: any) => a.ref === `Heat ${no}` && a.status === 'Pending')) throw new Error('A deviation for this heat is already pending.');
    raiseApproval(x, { type: 'QC deviation', ref: `Heat ${no}`, title: `Release HOLD heat ${no} (${hh.grade}) — ${ev?.hints.join('; ') || 'out of limit'}`, chain: ['Lab & QC Manager', 'Plant Head'], onApprove: { kind: 'heat-release', heat: no } });
    return `Deviation raised for heat ${no}`;
  }, 'Deviation sent to Lab & QC Manager and Plant Head.');
  const alloyInputs = (
    <div className="form" style={{ gridTemplateColumns: 'repeat(3, 1fr)' }}>
      <Field label="Manganese" req><Inp aria-label="Manganese" type="number" value={alloy.Mn} onChange={(e: any) => setAlloy({ ...alloy, Mn: e.target.value })} /></Field>
      <Field label="Silicon Manganese" req><Inp aria-label="Silicon Manganese" type="number" value={alloy.SiMn} onChange={(e: any) => setAlloy({ ...alloy, SiMn: e.target.value })} /></Field>
      <Field label="UOM"><Sel options={['kg', 'gm']} value={alloy.uom} onChange={(e: any) => setAlloy({ ...alloy, uom: e.target.value })} /></Field>
    </div>
  );
  return (
    <Modal title={`Heat ${h.no} · ${h.furnace} · ${GRADES[h.grade].label}`} onClose={onClose} wide>
      <div className="kpi-row"><div>Status<b><Badge tone={tone(h.status)}>{h.status}</Badge></b></div><div>Date / shift<b>{h.date} · {h.shift}</b></div><div>Charge<b>{h.charge} MT</b></div><div>Melter / Shift I/C<b>{h.melter} / {h.shiftIC}</b></div><div>Furnace FG<b>{h.fgMT ? `${h.fgMT} MT` : '—'}</b></div></div>
      <h4 style={{ margin: '8px 0' }}>Cycle-wise chemical consumption</h4>
      <table className="t"><thead><tr><th>Cycle</th><th>Type</th><th>Sample point</th><th>QC report</th><th>Decision</th><th className="n">Mn</th><th className="n">SiMn</th><th>Time</th></tr></thead>
        <tbody>{h.cycles.map((cy: any, i: number) => { const t = c.tests.find((x: any) => x.id === cy.test) || (i === h.cycles.length - 1 ? null : null); return (
          <tr key={i}><td>{cy.n}</td><td>{cy.type}</td><td>{cy.point}</td><td>{cy.test || <span className="muted">awaiting</span>}</td><td>{t ? <Badge tone={tone(t.decision)}>{t.decision}</Badge> : '—'}</td><td className="n">{cy.Mn} {cy.uom}</td><td className="n">{cy.SiMn} {cy.uom}</td><td>{hm(cy.start)}–{cy.end ? hm(cy.end) : '…'}</td></tr>); })}
          <tr className="tot"><td colSpan={5}>Total</td><td className="n">{fmt(h.cycles.reduce((s: number, y: any) => s + kg(y.Mn, y.uom), 0), 1)} kg</td><td className="n">{fmt(h.cycles.reduce((s: number, y: any) => s + kg(y.SiMn, y.uom), 0), 1)} kg</td><td /></tr></tbody></table>
      {last && ev && (
        <div className="hint" style={{ marginTop: 12 }}>
          Latest QC ({last.point}, {last.id}): C {last.C} · Si {last.Si} · Mn {last.Mn} · P {last.P} · S {last.S} · CE {last.CE} · Cu index {last.cuIndex} → <b>{last.decision}</b>
          {ev.hints.length > 0 && <div style={{ marginTop: 4 }}>{ev.hints.join(' · ')}</div>}
        </div>
      )}
      {canEdit && (
        <div style={{ marginTop: 12 }}>
          {h.status === 'Charging / Melting' && <div className="actions" style={{ justifyContent: 'flex-start' }}><Btn onClick={() => sendSample('50%')}>Furnace at 50% → send sample to QC</Btn></div>}
          {h.status === 'Add alloys (50% result)' && <>{alloyInputs}<div className="actions" style={{ justifyContent: 'flex-start' }}><Btn onClick={addAlloyAndContinue}>Record additions & send 100% sample</Btn></div></>}
          {h.status === 'Correction Required' && <>{alloyInputs}<div className="actions" style={{ justifyContent: 'flex-start' }}><Btn kind="d" onClick={correction}>Open correction cycle & send sample</Btn></div></>}
          {h.status === 'Approved' && <div className="form" style={{ alignItems: 'end' }}><Field label="Quantity of Furnace FG (MT)" req><Inp aria-label="Furnace FG" type="number" value={fg} onChange={(e: any) => setFg(e.target.value)} /></Field><div><Btn kind="g" onClick={recordFG}>Record FG & release to Billet</Btn></div></div>}
          {h.status === 'HOLD' && <div className="form" style={{ alignItems: 'end' }}>
            <Field label="Downgrade to grade"><Sel options={Object.keys(GRADES).map((g) => ({ value: g, label: GRADES[g].label }))} value={grade} onChange={(e: any) => setGrade(e.target.value)} /></Field>
            <div style={{ display: 'flex', gap: 8 }}><Btn kind="s" onClick={downgrade}>Downgrade</Btn><Btn kind="d" onClick={deviation}>Request deviation</Btn></div></div>}
          {h.status.startsWith('Waiting') && <div className="muted" style={{ fontSize: 13 }}>Waiting for the laboratory result. The heat cannot be completed until QC approves the chemistry.</div>}
        </div>
      )}
    </Modal>
  );
}
