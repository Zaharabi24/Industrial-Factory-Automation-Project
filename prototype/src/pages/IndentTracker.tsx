import React, { useState } from 'react';
import { act, user, itemOf } from '../data/store';
import { fmt, dmy, todayISO, nowISO, hm, localDay } from '../data/calc';
import { Card, Btn, Badge, Modal, Field, Inp, Sel, attempt, num, Tile } from '../ui';

export const STAGES = ['Raised', 'Approved', 'RFQ', 'CS', 'PO/WO issued', 'Received (GRN)', 'Issued', 'Closed'];
const SOURCE: Record<string, string> = { Raised: 'AGI Online Approval', Approved: 'AGI Online Approval', RFQ: 'SCM', CS: 'SCM', 'PO/WO issued': 'SCM', 'Received (GRN)': 'Store (GRN)', Issued: 'Store (SRIN)', Closed: 'Store' };
const days = (a: string, b: string) => Math.max(0, Math.round((new Date(localDay(b)).getTime() - new Date(localDay(a)).getTime()) / 86400000));

// age = raised → closed (closed / cancelled) or raised → today (open)
export const indentAge = (d: any) => days(d.raised, d.closedAt || todayISO());

// what an indent is "needed for": an ACL downtime event or an AIL machine
export function needInfo(c: any, d: any) {
  if (!d.link) return { label: d.purpose || '—', stopped: false, linked: false };
  const dt = (c.downtime || []).find((x: any) => x.id === d.link);
  if (dt) {
    const short = `${dt.mill.replace('Mill-', 'M')} ${({ 'ID fan': 'IDF', 'Bucket elevator': 'BE', RB: 'RB', 'Bag filter': 'BF' } as any)[dt.equipment] || dt.equipment || dt.reason}`;
    return { label: dt.to ? short : `${short} — stopped`, stopped: !dt.to, linked: true };
  }
  const mc = (c.machines || []).find((x: any) => x.code === d.link);
  if (mc) { const stopped = mc.status !== 'Running' && mc.status !== 'Idle'; return { label: stopped ? `${mc.code} — ${mc.status.toLowerCase()}` : mc.code, stopped, linked: true }; }
  return { label: d.link, stopped: false, linked: true };
}

export default function IndentTracker({ c, code, canEdit, setM }: any) {
  const [filter, setFilter] = useState('All');
  const close = () => setM(null);
  const list = (c.agiIndents || []).filter((d: any) => filter === 'All' || (filter === 'Open' ? d.status === 'Open' : d.status !== 'Open'));
  const open = (c.agiIndents || []).filter((d: any) => d.status === 'Open');
  const late = open.filter((d: any) => indentAge(d) > 7);
  const stoppedLinked = open.filter((d: any) => needInfo(c, d).stopped);
  return (
    <div className="grid">
      <div className="tiles" style={{ marginBottom: 0 }}>
        <Tile label="Open indents" value={open.length} sub={`${(c.agiIndents || []).length} tracked in total`} />
        <Tile label="Open more than 7 days" value={late.length} tone={late.length ? 'a' : ''} sub={late.length ? `Oldest ${Math.max(...late.map(indentAge))} days` : 'None overdue'} />
        <Tile label="Linked to a stopped mill / machine" value={stoppedLinked.length} tone={stoppedLinked.length ? 'r' : ''} sub={stoppedLinked.map((d: any) => d.no).join(', ') || 'No production waiting on a spare'} />
        <Tile label="Median raise → issue" value={(() => { const done = (c.agiIndents || []).filter((d: any) => d.issuedAt); if (!done.length) return '—'; const a = done.map((d: any) => days(d.raised, d.issuedAt)).sort((x: number, y: number) => x - y); return a[Math.floor(a.length / 2)]; })()} unit="days" />
      </div>
      <Card title="Indent tracker — AGI Online Approval indents from approval to issue" right={<div className="page-r"><Sel aria-label="Filter" style={{ width: 130 }} options={['Open', 'Closed', 'All']} value={filter} onChange={(e: any) => setFilter(e.target.value)} />{canEdit && <Btn onClick={() => setM(<TrackForm c={c} code={code} onClose={close} />)}>+ Track an AGI indent</Btn>}</div>}>
        <table className="t">
          <thead><tr><th>AGI indent no. · raised</th><th>Item · department</th><th className="n">Qty</th><th>For</th><th>Progress</th><th className="n">Age</th><th /></tr></thead>
          <tbody>{list.map((d: any) => {
            const need = needInfo(c, d); const age = indentAge(d); const st = STAGES[d.stage];
            return (
              <tr key={d.no}>
                <td><a href="#" onClick={(e) => { e.preventDefault(); setM(<History c={c} d={d} onClose={close} />); }}><b>{d.no}</b></a><small className="muted" style={{ display: 'block' }}>Raised {dmy(d.raised)}</small></td>
                <td className="wrap item-cell">{d.item}<small className="muted" style={{ display: 'block' }}>{d.dept}{d.itemCode ? ` · item ${d.itemCode}` : ''}</small></td>
                <td className="n">{d.qty} {d.unit}</td>
                <td>{need.linked ? <Badge tone={need.stopped ? 'r' : 'n'}>{need.label}</Badge> : <span className="muted">{need.label}</span>}</td>
                <td><div className="seg-prog">{STAGES.slice(0, 7).map((s, i) => <i key={s} className={d.status === 'Cancelled' ? (i <= d.stage ? 'x' : '') : i < d.stage || (i === d.stage && d.stage >= 6) ? 'on' : i === d.stage ? 'cur' : ''} title={s} />)}<span>{d.status === 'Cancelled' ? 'Cancelled' : st === 'Closed' ? 'Issued' : st}{d.partial ? ' (partial)' : ''}</span></div></td>
                <td className={`n ${d.status === 'Open' && age > 7 ? 'age-late' : ''}`}>{age} d</td>
                <td className="actions-cell">
                  {d.status === 'Closed' ? <Badge tone="g">Closed</Badge> : d.status === 'Cancelled' ? <Badge tone="n">Cancelled</Badge>
                    : canEdit ? <><Btn kind="s" className="btn s sm" onClick={() => setM(<Advance c={c} d={d} onClose={close} />)} title={`Move to ${STAGES[d.stage + 1]}`}>→ {({ 'PO/WO issued': 'PO/WO', 'Received (GRN)': 'GRN' } as any)[STAGES[d.stage + 1]] || STAGES[d.stage + 1]}</Btn><Btn kind="s" className="btn s sm ghost" title="Cancel indent" onClick={() => setM(<CancelForm d={d} onClose={close} />)}>✕</Btn></> : <span className="muted">{st}</span>}
                </td>
              </tr>);
          })}</tbody>
        </table>
        {!list.length && <div className="empty">No indents for this filter.</div>}
        <div className="hint" style={{ marginTop: 14, marginBottom: 0 }}>Indents are raised and approved in AGI Online Approval; this tracker does not raise them. In the live system the stages up to CS and PO/WO come from AGI approval and SCM (integration to confirm), and GRN and Issue come from the store's own transactions — a GRN whose quality certificate is approved and an SRIN issued against the indent move it automatically. Users update a stage by hand only when there is no feed; manual updates are marked in the indent history.</div>
      </Card>
    </div>
  );
}

function TrackForm({ c, code, onClose }: any) {
  const opts = code === 'ACL'
    ? (c.downtime || []).filter((d: any) => !d.to || localDay(d.from) === todayISO()).map((d: any) => ({ value: d.id, label: `${d.mill} · ${d.equipment} · ${d.reason}${d.to ? '' : ' (stopped)'}` }))
    : (c.machines || []).map((m: any) => ({ value: m.code, label: `${m.code} · ${m.name} (${m.status})` }));
  const [f, setF] = useState<any>({ no: 'AGI-IND-26-', raised: todayISO(), dept: c.departments[0], item: '', qty: 1, unit: 'pcs', link: '', purpose: '', itemCode: '' });
  const s = (k: string) => (e: any) => setF({ ...f, [k]: e.target.value });
  const valid = /^AGI-IND-\d{2}-\d{4,6}$/.test(f.no.trim()) && f.item.trim() && num(f.qty) > 0 && f.unit.trim() && f.raised;
  const save = () => attempt(() => act('AGI indent tracked', (x) => {
    const no = f.no.trim().toUpperCase();
    if (!/^AGI-IND-\d{2}-\d{4,6}$/.test(no)) throw new Error('AGI indent number must look like AGI-IND-26-11875.');
    if ((x.agiIndents || []).some((d: any) => d.no === no)) throw new Error(`${no} is already being tracked.`);
    if (f.raised > todayISO()) throw new Error('Raised date cannot be in the future.');
    if (!(num(f.qty) > 0)) throw new Error('Quantity must be greater than 0.');
    x.agiIndents = x.agiIndents || [];
    x.agiIndents.unshift({ no, raised: f.raised, dept: f.dept, item: f.item.trim(), qty: num(f.qty), unit: f.unit.trim(), link: f.link || null, purpose: f.link ? '' : (f.purpose.trim() || 'Routine'), itemCode: f.itemCode || null, stage: 0, status: 'Open', history: [{ stage: 'Raised', at: new Date(f.raised).toISOString(), by: user().name, source: 'AGI Online Approval', manual: true }] });
    onClose(); return `Tracking ${no}: ${f.item} (${f.qty} ${f.unit}) for ${f.dept}`;
  }), 'Indent added to the tracker.');
  return (
    <Modal title="Track an indent raised in AGI Online Approval" onClose={onClose}>
      <div className="form">
        <Field label="AGI indent number" req hint="Format AGI-IND-26-nnnnn"><Inp value={f.no} onChange={s('no')} autoFocus /></Field>
        <Field label="Raised on" req><Inp type="date" value={f.raised} max={todayISO()} onChange={s('raised')} /></Field>
        <Field label="Department" req><Sel options={c.departments} value={f.dept} onChange={s('dept')} /></Field>
        <Field label="Store item (optional)" hint="Links the indent to the item master for GRN and stock"><Sel placeholder="— free-text item —" options={c.items.map((i: any) => ({ value: i.code, label: `${i.code} · ${i.name}` }))} value={f.itemCode} onChange={(e: any) => { const it = c.items.find((i: any) => i.code === e.target.value); setF({ ...f, itemCode: e.target.value, item: it ? it.name : f.item, unit: it ? it.uom : f.unit }); }} /></Field>
        <Field label="Item" req><Inp value={f.item} onChange={s('item')} /></Field>
        <div className="form" style={{ gridTemplateColumns: '1fr 1fr', gap: 10 }}>
          <Field label="Quantity" req><Inp type="number" min="0" value={f.qty} onChange={s('qty')} /></Field>
          <Field label="Unit" req><Inp value={f.unit} onChange={s('unit')} /></Field>
        </div>
        <Field label={code === 'ACL' ? 'Needed for (breakdown)' : 'Needed for (machine)'}><Sel placeholder="— not linked —" options={opts} value={f.link} onChange={s('link')} /></Field>
        {!f.link && <Field label="Purpose" hint="e.g. Routine, Stock, Calibration"><Inp value={f.purpose} onChange={s('purpose')} /></Field>}
      </div>
      <div className="actions"><Btn kind="s" onClick={onClose}>Cancel</Btn><Btn onClick={save} disabled={!valid}>Start tracking</Btn></div>
    </Modal>
  );
}

function Advance({ c, d, onClose }: any) {
  const next = STAGES[d.stage + 1];
  const wo = (c.workOrders || []).find((w: any) => w.agi === d.no);
  const [f, setF] = useState<any>({ ref: '', date: todayISO(), wo: '', supplier: '', ordered: d.qty, itemCode: d.itemCode || '', recvQty: d.qty });
  const s = (k: string) => (e: any) => setF({ ...f, [k]: e.target.value });
  const save = () => attempt(() => act(`Indent → ${next}`, (x) => {
    const ind = x.agiIndents.find((y: any) => y.no === d.no);
    if (ind.status !== 'Open') throw new Error('Only open indents can move forward.');
    if (f.date > todayISO()) throw new Error('Stage date cannot be in the future.');
    const lastAt = localDay(ind.history[ind.history.length - 1].at);
    if (f.date < lastAt) throw new Error(`Stage date cannot be before the previous stage (${dmy(lastAt)}).`);
    let ref = f.ref.trim();
    if (next === 'PO/WO issued') {
      if (!f.wo.trim() || !f.supplier.trim()) throw new Error('Work order number and supplier are required.');
      if (x.workOrders.some((w: any) => w.no === f.wo.trim())) throw new Error(`Work order ${f.wo} already exists.`);
      const q = num(f.ordered); if (!(q > 0) || q > ind.qty) throw new Error(`Ordered quantity must be > 0 and ≤ the indent quantity (${ind.qty}).`);
      if (f.itemCode) { ind.itemCode = f.itemCode; x.workOrders.unshift({ no: f.wo.trim(), agi: ind.no, supplier: f.supplier.trim(), date: f.date, lines: [{ item: f.itemCode, qty: q, received: 0 }], status: 'Open' }); }
      ind.wo = f.wo.trim(); ind.supplier = f.supplier.trim(); ind.ordered = q; ref = `WO ${f.wo.trim()} · ${f.supplier.trim()}`;
    }
    if (next === 'Received (GRN)') {
      if (!ref) throw new Error('GRN / RN reference is required (use the Work orders & GRN tab when the item is in the store master).');
      const q = num(f.recvQty); if (!(q > 0)) throw new Error('Received quantity must be greater than 0.');
      ind.received = q; ind.partial = q < (ind.ordered || ind.qty); ind.grn = ref;
    }
    if (next === 'Issued') { if (!ref) throw new Error('SRIN reference is required.'); ind.srin = ref; ind.issuedAt = new Date(f.date).toISOString(); }
    ind.stage += 1;
    ind.history.push({ stage: next, at: new Date(f.date).toISOString(), by: user().name, ref, source: SOURCE[next], manual: true });
    if (next === 'Closed') { ind.status = 'Closed'; ind.closedAt = new Date(f.date).toISOString(); }
    onClose(); return `${ind.no} → ${next}${ref ? ` (${ref})` : ''} — manual update`;
  }), `Moved to ${next}.`);
  return (
    <Modal title={`${d.no} → ${next}`} onClose={onClose}>
      <p className="hint">{['Approved', 'RFQ', 'CS', 'PO/WO issued'].includes(next) ? `This stage normally comes from ${SOURCE[next]}. A hand update is recorded as manual.` : next === 'Received (GRN)' ? (wo ? `Work order ${wo.no} exists: post the GRN in Work orders & GRN — the indent moves automatically when its quality certificate is approved. Use this form only if the receipt is booked outside the platform.` : 'Record the store receiving note for this indent.') : next === 'Issued' ? 'Issue normally happens through an SRIN against this indent (Stock Out tab), which moves it automatically.' : 'Confirm the department has received the material and the indent can be closed.'}</p>
      <div className="form">
        <Field label="Stage date" req><Inp type="date" value={f.date} max={todayISO()} onChange={s('date')} /></Field>
        {next === 'PO/WO issued' ? <>
          <Field label="Work order number" req><Inp value={f.wo} onChange={s('wo')} placeholder="26/7xx" /></Field>
          <Field label="Supplier" req><Inp value={f.supplier} onChange={s('supplier')} /></Field>
          <Field label="Ordered quantity" req hint={`Indent ${d.qty} ${d.unit}`}><Inp type="number" value={f.ordered} onChange={s('ordered')} /></Field>
          <Field label="Store item" hint="Required for GRN and stock posting in the platform"><Sel placeholder="— not in store master —" options={c.items.map((i: any) => ({ value: i.code, label: `${i.code} · ${i.name}` }))} value={f.itemCode} onChange={s('itemCode')} /></Field>
        </> : next === 'Received (GRN)' ? <>
          <Field label="GRN / RN reference" req><Inp value={f.ref} onChange={s('ref')} placeholder="RN # 26/nnn" /></Field>
          <Field label="Received quantity" req hint={`Ordered ${d.ordered || d.qty} ${d.unit}`}><Inp type="number" value={f.recvQty} onChange={s('recvQty')} /></Field>
        </> : next === 'Issued' ? <Field label="SRIN number" req><Inp value={f.ref} onChange={s('ref')} /></Field>
          : next === 'Closed' ? null : <Field label={`${SOURCE[next]} reference`}><Inp value={f.ref} onChange={s('ref')} /></Field>}
      </div>
      <div className="actions"><Btn kind="s" onClick={onClose}>Cancel</Btn><Btn onClick={save}>Move to {next}</Btn></div>
    </Modal>
  );
}

function CancelForm({ d, onClose }: any) {
  const [reason, setReason] = useState('');
  const save = () => attempt(() => act('Indent cancelled', (x) => {
    if (!reason.trim()) throw new Error('A cancellation reason is required.');
    const ind = x.agiIndents.find((y: any) => y.no === d.no);
    ind.status = 'Cancelled'; ind.closedAt = nowISO(); ind.history.push({ stage: 'Cancelled', at: nowISO(), by: user().name, ref: reason, source: 'Store', manual: true });
    onClose(); return `${d.no} cancelled: ${reason}`;
  }), 'Indent cancelled.');
  return (
    <Modal title={`Cancel ${d.no}`} onClose={onClose}>
      <Field label="Reason (e.g. Cancel party, No need, Duplicate)" req><Inp value={reason} onChange={(e: any) => setReason(e.target.value)} autoFocus /></Field>
      <div className="actions"><Btn kind="s" onClick={onClose}>Keep tracking</Btn><Btn kind="d" onClick={save}>Cancel indent</Btn></div>
    </Modal>
  );
}

function History({ c, d, onClose }: any) {
  const need = needInfo(c, d);
  return (
    <Modal title={`${d.no} · ${d.item}`} onClose={onClose} wide>
      <div className="kpi-row"><div>Department<b>{d.dept}</b></div><div>Quantity<b>{d.qty} {d.unit}</b></div><div>Needed for<b>{need.label}</b></div><div>Status<b>{d.status === 'Open' ? STAGES[d.stage] : d.status}</b></div><div>Age<b>{indentAge(d)} days</b></div>{d.wo && <div>Work order<b>{d.wo}</b></div>}</div>
      <table className="t"><thead><tr><th>Stage</th><th>Date</th><th className="n">Days</th><th>Source</th><th>Reference</th><th>Recorded by</th></tr></thead>
        <tbody>{d.history.map((h: any, i: number) => <tr key={i}><td><b>{h.stage}</b></td><td>{dmy(h.at)}</td><td className="n">{i ? days(d.history[i - 1].at, h.at) : '—'}</td><td>{h.source}{h.manual && i > 0 ? <span className="chip">manual</span> : null}{h.auto ? <span className="chip">automatic</span> : null}</td><td>{h.ref || '—'}</td><td>{h.by}</td></tr>)}</tbody></table>
    </Modal>
  );
}
