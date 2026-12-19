import React, { useState } from 'react';
import { useDB, act, stockIn, itemOf } from '../data/store';
import { fmt, todayISO, nowISO, shiftOf, hm, GRADES } from '../data/calc';
import { Page, Card, Btn, Badge, Modal, Field, Inp, Sel, attempt, ViewOnly, Tabs, num } from '../ui';

const BILLET_SECTIONS: Record<string, number> = { '100 x 100 mm': 0.01, '125 x 125 mm': 0.015625, '150 x 150 mm': 0.0225 };
const KG_PER_M = (d: number) => (d * d) / 162; // rebar nominal mass
const sum = (a: any[], k: string) => a.reduce((s, x) => s + (+x[k] || 0), 0);

export default function Stages({ code, canEdit }: any) {
  const db = useDB();
  const c = db.companies[code];
  const [tab, setTab] = useState('Billet Production');
  const [form, setForm] = useState<string | null>(null);
  const st = c.stage;
  // available to receive at each stage = released by previous stage − already received
  const heatsReleased = c.heats.filter((h: any) => h.status === 'Released');
  const availBillet = heatsReleased.map((h: any) => ({ key: h.no, heat: h.no, grade: h.grade, mt: (h.released || 0) - sum(st.billet.filter((b: any) => b.heat === h.no), 'receivedMT') })).filter((x: any) => x.mt > 0.0005);
  const availRolling = st.billet.map((b: any) => ({ key: b.id, heat: b.heat, grade: b.grade, mt: b.releasedMT - sum(st.rolling.filter((r: any) => r.src === b.id || (!r.src && r.heat === b.heat)), 'recvMT'), pcs: b.releasedPcs - sum(st.rolling.filter((r: any) => r.src === b.id || (!r.src && r.heat === b.heat)), 'recvPcs') })).filter((x: any) => x.mt > 0.0005);
  const availCooling = st.rolling.map((r: any) => ({ key: r.id, heat: r.heat, grade: r.grade, dia: r.dia, mt: r.outMT - sum(st.cooling.filter((x: any) => x.src === r.id || (!x.src && x.heat === r.heat)), 'recvMT') })).filter((x: any) => x.mt > 0.0005);
  const availCutting = st.cooling.map((p: any) => ({ key: p.id, heat: p.heat, grade: p.grade, dia: p.dia, mt: (p.toCutting || 0) - sum(st.cutting.filter((x: any) => x.src === p.id || (!x.src && x.heat === p.heat)), 'recvMT') })).filter((x: any) => x.mt > 0.0005);
  const yieldPct = (o: number, i: number) => (i ? fmt((o / i) * 100, 1) + '%' : '—');
  const TABS = ['Scrap separation', 'Billet Production', 'Roughing Mill', 'Cooling Pad', 'Cutting Pad', 'Finished Goods'];
  return (
    <Page title="Production Stages & Finished Goods" sub="Every hand-over is two-sided: the sending stage releases, the receiving supervisor confirms what was received (received ≤ released)">
      {!canEdit && <ViewOnly />}
      <div className="flow">{[['Scrap separation', 'Scrap separation'], ['Furnace', ''], ['Billet', 'Billet Production'], ['Roughing Mill', 'Roughing Mill'], ['Cooling Pad', 'Cooling Pad'], ['Cutting Pad', 'Cutting Pad'], ['FG: Bend / Straight', 'Finished Goods']].map(([label, t], i) => <React.Fragment key={label}>{i > 0 && <i>→</i>}<span className={t === tab ? 'on' : ''}>{label}</span></React.Fragment>)}</div>
      <Tabs tabs={TABS} value={tab} onChange={setTab} />
      {tab === 'Scrap separation' && (
        <Card title="Scrap separation — ferrous to furnace, non-ferrous to classified inventory" right={canEdit && <Btn onClick={() => setForm('scrap')}>+ Separation record</Btn>}>
          <table className="t"><thead><tr><th>Date</th><th>Shift</th><th>Source lot</th><th className="n">Ferrous MT → furnace</th><th>Non-Ferrous items (Stock In)</th></tr></thead>
            <tbody>{c.scrapSeparation.map((s: any) => <tr key={s.id}><td>{s.date}</td><td>{s.shift}</td><td>{s.source}</td><td className="n">{fmt(s.ferrousMT)}</td><td>{s.nf.map((n: any) => <span key={n.item} className="chip">{itemOf(c, n.item).name}: {n.qty} {itemOf(c, n.item).uom}</span>)}</td></tr>)}</tbody></table>
        </Card>
      )}
      {tab === 'Billet Production' && (
        <StageCard title="Billet Production — billets recorded in PCS and MT" avail={availBillet} availLabel="QC-approved heats released by Furnace" canEdit={canEdit} onNew={() => setForm('billet')}
          head={['Heat', 'Grade', 'Received MT', 'Section', 'Length mm', 'Billets PCS', 'Billets MT', 'Casting loss MT', 'Yield']}
          rows={st.billet.map((b: any) => [b.heat, b.grade, fmt(b.receivedMT), b.size, b.length, b.pcs, fmt(b.mt), fmt(b.loss), yieldPct(b.mt, b.receivedMT)])} />
      )}
      {tab === 'Roughing Mill' && (
        <StageCard title="Roughing Mill — billets received, rolled output and mill losses" avail={availRolling} availLabel="Billets released by Billet Production" canEdit={canEdit} onNew={() => setForm('rolling')}
          head={['Heat', 'Grade', 'Billets recv PCS', 'Recv MT', 'Target dia mm', 'Rolled PCS', 'Output MT', 'Miss-roll MT', 'Crop MT', 'Yield']}
          rows={st.rolling.map((r: any) => [r.heat, r.grade, r.recvPcs, fmt(r.recvMT), r.dia, r.rolledPcs, fmt(r.outMT), fmt(r.missRoll), fmt(r.crop), yieldPct(r.outMT, r.recvMT)])} />
      )}
      {tab === 'Cooling Pad' && (
        <StageCard title="Cooling Pad — receipt, storage position and transfer to cutting" avail={availCooling} availLabel="Bars released by Roughing Mill" canEdit={canEdit} onNew={() => setForm('cooling')}
          head={['Heat', 'Grade', 'Dia', 'Received MT', 'Position', 'On pad since', 'To Cutting MT', 'Loss MT', 'Stored now MT']}
          rows={st.cooling.map((p: any) => [p.heat, p.grade, p.dia, fmt(p.recvMT), p.position, hm(p.placedAt), fmt(p.toCutting), fmt(p.loss), fmt(p.recvMT - p.toCutting - p.loss)])} />
      )}
      {tab === 'Cutting Pad' && (
        <StageCard title="Cutting Pad — cut to length; output split into Bend and Straight items" avail={availCutting} availLabel="Bars transferred from Cooling Pad" canEdit={canEdit} onNew={() => setForm('cutting')}
          head={['Heat', 'Grade', 'Dia', 'Received MT', 'Cut length', 'Bend MT / PCS', 'Straight MT / PCS', 'Scrap MT', 'Yield']}
          rows={st.cutting.map((x: any) => [x.heat, x.grade, x.dia, fmt(x.recvMT), x.length, `${fmt(x.bendMT)} / ${x.bendPcs}`, `${fmt(x.straightMT)} / ${x.straightPcs}`, fmt(x.scrap), yieldPct(x.bendMT + x.straightMT, x.recvMT)])} />
      )}
      {tab === 'Finished Goods' && <FG c={c} />}
      {form === 'scrap' && <ScrapForm c={c} onClose={() => setForm(null)} />}
      {form === 'billet' && <BilletForm avail={availBillet} onClose={() => setForm(null)} />}
      {form === 'rolling' && <RollingForm avail={availRolling} onClose={() => setForm(null)} />}
      {form === 'cooling' && <CoolingForm avail={availCooling} onClose={() => setForm(null)} />}
      {form === 'cutting' && <CuttingForm avail={availCutting} onClose={() => setForm(null)} />}
    </Page>
  );
}

function StageCard({ title, avail, availLabel, canEdit, onNew, head, rows }: any) {
  return (
    <div className="grid">
      <Card title={`Waiting to be received — ${availLabel}`} right={canEdit && <Btn onClick={onNew} disabled={!avail.length}>+ Receive & record production</Btn>}>
        {avail.length === 0 ? <div className="empty">Nothing released to this stage yet.</div> : (
          <table className="t"><thead><tr><th>Source</th><th>Heat</th><th>Grade</th>{avail[0].dia != null && <th>Dia</th>}<th className="n">Released, not received (MT)</th>{avail[0].pcs != null && <th className="n">PCS</th>}</tr></thead>
            <tbody>{avail.map((a: any) => <tr key={a.key}><td>{a.key}</td><td>{a.heat}</td><td>{a.grade}</td>{a.dia != null && <td>{a.dia} mm</td>}<td className="n">{fmt(a.mt, 3)}</td>{a.pcs != null && <td className="n">{a.pcs}</td>}</tr>)}</tbody></table>)}
      </Card>
      <Card title={title}>
        <table className="t"><thead><tr>{head.map((h: string) => <th key={h}>{h}</th>)}</tr></thead><tbody>{rows.map((r: any[], i: number) => <tr key={i}>{r.map((v, j) => <td key={j}>{v}</td>)}</tr>)}</tbody></table>
      </Card>
    </div>
  );
}

const useF = (init: any) => { const [f, setF] = useState<any>(init); return [f, (k: string) => (e: any) => setF({ ...f, [k]: e.target.value }), setF] as const; };
const pick = (avail: any[], key: string) => avail.find((a) => a.key === key);
function check(recv: number, a: any) {
  if (!a) throw new Error('Select a released source lot.');
  if (!(recv > 0)) throw new Error('Received quantity must be greater than 0.');
  if (recv > a.mt + 0.0005) throw new Error(`Received ${recv} MT exceeds the quantity released and not yet received (${fmt(a.mt, 3)} MT).`);
}

function BilletForm({ avail, onClose }: any) {
  const [f, s, setF] = useF({ src: avail[0]?.key, recv: avail[0] ? fmt(avail[0].mt, 3).replace(/,/g, '') : '', size: '125 x 125 mm', length: 6300, pcs: '', mt: '', loss: '', reason: '' });
  const a = pick(avail, f.src);
  const theo = (num(f.pcs) || 0) * BILLET_SECTIONS[f.size] * (num(f.length) / 1000) * 7.85;
  const save = () => attempt(() => act('Billet production', (x) => {
    const recv = num(f.recv); check(recv, a);
    if (recv < a.mt - 0.0005 && !f.reason) throw new Error('A transit difference requires a reason.');
    const pcs = num(f.pcs), mt = num(f.mt), loss = num(f.loss) || 0;
    if (!(pcs > 0) || !(mt > 0)) throw new Error('Billets produced must be recorded in both PCS and MT.');
    if (Math.abs(mt - theo) / theo > 0.05) throw new Error(`Billet MT ${mt} differs from PCS × theoretical weight (${fmt(theo, 2)} MT) by more than 5%.`);
    if (mt + loss > recv + 0.0005) throw new Error('Billets MT + casting loss cannot exceed the received quantity.');
    x.stage.billet.push({ id: 'BL-' + Date.now(), heat: a.heat, grade: a.grade, receivedMT: recv, size: f.size, length: num(f.length), pcs, mt, loss, shift: shiftOf(new Date()), date: todayISO(), releasedMT: mt, releasedPcs: pcs, transitReason: f.reason });
    onClose();
    return `Billets from heat ${a.heat}: ${pcs} PCS / ${mt} MT (received ${recv} MT)`;
  }), 'Billet production recorded and released to the Roughing Mill.');
  return (
    <Modal title="Billet Production" onClose={onClose}>
      <div className="form">
        <Field label="Heat (released)" req><Sel options={avail.map((v: any) => ({ value: v.key, label: `${v.heat} · ${v.grade} · ${fmt(v.mt, 3)} MT` }))} value={f.src} onChange={(e: any) => { const a2 = avail.find((v: any) => v.key === e.target.value); setF({ ...f, src: e.target.value, recv: a2 ? String(+a2.mt.toFixed(3)) : '', ...(a2?.pcs != null ? { recvPcs: a2.pcs, rolledPcs: a2.pcs } : {}) }); }} /></Field>
        <Field label="Received Furnace FG (MT)" req><Inp type="number" step="0.001" value={f.recv} onChange={s('recv')} /></Field>
        <Field label="Billet section" req><Sel options={Object.keys(BILLET_SECTIONS)} value={f.size} onChange={s('size')} /></Field>
        <Field label="Billet length (mm)" req><Inp type="number" value={f.length} onChange={s('length')} /></Field>
        <Field label="Billets produced (PCS)" req><Inp type="number" value={f.pcs} onChange={s('pcs')} /></Field>
        <Field label="Billets produced (MT)" req hint={`Theoretical ${fmt(theo, 2)} MT`}><Inp type="number" step="0.001" value={f.mt} onChange={s('mt')} /></Field>
        <Field label="Casting loss (MT)"><Inp type="number" step="0.001" value={f.loss} onChange={s('loss')} /></Field>
        <Field label="Transit difference reason"><Inp value={f.reason} onChange={s('reason')} /></Field>
      </div>
      <div className="actions"><Btn kind="s" onClick={onClose}>Cancel</Btn><Btn onClick={save}>Save</Btn></div>
    </Modal>
  );
}

function RollingForm({ avail, onClose }: any) {
  const [f, s, setF] = useF({ src: avail[0]?.key, recvPcs: avail[0]?.pcs || '', recv: avail[0] ? fmt(avail[0].mt, 3).replace(/,/g, '') : '', dia: 16, rolledPcs: avail[0]?.pcs || '', out: '', miss: '', crop: '' });
  const a = pick(avail, f.src);
  const save = () => attempt(() => act('Roughing mill production', (x) => {
    const recv = num(f.recv); check(recv, a);
    if (num(f.recvPcs) > a.pcs) throw new Error(`Received PCS exceeds released PCS (${a.pcs}).`);
    if (num(f.rolledPcs) > num(f.recvPcs)) throw new Error('Billets rolled cannot exceed billets received.');
    const out = num(f.out), miss = num(f.miss) || 0, crop = num(f.crop) || 0;
    if (!(out > 0)) throw new Error('Rolled output (MT) is required.');
    if (out + miss + crop > recv + 0.0005) throw new Error('Output + miss-roll + crop cannot exceed the received quantity.');
    x.stage.rolling.push({ id: 'RM-' + Date.now(), src: a.key, heat: a.heat, grade: a.grade, recvPcs: num(f.recvPcs), recvMT: recv, dia: num(f.dia), rolledPcs: num(f.rolledPcs), outMT: out, missRoll: miss, crop, date: todayISO(), releasedMT: out });
    onClose();
    return `Roughing mill: heat ${a.heat} → ${out} MT of ${f.dia} mm bars`;
  }), 'Rolling recorded and released to the Cooling Pad.');
  return (
    <Modal title="Roughing Mill" onClose={onClose}>
      <div className="form">
        <Field label="Billet lot" req><Sel options={avail.map((v: any) => ({ value: v.key, label: `${v.heat} · ${v.pcs} PCS · ${fmt(v.mt, 3)} MT` }))} value={f.src} onChange={(e: any) => { const a2 = avail.find((v: any) => v.key === e.target.value); setF({ ...f, src: e.target.value, recv: a2 ? String(+a2.mt.toFixed(3)) : '', ...(a2?.pcs != null ? { recvPcs: a2.pcs, rolledPcs: a2.pcs } : {}) }); }} /></Field>
        <Field label="Target diameter (mm)" req><Sel options={[8, 10, 12, 16, 20, 22, 25, 28, 32, 40].map(String)} value={String(f.dia)} onChange={s('dia')} /></Field>
        <Field label="Billets received (PCS)" req><Inp type="number" value={f.recvPcs} onChange={s('recvPcs')} /></Field>
        <Field label="Billets received (MT)" req><Inp type="number" step="0.001" value={f.recv} onChange={s('recv')} /></Field>
        <Field label="Billets rolled (PCS)" req><Inp type="number" value={f.rolledPcs} onChange={s('rolledPcs')} /></Field>
        <Field label="Rolled output (MT)" req><Inp type="number" step="0.001" value={f.out} onChange={s('out')} /></Field>
        <Field label="Miss-roll / cobble (MT)"><Inp type="number" step="0.001" value={f.miss} onChange={s('miss')} /></Field>
        <Field label="Crop / end-cut (MT)"><Inp type="number" step="0.001" value={f.crop} onChange={s('crop')} /></Field>
      </div>
      <div className="actions"><Btn kind="s" onClick={onClose}>Cancel</Btn><Btn onClick={save}>Save</Btn></div>
    </Modal>
  );
}

function CoolingForm({ avail, onClose }: any) {
  const [f, s, setF] = useF({ src: avail[0]?.key, recv: avail[0] ? fmt(avail[0].mt, 3).replace(/,/g, '') : '', position: 'Cooling bed-1', toCutting: '', loss: '' });
  const a = pick(avail, f.src);
  const save = () => attempt(() => act('Cooling pad receipt', (x) => {
    const recv = num(f.recv); check(recv, a);
    const tc = num(f.toCutting) || 0, loss = num(f.loss) || 0;
    if (tc + loss > recv + 0.0005) throw new Error('Transfer to cutting + loss cannot exceed the quantity stored.');
    x.stage.cooling.push({ id: 'CP-' + Date.now(), src: a.key, heat: a.heat, grade: a.grade, dia: a.dia, recvMT: recv, position: f.position, placedAt: nowISO(), toCutting: tc, loss, date: todayISO() });
    onClose();
    return `Cooling pad: ${recv} MT of heat ${a.heat} placed on ${f.position}${tc ? `, ${tc} MT to cutting` : ''}`;
  }), 'Cooling pad record saved.');
  return (
    <Modal title="Cooling Pad" onClose={onClose}>
      <div className="form">
        <Field label="Rolled lot" req><Sel options={avail.map((v: any) => ({ value: v.key, label: `${v.heat} · ${v.dia} mm · ${fmt(v.mt, 3)} MT` }))} value={f.src} onChange={(e: any) => { const a2 = avail.find((v: any) => v.key === e.target.value); setF({ ...f, src: e.target.value, recv: a2 ? String(+a2.mt.toFixed(3)) : '', ...(a2?.pcs != null ? { recvPcs: a2.pcs, rolledPcs: a2.pcs } : {}) }); }} /></Field>
        <Field label="Bars received (MT)" req><Inp type="number" step="0.001" value={f.recv} onChange={s('recv')} /></Field>
        <Field label="Cooling bed / position" req><Sel options={['Cooling bed-1', 'Cooling bed-2', 'Cooling bed-3']} value={f.position} onChange={s('position')} /></Field>
        <Field label="Transferred to Cutting Pad (MT)"><Inp type="number" step="0.001" value={f.toCutting} onChange={s('toCutting')} /></Field>
        <Field label="Cooling loss / reject (MT)"><Inp type="number" step="0.001" value={f.loss} onChange={s('loss')} /></Field>
      </div>
      <div className="actions"><Btn kind="s" onClick={onClose}>Cancel</Btn><Btn onClick={save}>Save</Btn></div>
    </Modal>
  );
}

function CuttingForm({ avail, onClose }: any) {
  const [f, s, setF] = useF({ src: avail[0]?.key, recv: avail[0] ? fmt(avail[0].mt, 3).replace(/,/g, '') : '', length: '12 m', bendMT: '', bendPcs: '', straightMT: '', straightPcs: '', scrap: '' });
  const a = pick(avail, f.src);
  const save = () => attempt(() => act('Cutting pad output', (x) => {
    const recv = num(f.recv); check(recv, a);
    const b = num(f.bendMT) || 0, st = num(f.straightMT) || 0, sc = num(f.scrap) || 0;
    if (b + st <= 0) throw new Error('Record Bend and/or Straight output.');
    if (b + st + sc > recv + 0.0005) throw new Error('Received = Bend + Straight + Scrap + closing WIP: outputs exceed the received quantity.');
    if ((b > 0 && !(num(f.bendPcs) > 0)) || (st > 0 && !(num(f.straightPcs) > 0))) throw new Error('Enter PCS for each output category.');
    const id = 'CT-' + Date.now();
    x.stage.cutting.push({ id, src: a.key, heat: a.heat, grade: a.grade, dia: a.dia, recvMT: recv, length: f.length, bendMT: b, bendPcs: num(f.bendPcs) || 0, straightMT: st, straightPcs: num(f.straightPcs) || 0, scrap: sc, date: todayISO() });
    if (b > 0) x.fg.push({ id: 'FG-' + Date.now() + 'b', heat: a.heat, grade: a.grade, dia: a.dia, form: 'Bend', mt: b, pcs: num(f.bendPcs), date: todayISO() });
    if (st > 0) x.fg.push({ id: 'FG-' + Date.now() + 's', heat: a.heat, grade: a.grade, dia: a.dia, form: 'Straight', mt: st, pcs: num(f.straightPcs), date: todayISO() });
    onClose();
    return `Cutting: heat ${a.heat} → Bend ${b} MT, Straight ${st} MT posted to FG`;
  }), 'Cutting output posted to Finished Goods (Bend and Straight separately).');
  return (
    <Modal title="Cutting Pad" onClose={onClose}>
      <div className="form">
        <Field label="Cooled lot" req><Sel options={avail.map((v: any) => ({ value: v.key, label: `${v.heat} · ${v.dia} mm · ${fmt(v.mt, 3)} MT` }))} value={f.src} onChange={(e: any) => { const a2 = avail.find((v: any) => v.key === e.target.value); setF({ ...f, src: e.target.value, recv: a2 ? String(+a2.mt.toFixed(3)) : '', ...(a2?.pcs != null ? { recvPcs: a2.pcs, rolledPcs: a2.pcs } : {}) }); }} /></Field>
        <Field label="Bars received (MT)" req><Inp type="number" step="0.001" value={f.recv} onChange={s('recv')} /></Field>
        <Field label="Cut length" req><Sel options={['12 m', '9 m', '6 m']} value={f.length} onChange={s('length')} /></Field>
        <Field label="Short length / cutting scrap (MT)"><Inp type="number" step="0.001" value={f.scrap} onChange={s('scrap')} /></Field>
        <Field label="Bend Items (MT)"><Inp type="number" step="0.001" value={f.bendMT} onChange={s('bendMT')} /></Field>
        <Field label="Bend Items (PCS)"><Inp type="number" value={f.bendPcs} onChange={s('bendPcs')} /></Field>
        <Field label="Straight Items (MT)"><Inp type="number" step="0.001" value={f.straightMT} onChange={s('straightMT')} /></Field>
        <Field label="Straight Items (PCS)"><Inp type="number" value={f.straightPcs} onChange={s('straightPcs')} /></Field>
      </div>
      <div className="actions"><Btn kind="s" onClick={onClose}>Cancel</Btn><Btn onClick={save}>Save</Btn></div>
    </Modal>
  );
}

function FG({ c }: any) {
  const dispatched = (lot: any) => (c.fgOut || []).filter((o: any) => o.lot === lot.id).reduce((s: number, o: any) => s + o.mt, 0);
  const groups: Record<string, any> = {};
  c.fg.forEach((l: any) => { const k = `${l.dia}|${l.grade}|${l.form}`; groups[k] = groups[k] || { dia: l.dia, grade: l.grade, form: l.form, mt: 0, pcs: 0, out: 0, heats: new Set() }; groups[k].mt += l.mt; groups[k].pcs += l.pcs; groups[k].out += dispatched(l); groups[k].heats.add(l.heat); });
  const rows = Object.values(groups).sort((a: any, b: any) => a.dia - b.dia);
  const tot = (form: string) => rows.filter((r: any) => r.form === form).reduce((s: number, r: any) => s + r.mt - r.out, 0);
  return (
    <div className="grid">
      <div className="tiles" style={{ marginBottom: 0 }}>
        <div className="tile"><div className="tile-l">Bend Items in stock</div><div className="tile-v">{fmt(tot('Bend'), 1)}<span>MT</span></div></div>
        <div className="tile"><div className="tile-l">Straight Items in stock</div><div className="tile-v">{fmt(tot('Straight'), 1)}<span>MT</span></div></div>
      </div>
      {['Bend', 'Straight'].map((form) => (
        <Card key={form} title={`${form} Items — by diameter and grade`}>
          <table className="t"><thead><tr><th>Diameter</th><th>Grade</th><th className="n">Produced MT</th><th className="n">PCS</th><th className="n">Dispatched MT</th><th className="n">Closing MT</th><th>Heats (for MTC)</th></tr></thead>
            <tbody>{rows.filter((r: any) => r.form === form).map((r: any) => <tr key={r.dia + r.grade}><td>{r.dia} mm</td><td>{GRADES[r.grade]?.label || r.grade}</td><td className="n">{fmt(r.mt)}</td><td className="n">{r.pcs}</td><td className="n">{fmt(r.out)}</td><td className="n"><b>{fmt(r.mt - r.out)}</b></td><td>{[...r.heats].join(', ')}</td></tr>)}</tbody></table>
        </Card>
      ))}
    </div>
  );
}

function ScrapForm({ c, onClose }: any) {
  const nfItems = c.items.filter((i: any) => i.nf);
  const [f, s, setF] = useF({ source: '', ferrous: '', lines: nfItems.map((i: any) => ({ item: i.code, qty: '' })) });
  const save = () => attempt(() => act('Scrap separation', (x) => {
    if (!f.source.trim()) throw new Error('Source scrap lot / receipt is required.');
    const fe = num(f.ferrous);
    if (!(fe > 0)) throw new Error('Ferrous quantity (MT) is required.');
    const nf = f.lines.filter((l: any) => num(l.qty) > 0).map((l: any) => ({ item: l.item, qty: num(l.qty) }));
    nf.forEach((l: any) => stockIn(x, l.item, l.qty, `Scrap separation ${f.source}`));
    x.scrapSeparation.unshift({ id: 'SS-' + Date.now(), date: todayISO(), shift: shiftOf(new Date()), source: f.source, ferrousMT: fe, nf });
    onClose();
    return `Scrap separation ${f.source}: ${fe} MT ferrous to furnace; ${nf.length} non-ferrous items stocked`;
  }), 'Separation recorded; non-ferrous quantities posted to classified inventory.');
  return (
    <Modal title="Scrap separation" onClose={onClose}>
      <div className="form">
        <Field label="Source scrap lot / receipt" req><Inp value={f.source} onChange={s('source')} /></Field>
        <Field label="Ferrous to furnace charging (MT)" req><Inp type="number" step="0.001" value={f.ferrous} onChange={s('ferrous')} /></Field>
        {f.lines.map((l: any, i: number) => { const it = itemOf(c, l.item); return <Field key={l.item} label={`${it.name} (${it.nf.category}) — ${it.uom}`}><Inp type="number" step="0.001" value={l.qty} onChange={(e: any) => { const lines = [...f.lines]; lines[i] = { ...l, qty: e.target.value }; setF({ ...f, lines }); }} /></Field>; })}
      </div>
      <div className="actions"><Btn kind="s" onClick={onClose}>Cancel</Btn><Btn onClick={save}>Save</Btn></div>
    </Modal>
  );
}
