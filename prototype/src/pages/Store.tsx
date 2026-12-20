import React, { useState } from 'react';
import { useDB, act, stockOf, itemOf, stockIn, stockOut, nextNo, raiseApproval, user, role } from '../data/store';
import { fmt, safetyStatus, todayISO, dmy } from '../data/calc';
import { Page, Card, Btn, Badge, Modal, Field, Inp, Sel, attempt, Tabs, num } from '../ui';

export default function Store({ code, canEdit, role: r }: any) {
  const db = useDB();
  const c = db.companies[code];
  const tabs = ['Stock & safety stock', 'Requisitions', 'Indents & SCM approval', 'Work orders & GRN', 'Quality certificates', 'LC shipments', 'Stock Out (SRIN)', 'Physical count', ...(code === 'AIL' ? ['Non-Ferrous items'] : []), 'Stock ledger'];
  const [tab, setTab] = useState(canEdit ? tabs[0] : 'Requisitions');
  const [m, setM] = useState<any>(null);
  return (
    <Page title="Store & Inventory" sub="Local Purchase: Requisition → Indent → SCM Approval → Work Order → GRN → Quality Certificate → Stock In · LC: Pre-arrival → Port & delivery → Receiving → Weight verification → Stock In">
      {!canEdit && <div className="viewonly">Your role can raise requisitions for your department and view store records. Store transactions are posted by the Store Manager.</div>}
      <Tabs tabs={tabs} value={tab} onChange={setTab} />
      {tab === 'Stock & safety stock' && <StockTab c={c} canEdit={canEdit} setM={setM} code={code} />}
      {tab === 'Requisitions' && <ReqTab c={c} canEdit={canEdit} setM={setM} r={r} />}
      {tab === 'Indents & SCM approval' && <IndentTab c={c} canEdit={canEdit} setM={setM} r={r} />}
      {tab === 'Work orders & GRN' && <WOTab c={c} canEdit={canEdit} setM={setM} />}
      {tab === 'Quality certificates' && <QCTab c={c} />}
      {tab === 'LC shipments' && <LCTab c={c} canEdit={canEdit} setM={setM} />}
      {tab === 'Stock Out (SRIN)' && <SrinTab c={c} canEdit={canEdit} setM={setM} code={code} />}
      {tab === 'Non-Ferrous items' && <NFTab c={c} canEdit={canEdit} setM={setM} />}
      {tab === 'Physical count' && <CountTab c={c} canEdit={canEdit} setM={setM} />}
      {tab === 'Stock ledger' && <Ledger c={c} />}
      {m}
    </Page>
  );
}

// ---------------- stock ----------------
function StockTab({ c, canEdit, setM, code }: any) {
  const rows = c.items.map((i: any) => { const a = stockOf(c, i.code); return { ...i, a, st: safetyStatus(Math.round(a * 1000) / 1000, i.safety) }; });
  const below = rows.filter((r: any) => r.st !== 'Normal');
  return (
    <>
      <div className="tiles">
        <div className="tile"><div className="tile-l">Items</div><div className="tile-v">{rows.length}</div></div>
        <div className="tile a"><div className="tile-l">Reached safety stock</div><div className="tile-v">{rows.filter((r: any) => r.st === 'Reached Safety Stock').length}</div></div>
        <div className="tile r"><div className="tile-l">Below safety stock</div><div className="tile-v">{rows.filter((r: any) => r.st === 'Below Safety Stock').length}</div><div className="tile-s">{below.map((b: any) => b.name).slice(0, 2).join(', ')}</div></div>
      </div>
      <Card title="Available stock vs safety stock" right={<span className="muted" style={{ fontSize: 12 }}>Available = Opening + Σ Stock In − Σ Stock Out</span>}>
        <table className="t"><thead><tr><th>Item code</th><th>Item name</th><th>Category</th>{code === 'AIL' && <th>Non-Ferrous class</th>}<th>UOM</th><th className="n">Available</th><th className="n">Safety level</th><th className="n">Difference</th><th>Status</th><th /></tr></thead>
          <tbody>{rows.map((i: any) => <tr key={i.code}><td>{i.code}</td><td>{i.name}</td><td>{i.cat}</td>{code === 'AIL' && <td>{i.nf ? `${i.nf.category} · ${i.nf.material}` : '—'}</td>}<td>{i.uom}</td><td className="n"><b>{fmt(i.a, i.uom === 'MT' ? 1 : 0)}</b></td><td className="n">{fmt(i.safety, 0)}</td><td className="n">{fmt(i.a - i.safety, i.uom === 'MT' ? 1 : 0)}</td><td><Badge>{i.st}</Badge></td>
            <td>{canEdit && <Btn className="btn s sm" onClick={() => setM(<SafetyForm item={i} onClose={() => setM(null)} />)}>Set level</Btn>}</td></tr>)}</tbody></table>
      </Card>
    </>
  );
}
function SafetyForm({ item, onClose }: any) {
  const [v, setV] = useState(item.safety);
  const save = () => attempt(() => act('Safety stock level changed', (x) => {
    if (!(num(v) >= 0)) throw new Error('Safety stock level must be 0 or more.');
    const it = x.items.find((i: any) => i.code === item.code); const old = it.safety; it.safety = num(v);
    onClose(); return `${item.name}: safety level ${old} → ${num(v)} ${item.uom}`;
  }), 'Safety stock level saved.');
  return <Modal title={`Safety stock — ${item.name}`} onClose={onClose}><Field label={`Safety stock level (${item.uom})`} req><Inp type="number" value={v} onChange={(e: any) => setV(e.target.value)} /></Field><div className="actions"><Btn kind="s" onClick={onClose}>Cancel</Btn><Btn onClick={save}>Save</Btn></div></Modal>;
}

// ---------------- requisitions ----------------
function ReqTab({ c, canEdit, setM, r }: any) {
  return (
    <Card title="Material requisitions" right={<Btn onClick={() => setM(<ReqForm c={c} onClose={() => setM(null)} />)}>+ New requisition</Btn>}>
      <table className="t"><thead><tr><th>Requisition no.</th><th>Date</th><th>Department</th><th>Requested by</th><th>Items</th><th>Status</th><th /></tr></thead>
        <tbody>{c.requisitions.map((q: any) => <tr key={q.no}><td>{q.no}</td><td>{dmy(q.date)}</td><td>{q.dept}</td><td>{q.by}</td><td>{q.lines.map((l: any) => <div key={l.item}>{itemOf(c, l.item).name} — {l.qty} {itemOf(c, l.item).uom}</div>)}</td><td><Badge>{q.status}</Badge></td>
          <td className="actions-cell">{canEdit && (q.status === 'Approved' || q.status === 'Partly indented' || q.status === 'Partly issued') && <><Btn className="btn p sm" onClick={() => setM(<IndentForm c={c} req={q} onClose={() => setM(null)} />)}>Create indent</Btn><Btn className="btn s sm" onClick={() => setM(<SrinForm c={c} req={q} onClose={() => setM(null)} />)}>Issue from stock</Btn></>}{q.status === 'Pending approval' && <span className="chip">Awaiting Plant Head</span>}</td></tr>)}</tbody></table>
    </Card>
  );
}
function ItemLines({ c, lines, setLines, qtyLabel = 'Required quantity', filter }: any) {
  const items = filter ? c.items.filter(filter) : c.items;
  return (
    <div className="full">
      {lines.map((l: any, i: number) => (
        <div key={i} className="form" style={{ gridTemplateColumns: '2fr 1fr 70px 40px', alignItems: 'end', marginBottom: 6 }}>
          <Field label={i === 0 ? 'Item code / name' : ''} req={i === 0}><Sel aria-label="Item" placeholder="— select item —" options={items.map((it: any) => ({ value: it.code, label: `${it.code} · ${it.name}` }))} value={l.item} onChange={(e: any) => { const n = [...lines]; n[i] = { ...l, item: e.target.value }; setLines(n); }} /></Field>
          <Field label={i === 0 ? qtyLabel : ''} hint={l.item ? `Available ${fmt(stockOf(c, l.item), 1)} ${itemOf(c, l.item).uom}` : ''}><Inp aria-label="Quantity" type="number" value={l.qty} onChange={(e: any) => { const n = [...lines]; n[i] = { ...l, qty: e.target.value }; setLines(n); }} /></Field>
          <Field label={i === 0 ? 'UOM' : ''}><Inp readOnly value={l.item ? itemOf(c, l.item).uom : ''} /></Field>
          <Btn kind="s" className="btn s sm" onClick={() => setLines(lines.filter((_: any, j: number) => j !== i))} disabled={lines.length === 1} aria-label="Remove line">×</Btn>
        </div>
      ))}
      <Btn kind="s" className="btn s sm" onClick={() => setLines([...lines, { item: '', qty: '' }])}>+ Add line</Btn>
    </div>
  );
}
const validLines = (lines: any[]) => {
  const ls = lines.filter((l) => l.item);
  if (!ls.length) throw new Error('Add at least one item line.');
  ls.forEach((l) => { if (!(num(l.qty) > 0)) throw new Error('Every quantity must be greater than 0.'); });
  return ls.map((l) => ({ item: l.item, qty: num(l.qty) }));
};
function ReqForm({ c, onClose }: any) {
  const [dept, setDept] = useState(c.departments[0]);
  const [by, setBy] = useState(user().name);
  const [lines, setLines] = useState<any>([{ item: '', qty: '' }]);
  const save = () => attempt(() => act('Requisition created', (x) => {
    const ls = validLines(lines);
    const no = nextNo(x, CO(), 'REQ');
    const self = role() === 'Plant Head';
    x.requisitions.unshift({ no, dept, by, date: todayISO(), lines: ls, status: self ? 'Approved' : 'Pending approval' });
    if (!self) raiseApproval(x, { type: 'Requisition', ref: no, title: `${dept}: ${ls.map((l: any) => `${itemOf(x, l.item).name} — ${l.qty} ${itemOf(x, l.item).uom}`).join('; ')}`, chain: ['Plant Head'], onApprove: { kind: 'req', no } });
    onClose(); return `Requisition ${no} (${dept}) with ${ls.length} line(s)${self ? ' (approved by raiser authority)' : ' sent for approval'}`;
  }), 'Requisition submitted for Plant Head approval.');
  return (
    <Modal title="Departmental requisition" onClose={onClose} wide>
      <div className="form">
        <Field label="Company"><Inp readOnly value={window.location.pathname.split('/')[1].toUpperCase()} /></Field>
        <Field label="Requisition date"><Inp readOnly value={todayISO()} /></Field>
        <Field label="Department" req><Sel options={c.departments} value={dept} onChange={(e: any) => setDept(e.target.value)} /></Field>
        <Field label="Requested by" req><Inp value={by} onChange={(e: any) => setBy(e.target.value)} /></Field>
        <ItemLines c={c} lines={lines} setLines={setLines} />
      </div>
      <div className="actions"><Btn kind="s" onClick={onClose}>Cancel</Btn><Btn onClick={save}>Submit requisition</Btn></div>
    </Modal>
  );
}
const CO = () => window.location.pathname.split('/')[1].toUpperCase();

// ---------------- indents ----------------
function IndentForm({ c, req, onClose }: any) {
  const [lines, setLines] = useState<any>(req.lines.map((l: any) => ({ item: l.item, qty: l.qty - (l.indented || 0) })));
  const save = () => attempt(() => act('Indent created', (x) => {
    const q = x.requisitions.find((y: any) => y.no === req.no);
    const ls = lines.map((l: any, i: number) => { const open = q.lines[i].qty - (q.lines[i].indented || 0); const v = num(l.qty); if (!(v > 0) || v > open) throw new Error(`Indent quantity for ${itemOf(x, l.item).name} must be > 0 and ≤ open requisition quantity (${open}).`); return { item: l.item, qty: v }; });
    ls.forEach((l: any, i: number) => (q.lines[i].indented = (q.lines[i].indented || 0) + l.qty));
    q.status = q.lines.every((l: any) => (l.indented || 0) >= l.qty) ? 'Indented' : 'Partly indented';
    const no = nextNo(x, CO(), 'IND');
    x.indents.unshift({ no, req: req.no, date: todayISO(), lines: ls, status: 'Pending SCM', approvals: [] });
    onClose(); return `Indent ${no} from ${req.no} submitted to SCM approval`;
  }), 'Indent created and submitted to SCM approval.');
  return (
    <Modal title={`Create indent from ${req.no}`} onClose={onClose}>
      <table className="t"><thead><tr><th>Item</th><th className="n">Open req. qty</th><th>Indent quantity</th></tr></thead>
        <tbody>{lines.map((l: any, i: number) => <tr key={i}><td>{itemOf(c, l.item).name}</td><td className="n">{req.lines[i].qty - (req.lines[i].indented || 0)}</td><td><Inp aria-label="Indent quantity" type="number" value={l.qty} onChange={(e: any) => { const n = [...lines]; n[i] = { ...l, qty: e.target.value }; setLines(n); }} /></td></tr>)}</tbody></table>
      <div className="actions"><Btn kind="s" onClick={onClose}>Cancel</Btn><Btn onClick={save}>Create indent</Btn></div>
    </Modal>
  );
}
function IndentTab({ c, canEdit, setM, r }: any) {
  const canDecide = canEdit || r === 'Plant Head';
  return (
    <Card title="Indents and SCM approval">
      <table className="t"><thead><tr><th>Indent no.</th><th>Requisition</th><th>Date</th><th>Items</th><th>Approval record</th><th>Status</th><th /></tr></thead>
        <tbody>{c.indents.map((d: any) => <tr key={d.no}><td>{d.no}</td><td>{d.req}</td><td>{dmy(d.date)}</td><td>{d.lines.map((l: any) => <div key={l.item}>{itemOf(c, l.item).name} — {l.qty} {itemOf(c, l.item).uom}</div>)}</td>
          <td style={{ fontSize: 12 }}>{d.approvals.map((a: any, i: number) => <div key={i}>{a.status} by {a.by} · {dmy(a.date)}{a.remarks ? ` — ${a.remarks}` : ''}</div>)}</td><td><Badge>{d.status}</Badge></td>
          <td style={{ whiteSpace: 'nowrap' }}>{canDecide && d.status === 'Pending SCM' && <Btn className="btn p sm" onClick={() => setM(<ScmForm d={d} onClose={() => setM(null)} />)}>Record SCM decision</Btn>}
            {canEdit && d.status === 'Approved' && !c.workOrders.some((w: any) => w.indent === d.no) && <Btn className="btn s sm" onClick={() => setM(<WOForm c={c} d={d} onClose={() => setM(null)} />)}>Create work order</Btn>}</td></tr>)}</tbody></table>
    </Card>
  );
}
function ScmForm({ d, onClose }: any) {
  const [f, setF] = useState<any>({ authority: 'SCM Head Office signatory', status: 'Approved', remarks: '' });
  const save = () => attempt(() => act('SCM decision recorded', (x) => {
    if (f.status !== 'Approved' && !f.remarks.trim()) throw new Error('Remarks are mandatory when rejecting or returning an indent.');
    const ind = x.indents.find((y: any) => y.no === d.no);
    ind.approvals.push({ by: `${f.authority} (recorded by ${user().name})`, status: f.status, date: todayISO(), remarks: f.remarks });
    ind.status = f.status;
    onClose(); return `Indent ${d.no}: ${f.status}`;
  }), 'SCM decision recorded.');
  return (
    <Modal title={`SCM approval — ${d.no}`} onClose={onClose}>
      <div className="form">
        <Field label="Approval authority" req><Inp value={f.authority} onChange={(e: any) => setF({ ...f, authority: e.target.value })} /></Field>
        <Field label="Approval status" req><Sel options={['Approved', 'Rejected', 'Returned']} value={f.status} onChange={(e: any) => setF({ ...f, status: e.target.value })} /></Field>
        <Field label="Approval date"><Inp readOnly value={todayISO()} /></Field>
        <Field label="Approval remarks" req={f.status !== 'Approved'}><Inp value={f.remarks} onChange={(e: any) => setF({ ...f, remarks: e.target.value })} /></Field>
      </div>
      <div className="actions"><Btn kind="s" onClick={onClose}>Cancel</Btn><Btn onClick={save}>Save decision</Btn></div>
    </Modal>
  );
}

// ---------------- work orders & GRN ----------------
function WOForm({ c, d, onClose }: any) {
  const [f, setF] = useState<any>({ no: '', supplier: '', lines: d.lines.map((l: any) => ({ ...l })) });
  const save = () => attempt(() => act('Work order recorded', (x) => {
    if (!f.no.trim() || !f.supplier.trim()) throw new Error('Work order number and supplier are required.');
    if (x.workOrders.some((w: any) => w.no === f.no)) throw new Error(`Work order ${f.no} already exists.`);
    const ls = f.lines.map((l: any, i: number) => { const v = num(l.qty); if (!(v > 0) || v > d.lines[i].qty) throw new Error(`Ordered quantity must be > 0 and ≤ approved indent quantity (${d.lines[i].qty}).`); return { item: l.item, qty: v, received: 0 }; });
    x.workOrders.unshift({ no: f.no, indent: d.no, supplier: f.supplier, date: todayISO(), lines: ls, status: 'Open' });
    onClose(); return `Work order ${f.no} (${f.supplier}) against ${d.no}`;
  }), 'Final work order recorded.');
  return (
    <Modal title={`Final work order — ${d.no}`} onClose={onClose}>
      <div className="form">
        <Field label="Work order number" req><Inp value={f.no} onChange={(e: any) => setF({ ...f, no: e.target.value })} placeholder="e.g. 26/712" /></Field>
        <Field label="Supplier" req><Inp value={f.supplier} onChange={(e: any) => setF({ ...f, supplier: e.target.value })} /></Field>
      </div>
      <table className="t" style={{ marginTop: 10 }}><thead><tr><th>Item</th><th className="n">Approved</th><th>Ordered quantity</th></tr></thead>
        <tbody>{f.lines.map((l: any, i: number) => <tr key={i}><td>{itemOf(c, l.item).name}</td><td className="n">{d.lines[i].qty}</td><td><Inp type="number" value={l.qty} onChange={(e: any) => { const n = [...f.lines]; n[i] = { ...l, qty: e.target.value }; setF({ ...f, lines: n }); }} /></td></tr>)}</tbody></table>
      <div className="actions"><Btn kind="s" onClick={onClose}>Cancel</Btn><Btn onClick={save}>Save work order</Btn></div>
    </Modal>
  );
}
function WOTab({ c, canEdit, setM }: any) {
  return (
    <div className="grid">
      <Card title="Final work orders">
        <table className="t"><thead><tr><th>WO no.</th><th>Indent</th><th>Supplier</th><th>Date</th><th>Item</th><th className="n">Ordered</th><th className="n">Received</th><th className="n">Balance</th><th>Status</th><th /></tr></thead>
          <tbody>{c.workOrders.map((w: any) => w.lines.map((l: any, i: number) => <tr key={w.no + i}><td>{i === 0 && w.no}</td><td>{i === 0 && w.indent}</td><td>{i === 0 && w.supplier}</td><td>{i === 0 && dmy(w.date)}</td><td>{itemOf(c, l.item).name}</td><td className="n">{l.qty}</td><td className="n">{l.received}</td><td className="n">{l.qty - l.received}</td><td>{i === 0 && <Badge>{w.status}</Badge>}</td>
            <td>{i === 0 && canEdit && w.status !== 'Closed' && <Btn className="btn p sm" onClick={() => setM(<GRNForm c={c} w={w} onClose={() => setM(null)} />)}>Receive (GRN)</Btn>}</td></tr>))}</tbody></table>
      </Card>
      <Card title="Goods Received Notes">
        <table className="t"><thead><tr><th>GRN no.</th><th>Work order</th><th>Date</th><th>Supplier challan</th><th>Items (received)</th><th>Remarks</th><th>Quality certificate</th></tr></thead>
          <tbody>{c.grns.map((g: any) => <tr key={g.no}><td>{g.no}</td><td>{g.wo}</td><td>{dmy(g.date)}</td><td>{g.challan}</td><td>{g.lines.map((l: any) => <div key={l.item}>{itemOf(c, l.item).name}: {l.received} {itemOf(c, l.item).uom}</div>)}</td><td>{g.remarks}</td><td><Badge>{(c.qcerts.find((q: any) => q.grn === g.no) || {}).status || '—'}</Badge></td></tr>)}</tbody></table>
        {c.grns.length === 0 && <div className="empty">No GRNs yet. Receive goods against an open work order.</div>}
      </Card>
    </div>
  );
}
function GRNForm({ c, w, onClose }: any) {
  const [f, setF] = useState<any>({ challan: '', remarks: '', trip: '', lines: w.lines.map((l: any) => ({ item: l.item, received: '' })) });
  const inbound = c.trips.filter((t: any) => t.direction === 'In' && !t.receiptRef && t.stage !== 'Entry');
  const save = () => attempt(() => act('GRN created', (x) => {
    if (!f.challan.trim()) throw new Error('Supplier challan reference is required.');
    const wo = x.workOrders.find((y: any) => y.no === w.no);
    const ls = f.lines.map((l: any, i: number) => {
      const v = num(l.received); const bal = wo.lines[i].qty - wo.lines[i].received;
      if (!(v >= 0)) throw new Error('Received quantity must be 0 or more.');
      if (v > bal * 1.05) throw new Error(`Over-receipt: ${v} exceeds the work-order balance ${bal} by more than 5%. An approved variance is required.`);
      return { item: l.item, ordered: wo.lines[i].qty, received: v, over: v > bal };
    });
    if (ls.every((l: any) => l.received === 0)) throw new Error('Enter at least one received quantity.');
    ls.forEach((l: any, i: number) => (wo.lines[i].received += l.received));
    wo.status = wo.lines.every((l: any) => l.received >= l.qty) ? 'Closed' : 'Partly received';
    const no = nextNo(x, CO(), 'GRN');
    x.grns.unshift({ no, wo: w.no, date: todayISO(), challan: f.challan, remarks: f.remarks, trip: f.trip || null, lines: ls.filter((l: any) => l.received > 0) });
    if (f.trip) x.trips.find((t: any) => t.id === f.trip).receiptRef = no;
    const qc = nextNo(x, CO(), 'QC');
    x.qcerts.unshift({ no: qc, grn: no, lines: ls.filter((l: any) => l.received > 0), status: 'Pending', info: '' });
    raiseApproval(x, { type: 'Quality certificate', ref: qc, title: `Quality of GRN ${no} (${w.supplier})`, chain: ['Lab & QC Manager', 'Plant Head'], onApprove: { kind: 'qcert', no: qc } });
    onClose(); return `GRN ${no} against WO ${w.no}; quality certificate ${qc} routed for approval`;
  }), 'GRN created. Quality certificate routed to Lab & QC Manager → Plant Head.');
  return (
    <Modal title={`Goods receiving — WO ${w.no}`} onClose={onClose}>
      <div className="form">
        <Field label="Supplier challan / invoice ref." req><Inp value={f.challan} onChange={(e: any) => setF({ ...f, challan: e.target.value })} /></Field>
        <Field label="Receiving date"><Inp readOnly value={todayISO()} /></Field>
        <Field label="Receiving remarks"><Inp className="inp" value={f.remarks} onChange={(e: any) => setF({ ...f, remarks: e.target.value })} /></Field>
        <Field label="Delivery vehicle (gate token)" hint="Links the receipt so the vehicle can leave"><Sel placeholder="— not linked —" options={inbound.map((t: any) => ({ value: t.id, label: `${t.vehicle} · ${t.token} · ${t.party}` }))} value={f.trip} onChange={(e: any) => setF({ ...f, trip: e.target.value })} /></Field>
      </div>
      <table className="t" style={{ marginTop: 10 }}><thead><tr><th>Item</th><th className="n">Ordered</th><th className="n">Balance</th><th>Actual received</th></tr></thead>
        <tbody>{f.lines.map((l: any, i: number) => <tr key={i}><td>{itemOf(c, l.item).name}</td><td className="n">{w.lines[i].qty}</td><td className="n">{w.lines[i].qty - w.lines[i].received}</td><td><Inp aria-label="Received" type="number" value={l.received} onChange={(e: any) => { const n = [...f.lines]; n[i] = { ...l, received: e.target.value }; setF({ ...f, lines: n }); }} /></td></tr>)}</tbody></table>
      <div className="actions"><Btn kind="s" onClick={onClose}>Cancel</Btn><Btn onClick={save}>Create GRN</Btn></div>
    </Modal>
  );
}
function QCTab({ c }: any) {
  return (
    <Card title="Quality certificates (approval chain: Lab & QC Manager → Plant Head; decisions in Approvals)">
      <table className="t"><thead><tr><th>Certificate</th><th>GRN</th><th>Items</th><th>Quality information</th><th>Status</th></tr></thead>
        <tbody>{c.qcerts.map((q: any) => <tr key={q.no}><td>{q.no}</td><td>{q.grn}</td><td>{q.lines.map((l: any) => <div key={l.item}>{itemOf(c, l.item).name}: {l.received}</div>)}</td><td>{q.info || '—'}</td><td><Badge>{q.status}</Badge></td></tr>)}</tbody></table>
      {c.qcerts.length === 0 && <div className="empty">No certificates yet.</div>}
    </Card>
  );
}

// ---------------- LC ----------------
function LCTab({ c, canEdit, setM }: any) {
  return (
    <div className="grid">
      {canEdit && <div><Btn onClick={() => setM(<LCForm c={c} onClose={() => setM(null)} />)}>+ Pre-arrival shipment information</Btn></div>}
      {c.lcShipments.map((s: any) => {
        const recv = s.deliveries.reduce((a: number, d: any) => a + (d.received || 0), 0);
        const wt = s.deliveries.reduce((a: number, d: any) => a + (d.weight || 0), 0);
        return (
          <Card key={s.ref} title={`${s.ref} · ${itemOf(c, s.item).name} · ${s.vessel}`} right={<Badge>{s.stage}</Badge>}>
            <div className="kpi-row"><div>Ship captain<b>{s.captain}</b></div><div>Expected tonnage<b>{fmt(s.expectedMT, 0)} MT</b></div><div>Received (count)<b>{fmt(recv, 1)} MT</b></div><div>Verified weight<b>{fmt(wt, 1)} MT</b></div><div>Outstanding<b>{fmt(s.expectedMT - wt, 1)} MT</b></div></div>
            <p className="muted" style={{ marginTop: 0, fontSize: 13 }}>{s.details}</p>
            <table className="t"><thead><tr><th>Lighter / delivery</th><th>Port unloading</th><th className="n">Expected</th><th className="n">Actual received</th><th className="n">Qty diff</th><th className="n">Measured weight</th><th className="n">Weight diff</th><th>Stock In</th><th /></tr></thead>
              <tbody>{s.deliveries.map((d: any) => <tr key={d.id}><td>{d.lighter}</td><td>{d.port}</td><td className="n">{fmt(d.expected, 1)}</td><td className="n">{d.received != null ? fmt(d.received, 1) : '—'}</td><td className="n">{d.received != null ? fmt(d.received - d.expected, 1) : '—'}</td><td className="n">{d.weight != null ? fmt(d.weight, 1) : '—'}</td><td className="n">{d.weight != null ? fmt(d.weight - d.expected, 1) : '—'}</td>
                <td>{d.stocked ? <Badge tone="g">Stocked</Badge> : <Badge tone="a">Pending</Badge>}</td><td>{canEdit && !d.stocked && <Btn className="btn p sm" onClick={() => setM(<VerifyForm s={s} d={d} c={c} onClose={() => setM(null)} />)}>Receive & verify</Btn>}</td></tr>)}</tbody></table>
            {canEdit && <div style={{ marginTop: 8 }}><Btn kind="s" className="btn s sm" onClick={() => setM(<DeliveryForm s={s} onClose={() => setM(null)} />)}>+ Port unloading / internal delivery</Btn></div>}
          </Card>
        );
      })}
    </div>
  );
}
function LCForm({ c, onClose }: any) {
  const [f, setF] = useState<any>({ ref: '', item: c.items[0].code, captain: '', vessel: '', expectedMT: '', details: '' });
  const s = (k: string) => (e: any) => setF({ ...f, [k]: e.target.value });
  const save = () => attempt(() => act('LC shipment pre-arrival', (x) => {
    if (!f.ref || !f.vessel || !f.captain) throw new Error('Shipment reference, mother vessel and ship captain are required.');
    if (!(num(f.expectedMT) > 0)) throw new Error('Expected tonnage must be greater than 0.');
    if (x.lcShipments.some((y: any) => y.ref === f.ref)) throw new Error('Shipment reference already exists.');
    x.lcShipments.unshift({ ref: f.ref, item: f.item, captain: f.captain, vessel: f.vessel, expectedMT: num(f.expectedMT), details: f.details, stage: 'Expected', deliveries: [] });
    onClose(); return `LC shipment ${f.ref} expected: ${f.expectedMT} MT on ${f.vessel}`;
  }), 'Expected shipment recorded.');
  return (
    <Modal title="Pre-arrival shipment information (Commercial Team)" onClose={onClose}>
      <div className="form">
        <Field label="Shipment reference (LC no.)" req><Inp value={f.ref} onChange={s('ref')} /></Field>
        <Field label="Company"><Inp readOnly value={CO()} /></Field>
        <Field label="Expected item" req><Sel options={c.items.map((i: any) => ({ value: i.code, label: i.name }))} value={f.item} onChange={s('item')} /></Field>
        <Field label="Expected tonnage (MT)" req><Inp type="number" value={f.expectedMT} onChange={s('expectedMT')} /></Field>
        <Field label="Mother vessel name" req><Inp value={f.vessel} onChange={s('vessel')} /></Field>
        <Field label="Ship captain name" req><Inp value={f.captain} onChange={s('captain')} /></Field>
        <Field label="Shipment details"><Inp value={f.details} onChange={s('details')} /></Field>
      </div>
      <div className="actions"><Btn kind="s" onClick={onClose}>Cancel</Btn><Btn onClick={save}>Save</Btn></div>
    </Modal>
  );
}
function DeliveryForm({ s, onClose }: any) {
  const [f, setF] = useState<any>({ lighter: '', port: 'Chattogram outer anchorage', expected: '' });
  const save = () => attempt(() => act('LC delivery recorded', (x) => {
    if (!f.lighter || !(num(f.expected) > 0)) throw new Error('Lighter / truck and expected quantity are required.');
    const sh = x.lcShipments.find((y: any) => y.ref === s.ref);
    sh.deliveries.push({ id: 'L' + Date.now(), lighter: f.lighter, port: f.port, expected: num(f.expected), received: null, weight: null, date: null, stocked: false });
    sh.stage = 'Unloading';
    onClose(); return `${s.ref}: internal delivery ${f.lighter} (${f.expected} MT) dispatched to factory`;
  }), 'Unloaded shipment / factory delivery recorded.');
  return (
    <Modal title={`Port unloading & internal delivery — ${s.ref}`} onClose={onClose}>
      <div className="form">
        <Field label="Lighter vessel / truck" req><Inp value={f.lighter} onChange={(e: any) => setF({ ...f, lighter: e.target.value })} /></Field>
        <Field label="Port unloading details" req><Inp value={f.port} onChange={(e: any) => setF({ ...f, port: e.target.value })} /></Field>
        <Field label="Expected quantity (MT)" req><Inp type="number" value={f.expected} onChange={(e: any) => setF({ ...f, expected: e.target.value })} /></Field>
      </div>
      <div className="actions"><Btn kind="s" onClick={onClose}>Cancel</Btn><Btn onClick={save}>Save</Btn></div>
    </Modal>
  );
}
function VerifyForm({ s, d, c, onClose }: any) {
  const [f, setF] = useState<any>({ received: '', weight: '', reason: '', trip: '' });
  const qd = num(f.received) - d.expected, wd = num(f.weight) - d.expected;
  const inbound = c.trips.filter((t: any) => t.direction === 'In' && t.tare != null && t.gross != null && !t.receiptRef);
  const pickTrip = (id: string) => { const t = inbound.find((y: any) => y.id === id); setF({ ...f, trip: id, weight: t ? String(t.netMT) : f.weight, received: t && !f.received ? String(t.netMT) : f.received }); };
  const save = () => attempt(() => act('LC receipt verified', (x) => {
    const r = num(f.received), w = num(f.weight);
    if (!(r > 0) || !(w > 0)) throw new Error('Actual received quantity and measured weight are required.');
    if (Math.abs(w - d.expected) / d.expected > 0.005 && !f.reason.trim()) throw new Error('Weight difference exceeds 0.5% tolerance — a reason is required.');
    const sh = x.lcShipments.find((y: any) => y.ref === s.ref); const dl = sh.deliveries.find((y: any) => y.id === d.id);
    Object.assign(dl, { received: r, weight: w, date: todayISO(), stocked: true, reason: f.reason, trip: f.trip || null });
    if (f.trip) { const tr = x.trips.find((y: any) => y.id === f.trip); tr.receiptRef = `${s.ref} / ${d.lighter}`; }
    stockIn(x, sh.item, w, `${s.ref} / ${d.lighter} (verified weight)`);
    const tot = sh.deliveries.reduce((a: number, y: any) => a + (y.weight || 0), 0);
    sh.stage = tot >= sh.expectedMT * 0.995 ? 'Completed' : 'Unloading';
    onClose(); return `${s.ref} / ${d.lighter}: received ${r} MT, verified ${w} MT → Stock In`;
  }), 'Receipt verified and posted to Stock In at the verified weight.');
  return (
    <Modal title={`Factory receiving & weight verification — ${d.lighter}`} onClose={onClose}>
      <div className="form">
        <Field label="Item"><Inp readOnly value={itemOf(c, s.item).name} /></Field>
        <Field label="Expected quantity / weight (MT)"><Inp readOnly value={d.expected} /></Field>
        <Field label="Actual received quantity (MT)" req hint={f.received ? `Quantity difference ${fmt(qd, 2)} MT` : ''}><Inp type="number" value={f.received} onChange={(e: any) => setF({ ...f, received: e.target.value })} /></Field>
        <Field label="Actual measured weight (MT)" req hint={f.weight ? `Weight difference ${fmt(wd, 2)} MT (${fmt((wd / d.expected) * 100, 2)}%)` : 'Σ weighbridge net weights'}><Inp type="number" value={f.weight} onChange={(e: any) => setF({ ...f, weight: e.target.value })} /></Field>
        <Field label="Weighbridge ticket (inbound vehicle)" hint={inbound.length ? 'Fills the measured weight from the net weighment' : 'No unlinked inbound weighments'}><Sel placeholder="— not weighed on site —" options={inbound.map((t: any) => ({ value: t.id, label: `${t.vehicle} · ${t.token} · net ${fmt(t.netMT, 3)} t` }))} value={f.trip} onChange={(e: any) => pickTrip(e.target.value)} /></Field>
        <Field label="Difference reason"><Inp value={f.reason} onChange={(e: any) => setF({ ...f, reason: e.target.value })} /></Field>
      </div>
      <div className="actions"><Btn kind="s" onClick={onClose}>Cancel</Btn><Btn onClick={save}>Verify & Stock In</Btn></div>
    </Modal>
  );
}

// ---------------- SRIN ----------------
function SrinTab({ c, canEdit, setM, code }: any) {
  return (
    <Card title="Store Requisition and Issue Notes" right={canEdit && <Btn onClick={() => setM(<SrinForm c={c} onClose={() => setM(null)} />)}>+ Issue materials (SRIN)</Btn>}>
      <table className="t"><thead><tr><th>SRIN Sl. No.</th><th>Date</th><th>Department</th><th>Items (required / issued)</th><th /></tr></thead>
        <tbody>{c.srins.map((s: any) => <tr key={s.no}><td>{s.no}</td><td>{dmy(s.date)}</td><td>{s.dept}</td><td>{s.lines.map((l: any) => <div key={l.item}>{itemOf(c, l.item).name}: {l.req} / {l.issued} {itemOf(c, l.item).uom}</div>)}</td>
          <td><Btn className="btn s sm" onClick={() => setM(<SrinPrint c={c} s={s} code={code} onClose={() => setM(null)} />)}>View / print</Btn></td></tr>)}</tbody></table>
    </Card>
  );
}
function SrinForm({ c, onClose, req }: any) {
  const approved = c.requisitions.filter((q: any) => q.status === 'Approved' || q.status === 'Partly issued');
  const [reqNo, setReqNo] = useState(req?.no || '');
  const fromReq = (no: string) => { const q = c.requisitions.find((y: any) => y.no === no); return q ? q.lines.map((l: any) => ({ item: l.item, qty: l.qty - (l.issued || 0), issued: '' })) : [{ item: '', qty: '', issued: '' }]; };
  const [dept, setDept] = useState(req?.dept || c.departments[0]);
  const [section, setSection] = useState('');
  const [receiver, setReceiver] = useState('');
  const [lines, setLines] = useState<any>(req ? fromReq(req.no) : [{ item: '', qty: '', issued: '' }]);
  const chooseReq = (no: string) => { setReqNo(no); const q = c.requisitions.find((y: any) => y.no === no); if (q) { setDept(q.dept); setLines(fromReq(no)); } else setLines([{ item: '', qty: '', issued: '' }]); };
  const save = () => attempt(() => act('Stock Out (SRIN)', (x) => {
    const ls = lines.filter((l: any) => l.item).map((l: any) => { const req = num(l.qty), iss = num(l.issued === '' ? l.qty : l.issued); if (!(req > 0) || !(iss > 0)) throw new Error('Required and issued quantities must be greater than 0.'); if (iss > req) throw new Error('Issued quantity cannot exceed the required quantity.'); return { item: l.item, req, issued: iss, section, remarks: receiver }; });
    if (!ls.length) throw new Error('Add at least one item.');
    if (!receiver.trim()) throw new Error('Received by is required.');
    const no = String(20528 + x.srins.length);
    ls.forEach((l: any) => stockOut(x, l.item, l.issued, `SRIN ${no}${reqNo ? ` / ${reqNo}` : ''}`));
    if (reqNo) {
      const q = x.requisitions.find((y: any) => y.no === reqNo);
      ls.forEach((l: any) => { const rl = q.lines.find((y: any) => y.item === l.item); if (!rl) throw new Error(`${itemOf(x, l.item).name} is not on requisition ${reqNo}.`); if ((rl.issued || 0) + l.issued > rl.qty) throw new Error(`Issue exceeds the requisition quantity for ${itemOf(x, l.item).name}.`); rl.issued = (rl.issued || 0) + l.issued; });
      q.status = q.lines.every((y: any) => (y.issued || 0) >= y.qty) ? 'Issued' : 'Partly issued';
    }
    x.srins.unshift({ no, dept, req: reqNo || null, date: todayISO(), lines: ls, signoff: { prepared: user().name, authorized: reqNo ? 'Plant Head (requisition)' : 'Plant Head', issued: user().name, received: receiver, kardex: user().name } });
    onClose(); return `SRIN ${no} issued to ${dept} (${ls.length} line(s))`;
  }), 'Materials issued. Stock reduced and Kardex balance updated.');
  return (
    <Modal title="Store Requisition and Issue Note" onClose={onClose} wide>
      <div className="form">
        <Field label="Against requisition" hint="Approved requisitions only; quantities default to the open balance"><Sel placeholder="— direct issue —" options={approved.map((q: any) => ({ value: q.no, label: `${q.no} · ${q.dept}` }))} value={reqNo} onChange={(e: any) => chooseReq(e.target.value)} /></Field>
        <Field label="Department" req><Sel options={c.departments} value={dept} onChange={(e: any) => setDept(e.target.value)} disabled={!!reqNo} /></Field>
        <Field label="User section"><Inp value={section} onChange={(e: any) => setSection(e.target.value)} /></Field>
        <Field label="Received by" req><Inp value={receiver} onChange={(e: any) => setReceiver(e.target.value)} /></Field>
        <Field label="Issue date"><Inp readOnly value={todayISO()} /></Field>
        <div className="full">
          {lines.map((l: any, i: number) => (
            <div key={i} className="form" style={{ gridTemplateColumns: '2fr 1fr 1fr 40px', alignItems: 'end', marginBottom: 6 }}>
              <Field label={i === 0 ? 'Description of materials' : ''}><Sel aria-label="Item" placeholder="— select item —" options={c.items.map((it: any) => ({ value: it.code, label: `${it.code} · ${it.name}` }))} value={l.item} onChange={(e: any) => { const n = [...lines]; n[i] = { ...l, item: e.target.value }; setLines(n); }} /></Field>
              <Field label={i === 0 ? 'Quantity required' : ''} hint={l.item ? `Kardex ${fmt(stockOf(c, l.item), 1)} ${itemOf(c, l.item).uom}` : ''}><Inp aria-label="Required" type="number" value={l.qty} onChange={(e: any) => { const n = [...lines]; n[i] = { ...l, qty: e.target.value }; setLines(n); }} /></Field>
              <Field label={i === 0 ? 'Quantity issued' : ''}><Inp aria-label="Issued" type="number" value={l.issued} placeholder="= required" onChange={(e: any) => { const n = [...lines]; n[i] = { ...l, issued: e.target.value }; setLines(n); }} /></Field>
              <Btn kind="s" className="btn s sm" onClick={() => setLines(lines.filter((_: any, j: number) => j !== i))} disabled={lines.length === 1}>×</Btn>
            </div>))}
          <Btn kind="s" className="btn s sm" onClick={() => setLines([...lines, { item: '', qty: '', issued: '' }])}>+ Add line</Btn>
        </div>
      </div>
      <div className="actions"><Btn kind="s" onClick={onClose}>Cancel</Btn><Btn onClick={save}>Authorize & issue</Btn></div>
    </Modal>
  );
}
const words = (n: number) => { const a = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'], t = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
  const w = (x: number): string => x < 20 ? a[x] : x < 100 ? t[Math.floor(x / 10)] + (x % 10 ? ' ' + a[x % 10] : '') : x < 1000 ? a[Math.floor(x / 100)] + ' Hundred' + (x % 100 ? ' ' + w(x % 100) : '') : x < 100000 ? w(Math.floor(x / 1000)) + ' Thousand' + (x % 1000 ? ' ' + w(x % 1000) : '') : w(Math.floor(x / 100000)) + ' Lakh' + (x % 100000 ? ' ' + w(x % 100000) : '');
  return n ? w(Math.round(n)) : 'Zero'; };
function SrinPrint({ c, s, code, onClose }: any) {
  const total = s.lines.reduce((a: number, l: any) => a + l.issued, 0);
  return (
    <Modal title={`SRIN ${s.no}`} onClose={onClose} wide>
      <div className="print-doc">
        <h2>{code === 'ACL' ? 'Anwar Cement Ltd.' : 'Anwar Ispat Ltd.'}</h2>
        <div className="sub">{code === 'ACL' ? 'Tataitola, B.K Royapara, Gazaria, Munshigonj.' : 'Kunia Pachor, Targach, Gazipur.'}</div>
        <div className="sub"><b><u>STORE REQUISITION AND ISSUE NOTE</u></b></div>
        <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 10, fontSize: 13 }}><span>Sl. No. <b>{s.no}</b> · Dept: <b>{s.dept}</b></span><span>Date: <b>{dmy(s.date)}</b></span></div>
        <table><thead><tr><th>Sl.</th><th>Description of Materials</th><th>Unit</th><th>Required</th><th>Issued</th><th>Book Page #</th><th>User Section</th><th>Kardex Balance After Issued</th><th>Bin Stock</th><th>Remarks</th></tr></thead>
          <tbody>{s.lines.map((l: any, i: number) => <tr key={i}><td>{i + 1}</td><td>{itemOf(c, l.item).name}</td><td>{itemOf(c, l.item).uom}</td><td>{l.req}</td><td>{l.issued}</td><td></td><td>{l.section}</td><td>{fmt(stockOf(c, l.item), 0)}</td><td>{fmt(stockOf(c, l.item), 0)}</td><td>{l.remarks}</td></tr>)}
            <tr><td colSpan={4} style={{ textAlign: 'right' }}>Total</td><td><b>{total}</b></td><td colSpan={5}>({words(total)} only)</td></tr></tbody></table>
        <div className="sig"><span>Prepared By<br />{s.signoff.prepared}</span><span>Authorized By<br />{s.signoff.authorized}</span><span>Issued By<br />{s.signoff.issued}</span><span>Received By<br />{s.signoff.received}</span><span>Kardex Posted By<br />{s.signoff.kardex}</span></div>
      </div>
      <div className="actions"><Btn kind="s" onClick={() => window.print()}>Print</Btn></div>
    </Modal>
  );
}

// ---------------- Non-Ferrous (AIL) ----------------
function NFTab({ c, canEdit, setM }: any) {
  const nf = c.items.filter((i: any) => i.nf);
  return (
    <Card title="Non-Ferrous item classification (Anwar Ispat Ltd. only)" right={canEdit && <Btn onClick={() => setM(<NFForm c={c} onClose={() => setM(null)} />)}>+ Classify item</Btn>}>
      <table className="t"><thead><tr><th>Non-Ferrous category</th><th>Item code</th><th>Item name</th><th>Material type</th><th>UOM</th><th className="n">Available</th></tr></thead>
        <tbody>{nf.map((i: any) => <tr key={i.code}><td>{i.nf.category}</td><td>{i.code}</td><td>{i.name}</td><td>{i.nf.material}</td><td>{i.uom}</td><td className="n">{fmt(stockOf(c, i.code), 2)}</td></tr>)}</tbody></table>
    </Card>
  );
}
function NFForm({ c, onClose }: any) {
  const [f, setF] = useState<any>({ mode: 'new', code: '', name: '', uom: 'MT', category: c.nfCategories[0], material: '' });
  const s = (k: string) => (e: any) => setF({ ...f, [k]: e.target.value });
  const save = () => attempt(() => act('Non-Ferrous classification', (x) => {
    if (!f.code || !f.name || !f.material) throw new Error('Item code, item name and material type are required.');
    if (x.items.some((i: any) => i.code === f.code)) throw new Error('Item code already exists.');
    x.items.push({ code: f.code, name: f.name, uom: f.uom, cat: 'Non-Ferrous', safety: 0, nf: { category: f.category, material: f.material } });
    onClose(); return `Item ${f.code} classified as ${f.category} / ${f.material}`;
  }), 'Non-Ferrous item classified.');
  return (
    <Modal title="Classify Non-Ferrous item" onClose={onClose}>
      <div className="form">
        <Field label="Company"><Inp readOnly value="AIL" /></Field>
        <Field label="Non-Ferrous item category" req><Sel options={c.nfCategories} value={f.category} onChange={s('category')} /></Field>
        <Field label="Item code" req><Inp value={f.code} onChange={s('code')} /></Field>
        <Field label="Item name" req><Inp value={f.name} onChange={s('name')} /></Field>
        <Field label="Material type" req><Inp value={f.material} onChange={s('material')} /></Field>
        <Field label="UOM" req><Sel options={['MT', 'kg']} value={f.uom} onChange={s('uom')} /></Field>
      </div>
      <div className="actions"><Btn kind="s" onClick={onClose}>Cancel</Btn><Btn onClick={save}>Save</Btn></div>
    </Modal>
  );
}

function Ledger({ c }: any) {
  const [item, setItem] = useState('');
  const rows = c.movements.filter((m: any) => !item || m.item === item).slice().reverse().slice(0, 200);
  return (
    <Card title="Stock movements (Stock In / Stock Out)" right={<Sel aria-label="Filter item" style={{ width: 260 }} placeholder="All items" options={c.items.map((i: any) => ({ value: i.code, label: i.name }))} value={item} onChange={(e: any) => setItem(e.target.value)} />}>
      <table className="t"><thead><tr><th>Date</th><th>Type</th><th>Item</th><th className="n">Quantity</th><th>UOM</th><th>Source document</th></tr></thead>
        <tbody>{rows.map((m: any) => <tr key={m.id}><td>{dmy(m.date)}</td><td><Badge>{m.type}</Badge></td><td>{itemOf(c, m.item).name}</td><td className="n">{fmt(m.qty, 2)}</td><td>{itemOf(c, m.item).uom}</td><td>{m.ref}</td></tr>)}</tbody></table>
    </Card>
  );
}

// ---------------- physical count ----------------
const COUNT_REASONS = ['Moisture / measurement', 'Spillage', 'Damage / expiry', 'Counting / posting error', 'Unknown (investigate)'];
function CountTab({ c, canEdit, setM }: any) {
  return (
    <Card title="Physical count and stock adjustment (variance requires Plant Head approval)" right={canEdit && <Btn onClick={() => setM(<CountForm c={c} onClose={() => setM(null)} />)}>+ Record physical count</Btn>}>
      <table className="t"><thead><tr><th>Count</th><th>Date</th><th>Item</th><th className="n">Book</th><th className="n">Counted</th><th className="n">Variance</th><th>Reason</th><th>Method / remarks</th><th>Status</th></tr></thead>
        <tbody>{(c.counts || []).map((k: any) => <tr key={k.id}><td>{k.id}</td><td>{dmy(k.date)}</td><td>{itemOf(c, k.item).name}</td><td className="n">{fmt(k.book, 2)}</td><td className="n">{fmt(k.counted, 2)}</td><td className={`n ${k.variance < 0 ? 'bad' : ''}`}>{fmt(k.variance, 2)}</td><td>{k.reason}</td><td className="wrap">{k.method}{k.remarks ? ` — ${k.remarks}` : ''}</td><td><Badge>{k.status}</Badge></td></tr>)}</tbody></table>
      {!(c.counts || []).length && <div className="empty">No physical counts recorded yet.</div>}
    </Card>
  );
}
function CountForm({ c, onClose }: any) {
  const [f, setF] = useState<any>({ item: c.items[0].code, counted: '', reason: COUNT_REASONS[0], method: 'Survey / measurement', remarks: '' });
  const book = stockOf(c, f.item);
  const variance = f.counted === '' ? 0 : num(f.counted) - book;
  const save = () => attempt(() => act('Physical count recorded', (x) => {
    const cnt = num(f.counted);
    if (!(cnt >= 0)) throw new Error('Counted quantity is required.');
    if (x.counts.some((k: any) => k.item === f.item && k.status === 'Pending')) throw new Error('A count for this item is already awaiting approval.');
    const id = `CNT-${String((x.counts || []).length + 1).padStart(3, '0')}`;
    const v = Math.round((cnt - stockOf(x, f.item)) * 1000) / 1000;
    x.counts.unshift({ id, date: todayISO(), item: f.item, book: stockOf(x, f.item), counted: cnt, variance: v, reason: f.reason, method: f.method, remarks: f.remarks, status: v === 0 ? 'Approved' : 'Pending' });
    if (v !== 0) raiseApproval(x, { type: 'Stock adjustment', ref: id, title: `${itemOf(x, f.item).name}: book ${fmt(stockOf(x, f.item), 2)} → counted ${cnt} (${v > 0 ? '+' : ''}${v} ${itemOf(x, f.item).uom}) · ${f.reason}`, chain: ['Plant Head'], onApprove: { kind: 'stock-adjust', id } });
    onClose(); return `Count ${id}: ${itemOf(x, f.item).name} variance ${v}`;
  }), variance === 0 ? 'Count recorded — no variance.' : 'Count recorded; adjustment sent to the Plant Head.');
  return (
    <Modal title="Physical count" onClose={onClose}>
      <div className="form">
        <Field label="Item" req><Sel options={c.items.map((i: any) => ({ value: i.code, label: `${i.code} · ${i.name}` }))} value={f.item} onChange={(e: any) => setF({ ...f, item: e.target.value })} /></Field>
        <Field label="Book stock"><Inp readOnly value={`${fmt(book, 2)} ${itemOf(c, f.item).uom}`} /></Field>
        <Field label={`Counted quantity (${itemOf(c, f.item).uom})`} req hint={f.counted !== '' ? `Variance ${variance > 0 ? '+' : ''}${fmt(variance, 2)}` : ''}><Inp type="number" value={f.counted} onChange={(e: any) => setF({ ...f, counted: e.target.value })} /></Field>
        <Field label="Reason code" req><Sel options={COUNT_REASONS} value={f.reason} onChange={(e: any) => setF({ ...f, reason: e.target.value })} /></Field>
        <Field label="Count method" req><Sel options={['Survey / measurement', 'Physical count', 'Silo level reading', 'Weighbridge re-weigh']} value={f.method} onChange={(e: any) => setF({ ...f, method: e.target.value })} /></Field>
        <Field label="Remarks"><Inp value={f.remarks} onChange={(e: any) => setF({ ...f, remarks: e.target.value })} /></Field>
      </div>
      <div className="actions"><Btn kind="s" onClick={onClose}>Cancel</Btn><Btn onClick={save}>Save count</Btn></div>
    </Modal>
  );
}
