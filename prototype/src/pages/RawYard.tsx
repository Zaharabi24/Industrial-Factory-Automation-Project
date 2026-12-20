import React, { useState } from 'react';
import { act, stockOf, itemOf, stockIn, raiseApproval } from '../data/store';
import { fmt, todayISO, dmy, r3 } from '../data/calc';
import { Card, Btn, Badge, Modal, Field, Inp, Sel, attempt, num } from '../ui';

const ACL_ORDER = ['6841', '6846', '6842', '6844', '6843']; // clinker, slag, fly ash, limestone, gypsum
export const yardItems = (c: any, code: string) => code === 'ACL' ? ACL_ORDER.map((k) => itemOf(c, k)) : c.items.filter((i: any) => i.cat === 'Raw Material');
const isConsumption = (m: any) => /^(Consumption|Heat)/.test(m.ref || '');

// deliveries verified at the factory but waiting for the moisture / QC result before they enter stock
export const holds = (c: any) => (c.lcShipments || []).flatMap((s: any) => s.deliveries.filter((d: any) => d.hold).map((d: any) => ({ ...d, ref: s.ref, item: s.item, vessel: s.vessel })));

export function yardRows(c: any, code: string) {
  const today = todayISO();
  return yardItems(c, code).map((it: any) => {
    const mv = c.movements.filter((m: any) => m.item === it.code);
    const opening = mv.filter((m: any) => m.date < today).reduce((s: number, m: any) => s + m.qty, 0);
    const t = mv.filter((m: any) => m.date === today);
    const received = t.filter((m: any) => m.type === 'Stock In').reduce((s: number, m: any) => s + m.qty, 0);
    const used = -t.filter((m: any) => m.type === 'Stock Out' && isConsumption(m)).reduce((s: number, m: any) => s + m.qty, 0);
    const other = t.filter((m: any) => !(m.type === 'Stock In') && !(m.type === 'Stock Out' && isConsumption(m))).reduce((s: number, m: any) => s + m.qty, 0);
    const hold = holds(c).filter((h: any) => h.item === it.code).reduce((s: number, h: any) => s + h.weight, 0);
    const book = stockOf(c, it.code);
    return { it, opening, received, used, other, book, hold, avgUse: c.history ? null : null };
  });
}

export default function RawYard({ c, code, role, canEdit }: any) {
  const [m, setM] = useState<any>(null);
  const rows = yardRows(c, code);
  const pend = holds(c);
  const canRelease = role === 'Lab & QC Manager';
  const fmtU = (v: number, it: any) => fmt(v, it.uom === 'MT' ? 1 : 0);
  return (
    <div className="grid">
      <Card title={`Raw-material yard — ${code === 'ACL' ? 'clinker shed and RM shed' : 'scrap and alloy yard'} (book stock, today)`} right={<span className="muted" style={{ fontSize: 12 }}>Book = Opening + Received dry − Used by {code === 'ACL' ? 'mills' : 'furnaces'} ± Other</span>}>
        <table className="t">
          <thead><tr><th>Material</th><th>UOM</th><th className="n">Opening (survey 00:00)</th><th className="n">+ Received dry</th><th className="n">− Used by {code === 'ACL' ? 'mills' : 'furnaces'}</th><th className="n">± Other / adjust.</th><th className="n">Book stock now</th><th className="n">Safety level</th><th className="n">On hold (QC)</th></tr></thead>
          <tbody>{rows.map((r: any) => (
            <tr key={r.it.code}>
              <td><b>{r.it.name.replace(/^RM:\s*/, '')}</b><small className="muted" style={{ display: 'block' }}>{r.it.code}</small></td><td>{r.it.uom}</td>
              <td className="n">{fmtU(r.opening, r.it)}</td><td className="n">{fmtU(r.received, r.it)}</td><td className="n">{fmtU(r.used, r.it)}</td>
              <td className="n">{Math.abs(r.other) > 0.0005 ? fmtU(r.other, r.it) : '—'}</td>
              <td className={`n ${r.book < r.it.safety ? 'bad' : ''}`}><b>{fmtU(r.book, r.it)}</b></td><td className="n">{fmt(r.it.safety, 0)}</td>
              <td className="n">{r.hold ? <span className="hold">{fmtU(r.hold, r.it)}</span> : '—'}</td>
            </tr>))}
            <tr className="tot"><td colSpan={2}>Total (MT items)</td>{['opening', 'received', 'used', 'other', 'book'].map((k) => <td key={k} className="n">{fmt(rows.filter((r: any) => r.it.uom === 'MT').reduce((s: number, r: any) => s + r[k], 0), 1)}</td>)}<td /><td className="n">{fmt(rows.filter((r: any) => r.it.uom === 'MT').reduce((s: number, r: any) => s + r.hold, 0), 1)}</td></tr>
          </tbody>
        </table>
        <div className="hint" style={{ marginTop: 14, marginBottom: 0 }}>Book stock can't go negative: every issue is checked against stock. Each day is closed and locked, so history is never overwritten, and any gap against the physical survey is posted only through a physical count with a reason code and Plant Head approval (Physical count tab). Material on hold has been received but stays out of book stock until the laboratory releases it at its dry weight.</div>
      </Card>
      <Card title={`On hold for QC (${pend.length})`} right={<span className="muted" style={{ fontSize: 12 }}>Released by the Lab & QC Manager · dry MT = wet MT × (1 − moisture %)</span>}>
        {pend.length === 0 ? <div className="empty">No material is waiting for a QC result.</div> : (
          <table className="t"><thead><tr><th>Shipment</th><th>Lighter / delivery</th><th>Material</th><th>Received</th><th className="n">Wet MT</th><th>Status</th><th /></tr></thead>
            <tbody>{pend.map((h: any) => (
              <tr key={h.id}><td>{h.ref}<small className="muted" style={{ display: 'block' }}>{h.vessel}</small></td><td>{h.lighter}</td><td>{itemOf(c, h.item).name.replace(/^RM:\s*/, '')}</td><td>{dmy(h.date)}</td><td className="n">{fmt(h.weight, 1)}</td><td><Badge tone="a">Awaiting moisture / QC</Badge></td>
                <td>{canRelease ? <Btn className="btn p sm" onClick={() => setM(<Release c={c} h={h} onClose={() => setM(null)} />)}>Enter result</Btn> : <span className="muted" style={{ fontSize: 12 }}>Lab & QC releases</span>}</td></tr>))}</tbody></table>)}
      </Card>
      {m}
    </div>
  );
}

const MOISTURE_MAX: Record<string, number> = { '6841': 0.5, '6846': 5, '6842': 1, '6844': 2, '6843': 8 };
function Release({ c, h, onClose }: any) {
  const [f, setF] = useState<any>({ moisture: '', result: 'Pass', remarks: '' });
  const max = MOISTURE_MAX[h.item];
  const dry = f.moisture === '' ? null : r3(h.weight * (1 - num(f.moisture) / 100));
  const over = max != null && num(f.moisture) > max;
  const save = () => attempt(() => act('Yard QC result', (x) => {
    const m = num(f.moisture);
    if (!(m >= 0 && m < 100)) throw new Error('Moisture must be between 0 and 100 %.');
    const sh = x.lcShipments.find((s: any) => s.ref === h.ref); const dl = sh.deliveries.find((d: any) => d.id === h.id);
    const dryMT = r3(dl.weight * (1 - m / 100));
    Object.assign(dl, { moisture: m, dryMT, qcResult: f.result, qcRemarks: f.remarks });
    if (f.result === 'Pass' && !over) {
      dl.hold = false; dl.stocked = true;
      stockIn(x, sh.item, dryMT, `${sh.ref} / ${dl.lighter} (dry, moisture ${m}%)`);
      return `${dl.lighter}: released ${dryMT} MT dry (moisture ${m}%)`;
    }
    if (x.approvals.some((a: any) => a.ref === `${sh.ref} / ${dl.lighter}` && a.status === 'Pending')) throw new Error('A deviation for this delivery is already pending.');
    dl.deviation = true;
    raiseApproval(x, { type: 'QC deviation', ref: `${sh.ref} / ${dl.lighter}`, title: `Accept ${itemOf(x, sh.item).name.replace(/^RM:\s*/, '')} lighter ${dl.lighter} at ${m}% moisture${max != null ? ` (max ${max}%)` : ''}${f.remarks ? ` — ${f.remarks}` : ''}`, chain: ['Plant Head'], onApprove: { kind: 'yard-release', ref: sh.ref, id: dl.id } });
    return `${dl.lighter}: out of spec (${m}% moisture) — deviation raised, material stays on hold`;
  }), over || f.result === 'Fail' ? 'Out of specification: deviation sent for approval; material stays on hold.' : 'Released to stock at dry weight.');
  return (
    <Modal title={`QC result — ${h.lighter}`} onClose={onClose}>
      <div className="form">
        <Field label="Material"><Inp readOnly value={itemOf(c, h.item).name} /></Field>
        <Field label="Wet quantity"><Inp readOnly value={`${fmt(h.weight, 3)} MT`} /></Field>
        <Field label="Moisture (%)" req hint={max != null ? `Specification max ${max}%` : ''}><Inp type="number" step="0.01" value={f.moisture} onChange={(e: any) => setF({ ...f, moisture: e.target.value })} autoFocus /></Field>
        <Field label="Dry quantity (calculated)"><Inp readOnly value={dry != null ? `${fmt(dry, 3)} MT` : '—'} style={over ? { color: '#b42318' } : undefined} /></Field>
        <Field label="Other parameters" req><Sel options={['Pass', 'Fail']} value={f.result} onChange={(e: any) => setF({ ...f, result: e.target.value })} /></Field>
        <Field label="Remarks"><Inp value={f.remarks} onChange={(e: any) => setF({ ...f, remarks: e.target.value })} /></Field>
      </div>
      {over && <div className="err">Moisture is above the specification limit. Saving raises a deviation for Plant Head approval; the material stays on hold until it is approved.</div>}
      <div className="actions"><Btn kind="s" onClick={onClose}>Cancel</Btn><Btn onClick={save}>{over || f.result === 'Fail' ? 'Save & raise deviation' : 'Release to stock'}</Btn></div>
    </Modal>
  );
}
