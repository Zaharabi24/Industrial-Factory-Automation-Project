import React, { useState } from 'react';
import { useDB, act, stockOf, itemOf, stockOut, raiseApproval, user, nextNo } from '../data/store';
import { localDay, fmt, hm, dmy, todayISO, nowISO, expectedWeightKg, variancePct, PRODUCT_LABEL, GRADES } from '../data/calc';
import { Page, Card, Btn, Badge, Modal, Field, Inp, Sel, attempt, Tabs, num, toast } from '../ui';

const CLASSES = ['Own Vehicle', 'Hire Vehicle', 'Party Vehicle / Party Troller', 'Depo Troller'];
const TOL = 0.5; // % weighbridge tolerance
const SEC = 'Security Operator', LOG = 'Logistics & Distribution Manager';
const COLS: Record<string, string[]> = {
  ACL: ['Entry', 'Tare weighed', 'Loading', 'Loaded', 'Gross weighed', 'DN issued', 'Gate-out'],
  AIL: ['Entry', 'Tare weighed', 'Items recorded', 'Gross weighed', 'Documents issued', 'Gate-out'],
};

export default function Logistics({ code, role }: any) {
  const db = useDB();
  const c = db.companies[code];
  const [tab, setTab] = useState('Trips');
  const [m, setM] = useState<any>(null);
  const close = () => setM(null);
  const isSec = role === SEC, isLog = role === LOG;
  const trips = c.trips.filter((t: any) => t.stage !== 'Gate-out' || localDay(t.gateOut || '') === todayISO());
  return (
    <Page title={`Logistics & Distribution — ${code === 'ACL' ? 'Cement' : 'Ispat'}`}
      sub={code === 'ACL' ? 'Entry token → empty scaling → Sales Order & Loading Slip → loading at Ghat → loaded scaling (net weight) → Delivery Note → gate-out'
        : 'Entry token → empty scaling → Non-Ferrous / FG item recording → loaded scaling → net weight → Scaling Copies, DN, VAT Copy, MTC → gate-out'}
      right={isSec && <Btn onClick={() => setM(<EntryForm c={c} code={code} onClose={close} />)}>+ Vehicle at gate (Entry Token)</Btn>}>
      {role === 'Plant Head' || role === 'Store Manager' ? <div className="viewonly">View only for your role.</div> : null}
      <Tabs tabs={['Trips', 'Delivery register', 'Sales orders', 'Vendors', 'Vehicles']} value={tab} onChange={setTab} />
      {tab === 'Trips' && (
        <div className="kanban">
          {COLS[code].map((col) => {
            const items = trips.filter((t: any) => t.stage === col);
            return (
              <div className="kcol" key={col}><h4>{col}<span>{items.length}</span></h4>
                {items.map((t: any) => (
                  <div className="kcard" key={t.id}>
                    <b>{t.vehicle}</b>
                    <div className="meta">{t.token} · {t.cls}<br />{t.party} · {t.delivery}{t.ghat ? ` · ${t.ghat}` : ''}<br />In {hm(t.entry)}{t.tare != null ? ` · tare ${t.tare} t` : ''}{t.gross != null ? ` · gross ${t.gross} t · net ${fmt(t.gross - t.tare, 2)} t` : ''}
                      {t.bags ? <><br />{t.bags} bags ({fmt(t.bags / 20, 1)} MT){t.burst ? ` · ${t.burst} burst` : ''}</> : null}{t.delivery === 'Bulk' && t.bulkMT ? <><br />Bulk {t.bulkMT} MT</> : null}
                      {t.ls ? <><br />LS {t.ls}</> : null}{t.dn ? <><br />DN {t.dn}</> : null}{t.blocked ? <><br /><span style={{ color: '#c62828' }}>{t.blocked}</span></> : null}</div>
                    <TripActions t={t} c={c} code={code} isSec={isSec} isLog={isLog} setM={setM} close={close} />
                  </div>))}
              </div>);
          })}
        </div>
      )}
      {tab === 'Delivery register' && <Register c={c} code={code} setM={setM} close={close} />}
      {tab === 'Sales orders' && <SOs c={c} />}
      {tab === 'Vendors' && <Vendors c={c} canEdit={isLog} setM={setM} close={close} />}
      {tab === 'Vehicles' && <Card title="Vehicle master"><table className="t"><thead><tr><th>Vehicle no.</th><th>Class</th><th>Vendor</th><th className="n">Capacity (t)</th></tr></thead><tbody>{c.vehicles.map((v: any) => <tr key={v.no}><td>{v.no}</td><td>{v.class}</td><td>{c.vendors.find((x: any) => x.id === v.vendor)?.name || '—'}</td><td className="n">{v.capacity}</td></tr>)}</tbody></table></Card>}
      {m}
    </Page>
  );
}

function TripActions({ t, c, code, isSec, isLog, setM, close }: any) {
  const B = (label: string, el: any, kind = 'p') => <Btn className={`btn ${kind} sm`} style={{ marginRight: 4, marginTop: 4 }} onClick={() => setM(el)}>{label}</Btn>;
  const docs = <Btn className="btn s sm" style={{ marginTop: 4 }} onClick={() => setM(<Docs t={t} c={c} code={code} onClose={close} />)}>Documents</Btn>;
  const s = t.stage;
  if (code === 'ACL') return <div>
    {isSec && s === 'Entry' && B('Weigh empty (tare)', <Weigh t={t} kind="tare" onClose={close} />)}
    {isLog && s === 'Tare weighed' && B('Sales Order & Loading Slip', <LoadingSlip t={t} c={c} onClose={close} />)}
    {isLog && s === 'Loading' && B('Confirm loaded', <Loaded t={t} onClose={close} />)}
    {isSec && s === 'Loaded' && B('Weigh loaded (gross)', <Weigh t={t} kind="gross" onClose={close} />)}
    {isLog && s === 'Gross weighed' && B('Issue Delivery Note', <IssueDN t={t} c={c} code={code} onClose={close} />, 'g')}
    {isSec && s === 'DN issued' && B('Gate-out', <GateOut t={t} onClose={close} />, 'g')}
    {docs}</div>;
  return <div>
    {isSec && s === 'Entry' && B('Weigh empty (tare)', <Weigh t={t} kind="tare" onClose={close} />)}
    {isLog && s === 'Tare weighed' && B('Record items', <AilItems t={t} c={c} onClose={close} />)}
    {isSec && s === 'Items recorded' && B('Weigh loaded (gross)', <Weigh t={t} kind="gross" onClose={close} />)}
    {isLog && s === 'Gross weighed' && B('Generate documents', <IssueDN t={t} c={c} code={code} onClose={close} />, 'g')}
    {isSec && s === 'Documents issued' && B('Gate-out', <GateOut t={t} onClose={close} />, 'g')}
    {docs}</div>;
}

function EntryForm({ c, code, onClose }: any) {
  const [f, setF] = useState<any>({ vehicle: '', newVehicle: '', cls: CLASSES[0], driver: '', mobile: '', party: '', purpose: code === 'ACL' ? 'Cement loading' : 'Non-Ferrous dispatch', delivery: 'Bag' });
  const s = (k: string) => (e: any) => setF({ ...f, [k]: e.target.value });
  const veh = c.vehicles.find((v: any) => v.no === f.vehicle);
  const parties = [...new Set(c.salesOrders.map((o: any) => o.party))];
  const save = () => attempt(() => act('Entry token issued', (x) => {
    const no = f.vehicle === '__new' ? f.newVehicle.trim().toUpperCase() : f.vehicle;
    if (!no) throw new Error('Truck / transportation number is required.');
    if (!f.driver.trim() || !/^01\d{3}-?\d{6}$/.test(f.mobile.trim())) throw new Error('Driver name and a valid mobile number (01XXX-XXXXXX) are required.');
    if (!f.party) throw new Error('Party name is required.');
    if (x.trips.some((t: any) => t.vehicle === no && !t.gateOut)) throw new Error(`Vehicle ${no} is already inside the plant.`);
    if (f.vehicle === '__new') x.vehicles.push({ no, class: f.cls, capacity: 20 });
    const token = nextNo(x, code, 'TKN', 4, true);
    const t = { id: token, token, vehicle: no, driver: f.driver, mobile: f.mobile, party: f.party, purpose: f.purpose, entry: nowISO(), stage: 'Entry', tare: null, gross: null, cls: veh?.class || f.cls, delivery: f.delivery, so: [], ghat: '', bags: 0, burst: 0, ls: null, dn: null, nf: [], fgLines: [] };
    x.trips.push(t);
    onClose(); setTimeout(() => window.dispatchEvent(new CustomEvent('show-token', { detail: token })), 0);
    return `Entry token ${token} for ${no} (${f.party})`;
  }), 'Entry token issued.');
  return (
    <Modal title="Transportation entry" onClose={onClose}>
      <div className="form">
        <Field label="Truck no. / transportation no." req><Sel placeholder="— select vehicle —" options={[...c.vehicles.filter((v: any) => !c.trips.some((t: any) => t.vehicle === v.no && !t.gateOut)).map((v: any) => ({ value: v.no, label: `${v.no} (${v.class})` })), { value: '__new', label: '+ New vehicle' }]} value={f.vehicle} onChange={s('vehicle')} /></Field>
        {f.vehicle === '__new' ? <Field label="New vehicle number" req><Inp value={f.newVehicle} onChange={s('newVehicle')} /></Field> : <Field label="Vehicle class"><Inp readOnly value={veh?.class || ''} /></Field>}
        {f.vehicle === '__new' && <Field label="Vehicle class" req><Sel options={CLASSES} value={f.cls} onChange={s('cls')} /></Field>}
        <Field label="Driver name" req><Inp value={f.driver} onChange={s('driver')} /></Field>
        <Field label="Driver mobile" req><Inp value={f.mobile} onChange={s('mobile')} placeholder="01XXX-XXXXXX" /></Field>
        <Field label="Party name" req><Sel placeholder="— select party —" options={parties} value={f.party} onChange={s('party')} /></Field>
        <Field label="Purpose" req><Sel options={code === 'ACL' ? ['Cement loading', 'Bulk loading', 'Raw material delivery', 'Spares delivery'] : ['Non-Ferrous dispatch', 'Finished goods dispatch', 'Scrap delivery', 'Spares delivery']} value={f.purpose} onChange={s('purpose')} /></Field>
        <Field label="Delivery type" req><Sel options={['Bag', 'Bulk']} value={f.delivery} onChange={s('delivery')} /></Field>
      </div>
      <div className="actions"><Btn kind="s" onClick={onClose}>Cancel</Btn><Btn onClick={save}>Issue Entry Token</Btn></div>
    </Modal>
  );
}

function Weigh({ t, kind, onClose }: any) {
  const [w, setW] = useState('');
  const [reason, setReason] = useState('Indicator not connected — manual entry');
  const save = () => attempt(() => act(kind === 'tare' ? 'Empty weight recorded' : 'Loaded weight recorded', (x) => {
    const v = num(w);
    if (!(v > 0) || v > 80) throw new Error('Enter a weight in tonnes between 0 and 80.');
    if (!reason.trim()) throw new Error('A reason is required for manual weight entry.');
    const tr = x.trips.find((y: any) => y.id === t.id);
    if (kind === 'gross' && v <= tr.tare) throw new Error(`Loaded weight must be greater than the empty weight (${tr.tare} t).`);
    if (kind === 'tare') { tr.tare = v; tr.tareAt = nowISO(); tr.stage = 'Tare weighed'; }
    else { tr.gross = v; tr.grossAt = nowISO(); tr.netMT = Math.round((v - tr.tare) * 1000) / 1000; tr.stage = 'Gross weighed'; }
    tr.weighReason = reason;
    onClose(); return `${t.token}: ${kind} ${v} t${kind === 'gross' ? ` · net ${fmt(v - tr.tare, 3)} t` : ''}`;
  }), kind === 'tare' ? 'Empty weight recorded. Scaling copy available under Documents.' : 'Loaded weight recorded. Net weight calculated.');
  return (
    <Modal title={`${kind === 'tare' ? 'Empty vehicle scaling (tare)' : 'Loaded vehicle scaling (gross)'} — ${t.vehicle}`} onClose={onClose}>
      <div className="form">
        <Field label="Weight (tonnes)" req hint="Read from the weighbridge indicator where connected"><Inp aria-label="Weight" type="number" step="0.01" value={w} onChange={(e: any) => setW(e.target.value)} autoFocus /></Field>
        <Field label="Manual entry reason" req><Inp value={reason} onChange={(e: any) => setReason(e.target.value)} /></Field>
        {kind === 'gross' && <Field label="Empty weight (tare)"><Inp readOnly value={`${t.tare} t`} /></Field>}
        {kind === 'gross' && w && <Field label="Net weight"><Inp readOnly value={`${fmt(num(w) - t.tare, 3)} t`} /></Field>}
      </div>
      <div className="actions"><Btn kind="s" onClick={onClose}>Cancel</Btn><Btn onClick={save}>Save weight</Btn></div>
    </Modal>
  );
}

function LoadingSlip({ t, c, onClose }: any) {
  const open = c.salesOrders.filter((o: any) => o.party === t.party && (o.bulkMT ? t.delivery === 'Bulk' : t.delivery === 'Bag'));
  const [f, setF] = useState<any>({ so: open[0]?.no || '', bags: '', bulkMT: '', ghat: t.delivery === 'Bulk' ? 'Bulk Loading Bay' : 'Main Loading Point', vendor: '' });
  const so = c.salesOrders.find((o: any) => o.no === f.so);
  const bal = so ? (so.bulkMT ? so.bulkMT - so.deliveredMT : so.qtyBags - so.deliveredBags) : 0;
  const save = () => attempt(() => act('Loading slip issued', (x) => {
    const o = x.salesOrders.find((y: any) => y.no === f.so);
    if (!o) throw new Error('Select a valid Sales Order for this party.');
    if (o.valid < todayISO()) throw new Error(`Sales Order ${o.no} expired on ${dmy(o.valid)}.`);
    const q = num(t.delivery === 'Bulk' ? f.bulkMT : f.bags);
    if (!(q > 0)) throw new Error('Enter the quantity to load.');
    if (q > bal) throw new Error(`Quantity ${q} exceeds the Sales Order open balance (${bal} ${o.bulkMT ? 'MT' : 'bags'}).`);
    if (t.cls === 'Hire Vehicle') { const v = x.vendors.find((y: any) => y.id === f.vendor); if (!v || v.status !== 'Enlisted' || v.docExpiry < todayISO()) throw new Error('Hired vehicles need an enlisted vendor with valid documents.'); }
    const tr = x.trips.find((y: any) => y.id === t.id);
    tr.so = [o.no]; tr.product = o.product; tr.bag = o.bag; tr.ghat = f.ghat; tr.vendor = f.vendor || null;
    if (t.delivery === 'Bulk') tr.bulkMT = q; else tr.bags = q;
    tr.ls = nextNo(x, 'ACL', 'LS'); tr.stage = 'Loading';
    onClose(); return `Loading slip ${tr.ls}: ${q} ${o.bulkMT ? 'MT' : 'bags'} ${o.product} for ${o.party} at ${f.ghat}`;
  }), 'Loading slip issued (printable under Documents).');
  return (
    <Modal title={`Sales Order check & Loading Slip — ${t.vehicle}`} onClose={onClose}>
      <div className="form">
        <Field label="Sales Order" req><Sel placeholder="— open SOs for this party —" options={open.map((o: any) => ({ value: o.no, label: `${o.no} · ${PRODUCT_LABEL[o.product] || o.product}${o.bag ? ' ' + o.bag : ''}` }))} value={f.so} onChange={(e: any) => setF({ ...f, so: e.target.value })} /></Field>
        <Field label="Open balance"><Inp readOnly value={so ? `${bal} ${so.bulkMT ? 'MT' : 'bags'} · valid to ${dmy(so.valid)}` : ''} /></Field>
        {t.delivery === 'Bulk' ? <Field label="Bulk quantity (MT)" req><Inp type="number" value={f.bulkMT} onChange={(e: any) => setF({ ...f, bulkMT: e.target.value })} /></Field>
          : <Field label="Bags to load" req hint="50 kg bags · 20 bags = 1 MT"><Inp type="number" value={f.bags} onChange={(e: any) => setF({ ...f, bags: e.target.value })} /></Field>}
        <Field label="Ghat / delivery place" req><Sel options={c.ghats} value={f.ghat} onChange={(e: any) => setF({ ...f, ghat: e.target.value })} /></Field>
        <Field label="Vehicle class"><Inp readOnly value={t.cls} /></Field>
        {t.cls === 'Hire Vehicle' && <Field label="Transport vendor" req><Sel placeholder="— enlisted vendors —" options={c.vendors.map((v: any) => ({ value: v.id, label: `${v.name} (${v.status})` }))} value={f.vendor} onChange={(e: any) => setF({ ...f, vendor: e.target.value })} /></Field>}
      </div>
      <div className="actions"><Btn kind="s" onClick={onClose}>Cancel</Btn><Btn onClick={save}>Issue Loading Slip</Btn></div>
    </Modal>
  );
}

function Loaded({ t, onClose }: any) {
  const [bags, setBags] = useState<any>(t.bags || '');
  const [burst, setBurst] = useState<any>(0);
  const save = () => attempt(() => act('Loading confirmed', (x) => {
    const tr = x.trips.find((y: any) => y.id === t.id);
    if (t.delivery === 'Bag') { const b = num(bags); if (!(b > 0) || b > t.bags) throw new Error(`Bags loaded must be > 0 and ≤ the loading slip quantity (${t.bags}).`); tr.bags = b; tr.burst = num(burst) || 0; }
    tr.stage = 'Loaded';
    onClose(); return `${t.token}: loading confirmed${t.delivery === 'Bag' ? ` (${bags} bags, ${burst} burst replaced)` : ''}`;
  }), 'Loading confirmed.');
  return (
    <Modal title={`Confirm loading — ${t.vehicle}`} onClose={onClose}>
      {t.delivery === 'Bag' ? <div className="form">
        <Field label="Bags actually loaded" req><Inp type="number" value={bags} onChange={(e: any) => setBags(e.target.value)} /></Field>
        <Field label="Burst bags replaced"><Inp type="number" value={burst} onChange={(e: any) => setBurst(e.target.value)} /></Field>
      </div> : <p>Bulk {t.bulkMT} MT loaded from the silo. The delivered quantity is the net weight from the loaded scaling.</p>}
      <div className="actions"><Btn kind="s" onClick={onClose}>Cancel</Btn><Btn onClick={save}>Confirm</Btn></div>
    </Modal>
  );
}

function AilItems({ t, c, onClose }: any) {
  const nfItems = c.items.filter((i: any) => i.nf);
  const fgLots = c.fg.filter((l: any) => l.mt - (c.fgOut || []).filter((o: any) => o.lot === l.id).reduce((s: number, o: any) => s + o.mt, 0) > 0.001);
  const [mode, setMode] = useState(t.purpose === 'Finished goods dispatch' ? 'FG' : 'NF');
  const [lines, setLines] = useState<any>([{ item: '', qty: '' }]);
  const [so, setSo] = useState(c.salesOrders.find((o: any) => o.party === t.party)?.no || '');
  const save = () => attempt(() => act('Transported items recorded', (x) => {
    const ls = lines.filter((l: any) => l.item).map((l: any) => ({ item: l.item, qty: num(l.qty) }));
    if (!ls.length) throw new Error('Record at least one transported item.');
    ls.forEach((l: any) => {
      if (!(l.qty > 0)) throw new Error('Quantities must be greater than 0.');
      if (mode === 'NF') { const a = stockOf(x, l.item); if (l.qty > a) throw new Error(`${itemOf(x, l.item).name}: only ${a} ${itemOf(x, l.item).uom} in Non-Ferrous stock.`); }
      else { const lot = x.fg.find((y: any) => y.id === l.item); const out = (x.fgOut || []).filter((o: any) => o.lot === lot.id).reduce((s: number, o: any) => s + o.mt, 0); if (l.qty > lot.mt - out + 1e-9) throw new Error(`FG lot ${lot.id}: only ${fmt(lot.mt - out, 3)} MT available.`); }
    });
    const tr = x.trips.find((y: any) => y.id === t.id);
    tr.so = so ? [so] : []; tr.itemMode = mode;
    if (mode === 'NF') tr.nf = ls; else tr.fgLines = ls;
    tr.stage = 'Items recorded';
    onClose(); return `${t.token}: ${ls.length} ${mode === 'NF' ? 'Non-Ferrous' : 'finished goods'} line(s) recorded`;
  }), 'Items recorded on the trip.');
  return (
    <Modal title={`Record transported items — ${t.vehicle}`} onClose={onClose} wide>
      <div className="form">
        <Field label="Item type" req><Sel options={[{ value: 'NF', label: 'Non-Ferrous items' }, { value: 'FG', label: 'Finished goods (rebar)' }]} value={mode} onChange={(e: any) => { setMode(e.target.value); setLines([{ item: '', qty: '' }]); }} /></Field>
        <Field label="Sales Order"><Sel placeholder="— none —" options={c.salesOrders.map((o: any) => ({ value: o.no, label: `${o.no} · ${o.party} · ${o.product}` }))} value={so} onChange={(e: any) => setSo(e.target.value)} /></Field>
      </div>
      {lines.map((l: any, i: number) => (
        <div key={i} className="form" style={{ gridTemplateColumns: '2fr 1fr 80px', alignItems: 'end', marginTop: 8 }}>
          <Field label={mode === 'NF' ? 'Non-Ferrous item' : 'FG lot'}><Sel aria-label="Item" placeholder="— select —" options={mode === 'NF' ? nfItems.map((it: any) => ({ value: it.code, label: `${it.code} · ${it.name} · ${it.nf.category} (${fmt(stockOf(c, it.code), 2)} ${it.uom})` })) : fgLots.map((lt: any) => ({ value: lt.id, label: `${lt.dia} mm ${lt.grade} ${lt.form} · heat ${lt.heat} · ${fmt(lt.mt, 2)} MT` }))} value={l.item} onChange={(e: any) => { const n = [...lines]; n[i] = { ...l, item: e.target.value }; setLines(n); }} /></Field>
          <Field label={`Quantity (${mode === 'NF' ? (l.item ? itemOf(c, l.item).uom : 'UOM') : 'MT'})`}><Inp aria-label="Quantity" type="number" value={l.qty} onChange={(e: any) => { const n = [...lines]; n[i] = { ...l, qty: e.target.value }; setLines(n); }} /></Field>
          <Btn kind="s" className="btn s sm" onClick={() => setLines([...lines, { item: '', qty: '' }])}>+ line</Btn>
        </div>))}
      <div className="actions"><Btn kind="s" onClick={onClose}>Cancel</Btn><Btn onClick={save}>Save items</Btn></div>
    </Modal>
  );
}

function IssueDN({ t, c, code, onClose }: any) {
  const net = t.gross - t.tare;
  const expKg = code === 'ACL' ? expectedWeightKg(t.delivery === 'Bag' ? t.bags : 0, t.delivery === 'Bulk' ? t.bulkMT : 0)
    : (t.nf || []).reduce((s: number, l: any) => s + (itemOf(c, l.item).uom === 'kg' ? l.qty : l.qty * 1000), 0) + (t.fgLines || []).reduce((s: number, l: any) => s + l.qty * 1000, 0);
  const vp = variancePct(net * 1000, expKg);
  const over = Math.abs(vp) > (code === 'ACL' ? TOL : 2);
  const pending = c.approvals.find((a: any) => a.ref === t.token && a.status === 'Pending');
  const issue = () => {
    if (over && !t.varianceApproved) {
      if (pending) { toast('Weight variance approval is still pending with the Plant Head.', 'err'); return; }
      attempt(() => act('Weight variance raised', (x) => {
        const tr = x.trips.find((y: any) => y.id === t.id);
        raiseApproval(x, { type: 'Weight variance', ref: t.token, title: `Net ${fmt(net, 3)} t vs expected ${fmt(expKg / 1000, 3)} t (${fmt(vp, 2)}%) on ${t.vehicle}`, chain: ['Plant Head'], onApprove: { kind: 'weight-variance', trip: t.id } });
        tr.blocked = 'Blocked: weight variance awaiting Plant Head approval';
        return `${t.token}: DN blocked, weight variance ${fmt(vp, 2)}% sent for approval`;
      }));
      toast(`Weight variance ${fmt(vp, 2)}% exceeds the tolerance. Delivery Note blocked; approval request sent to the Plant Head.`, 'err');
      onClose(); return;
    }
    doIssue();
  };
  const doIssue = () => attempt(() => act(code === 'ACL' ? 'Delivery Note issued' : 'Dispatch documents generated', (x) => {
    const tr = x.trips.find((y: any) => y.id === t.id);
    tr.blocked = null;
    if (code === 'ACL') {
      const o = x.salesOrders.find((y: any) => y.no === tr.so[0]);
      if (o.bulkMT) o.deliveredMT += net; else o.deliveredBags += tr.bags;
      x.seq.DN = (x.seq.DN || 67730) + 1;
      tr.dn = `ACL/26/0${x.seq.DN}`; tr.netMT = net; tr.dnAt = nowISO(); tr.stage = 'DN issued';
      onClose(); return `DN ${tr.dn}: ${tr.delivery === 'Bag' ? `${tr.bags} bags` : `${fmt(net, 3)} MT bulk`} to ${tr.party} (net ${fmt(net, 3)} t)`;
    }
    (tr.nf || []).forEach((l: any) => stockOut(x, l.item, l.qty, `DN trip ${tr.token}`));
    x.fgOut = x.fgOut || [];
    (tr.fgLines || []).forEach((l: any) => x.fgOut.push({ lot: l.item, mt: l.qty, trip: tr.token, date: todayISO() }));
    const o = x.salesOrders.find((y: any) => y.no === tr.so[0]); if (o) o.deliveredMT += net;
    x.seq.DN = (x.seq.DN || 4410) + 1;
    tr.dn = `AIL/DN/26/${x.seq.DN}`; tr.vat = `AIL/VAT/26/${x.seq.DN}`; tr.mtc = (tr.fgLines || []).length ? `AIL/MTC/26/${x.seq.DN}` : null; tr.netMT = net; tr.dnAt = nowISO(); tr.stage = 'Documents issued';
    onClose(); return `Documents for ${tr.token}: Scaling Copies, ${tr.dn}, ${tr.vat}${tr.mtc ? ', ' + tr.mtc : ''}`;
  }), code === 'ACL' ? 'Delivery Note issued. Sales Order balance and stock updated.' : 'Scaling Copies, DN, VAT Copy and MTC generated.');
  return (
    <Modal title={`${code === 'ACL' ? 'Issue Delivery Note' : 'Generate documents'} — ${t.vehicle}`} onClose={onClose}>
      <div className="kpi-row"><div>Tare<b>{t.tare} t</b></div><div>Gross<b>{t.gross} t</b></div><div>Net weight<b>{fmt(net, 3)} t</b></div><div>Expected<b>{fmt(expKg / 1000, 3)} t</b></div><div>Variance<b style={{ color: over ? '#c62828' : '#2e7d32' }}>{fmt(vp, 2)} %</b></div></div>
      <p className="hint">{code === 'ACL' ? `Expected = bags × (50 kg + bag tare) or bulk MT. Tolerance ±${TOL}%.` : 'Expected = Σ recorded item quantities. Tolerance ±2%.'} {t.varianceApproved && <Badge tone="g">Variance approved</Badge>}{pending && <Badge tone="a">Approval pending</Badge>}</p>
      <div className="actions"><Btn kind="s" onClick={onClose}>Cancel</Btn><Btn kind="g" onClick={issue}>{code === 'ACL' ? 'Issue DN' : 'Generate documents'}</Btn></div>
    </Modal>
  );
}

function GateOut({ t, onClose }: any) {
  const save = () => attempt(() => act('Gate-out', (x) => {
    const tr = x.trips.find((y: any) => y.id === t.id);
    if (!tr.dn) throw new Error('Gate-out is allowed only after the Delivery Note / documents are issued.');
    tr.gateOut = nowISO(); tr.stage = 'Gate-out';
    onClose(); return `${t.vehicle} left the plant (${t.dn})`;
  }), 'Vehicle released. Trip closed.');
  return (
    <Modal title={`Gate-out — ${t.vehicle}`} onClose={onClose}>
      <p>Documents checked: <b>{t.dn}</b>{t.vat ? `, ${t.vat}` : ''}{t.mtc ? `, ${t.mtc}` : ''}. Net weight {fmt(t.gross - t.tare, 3)} t.</p>
      <div className="actions"><Btn kind="s" onClick={onClose}>Cancel</Btn><Btn kind="g" onClick={save}>Confirm gate-out</Btn></div>
    </Modal>
  );
}

function Docs({ t, c, code, onClose }: any) {
  const comp = code === 'ACL' ? 'Anwar Cement Ltd.' : 'Anwar Ispat Ltd.';
  const site = code === 'ACL' ? 'Tataitola, B.K. Roypara, Gazaria, Munshiganj' : 'Kunia Pachor, Targach, Gazipur';
  const opts = ['Entry Token', ...(t.tare != null ? ['Scaling Copy'] : []), ...(t.ls ? ['Loading Slip'] : []), ...(t.dn ? ['Delivery Note'] : []), ...(t.vat ? ['VAT Copy'] : []), ...(t.mtc ? ['MTC'] : [])];
  const [d, setD] = useState(opts[opts.length - 1]);
  const so = c.salesOrders.find((o: any) => o.no === (t.so || [])[0]);
  const lines = code === 'ACL' ? [{ desc: `${PRODUCT_LABEL[t.product] || 'Cement'}${t.bag ? ` — ${t.bag} bag` : ''}`, uom: t.delivery === 'Bag' ? 'Bag' : 'MT', qty: t.delivery === 'Bag' ? t.bags : fmt(t.netMT || 0, 3), kg: t.delivery === 'Bag' ? t.bags * 50 : (t.netMT || 0) * 1000 }]
    : [...(t.nf || []).map((l: any) => ({ desc: `${itemOf(c, l.item).name} (${itemOf(c, l.item).nf?.category})`, uom: itemOf(c, l.item).uom, qty: l.qty, price: 0 })), ...(t.fgLines || []).map((l: any) => { const lot = c.fg.find((x: any) => x.id === l.item); return { desc: `Rebar ${lot.dia} mm ${lot.grade} ${lot.form} (heat ${lot.heat})`, uom: 'MT', qty: l.qty, lot }; })];
  const price = (l: any) => (l.lot ? 94500 : l.uom === 'kg' ? 610 : 165000);
  return (
    <Modal title={`Documents — ${t.token}`} onClose={onClose} wide>
      <Tabs tabs={opts} value={d} onChange={setD} />
      <div className="print-doc">
        <h2>{comp}</h2><div className="sub">{site}</div><div className="sub"><b><u>{d === 'Scaling Copy' ? 'TRANSPORTATION SCALING COPY' : d.toUpperCase()}</u></b></div>
        {d === 'Entry Token' && <table><tbody><tr><td>Token no.</td><td><b>{t.token}</b></td></tr><tr><td>Date</td><td>{dmy(t.entry)} {hm(t.entry)}</td></tr><tr><td>Truck no. / Transportation no.</td><td>{t.vehicle}</td></tr><tr><td>Party name</td><td>{t.party}</td></tr><tr><td>Driver name</td><td>{t.driver} ({t.mobile})</td></tr><tr><td>Vehicle class / delivery</td><td>{t.cls} · {t.delivery}</td></tr></tbody></table>}
        {d === 'Scaling Copy' && <table><tbody><tr><td>Token</td><td>{t.token}</td></tr><tr><td>Vehicle</td><td>{t.vehicle}</td></tr><tr><td>Empty weight (tare)</td><td>{t.tare} t at {hm(t.tareAt || t.entry)}</td></tr><tr><td>Loaded weight (gross)</td><td>{t.gross != null ? `${t.gross} t at ${hm(t.grossAt)}` : '—'}</td></tr><tr><td>Net weight</td><td><b>{t.gross != null ? `${fmt(t.gross - t.tare, 3)} t` : '—'}</b></td></tr><tr><td>Entry mode</td><td>{t.weighReason}</td></tr></tbody></table>}
        {d === 'Loading Slip' && <><div className="sub">(For internal use only)</div><table><tbody><tr><td>Loading slip</td><td><b>{t.ls}</b></td></tr><tr><td>Party / address</td><td>{t.party}, {so?.address}</td></tr><tr><td>Sales Order</td><td>{(t.so || []).join(', ')}</td></tr><tr><td>Product / bag type</td><td>{PRODUCT_LABEL[t.product] || t.product} {t.bag || ''}</td></tr><tr><td>Quantity</td><td>{t.delivery === 'Bag' ? `${t.bags} bags` : `${t.bulkMT} MT bulk`}</td></tr><tr><td>Vehicle no.</td><td>{t.vehicle}</td></tr><tr><td>Ghat / loading point</td><td>{t.ghat}</td></tr></tbody></table><div className="sig"><span>Security</span><span>Logistics</span></div></>}
        {(d === 'Delivery Note' || d === 'VAT Copy') && <>
          <table><tbody><tr><td>{d === 'VAT Copy' ? 'VAT copy no.' : 'DN no.'}</td><td><b>{d === 'VAT Copy' ? t.vat : t.dn}</b></td><td>Date</td><td>{dmy(t.dnAt || nowISO())}</td></tr><tr><td>Buyer's order no.</td><td>{(t.so || []).join(', ') || '—'}</td><td>Buyer</td><td>{t.party}</td></tr><tr><td>Site address</td><td>{so?.address || '—'}</td><td>Vehicle / driver</td><td>{t.vehicle} · {t.driver} ({t.mobile})</td></tr><tr><td>Delivery type</td><td>{t.delivery}</td><td>Ghat / place</td><td>{t.ghat || '—'}</td></tr></tbody></table>
          <table><thead><tr><th>Sl.</th><th>Description of goods</th><th>UOM</th><th>Qty</th>{d === 'VAT Copy' ? <><th>Unit price</th><th>Total (BDT)</th></> : <th>Weight (kg)</th>}</tr></thead>
            <tbody>{lines.map((l: any, i: number) => <tr key={i}><td>{i + 1}</td><td>{l.desc}</td><td>{l.uom}</td><td>{l.qty}</td>{d === 'VAT Copy' ? <><td>{fmt(price(l), 2)}</td><td>{fmt(price(l) * +l.qty, 2)}</td></> : <td>{l.kg != null ? fmt(l.kg, 0) : fmt((t.netMT || 0) * 1000, 0)}</td>}</tr>)}
              {d === 'VAT Copy' && (() => { const tot = lines.reduce((s: number, l: any) => s + price(l) * +l.qty, 0); return <><tr><td colSpan={5} style={{ textAlign: 'right' }}>Total</td><td>{fmt(tot, 2)}</td></tr><tr><td colSpan={5} style={{ textAlign: 'right' }}>Add: VAT 15%</td><td>{fmt(tot * 0.15, 2)}</td></tr><tr><td colSpan={5} style={{ textAlign: 'right' }}><b>Net amount (BDT)</b></td><td><b>{fmt(tot * 1.15, 2)}</b></td></tr></>; })()}</tbody></table>
          {d === 'Delivery Note' && code === 'ACL' && <p style={{ fontSize: 12 }}>Copies: Customer · Delivery office · Main gate · Sales · Transport. SMS sent to receiver.</p>}
          <div className="sig"><span>Prepared by</span><span>Approved by</span><span>Accepted & received</span></div></>}
        {d === 'MTC' && <>
          <table><tbody><tr><td>MTC no.</td><td><b>{t.mtc}</b></td><td>Customer</td><td>{t.party}</td></tr><tr><td>DN</td><td>{t.dn}</td><td>Reference standard</td><td>BDS ISO 6935-2:2016</td></tr></tbody></table>
          <table><thead><tr><th>Heat</th><th>Grade</th><th>Dia</th><th>Qty MT</th><th>C</th><th>Si</th><th>Mn</th><th>P</th><th>S</th><th>CE</th><th>Cr</th><th>Cu</th><th>Ni</th></tr></thead>
            <tbody>{(t.fgLines || []).map((l: any, i: number) => { const lot = c.fg.find((x: any) => x.id === l.item); const ts = c.tests.filter((x: any) => x.heat === lot.heat && x.point !== '50%'); const q = ts[ts.length - 1] || {}; return <tr key={i}><td>{lot.heat}</td><td>{GRADES[lot.grade]?.label}</td><td>{lot.dia}</td><td>{l.qty}</td><td>{q.C ?? '—'}</td><td>{q.Si ?? '—'}</td><td>{q.Mn ?? '—'}</td><td>{q.P ?? '—'}</td><td>{q.S ?? '—'}</td><td>{q.CE ?? '—'}</td><td>{q.Cr ?? '—'}</td><td>{q.Cu ?? '—'}</td><td>{q.Ni ?? '—'}</td></tr>; })}</tbody></table>
          <div className="sig"><span>Chemist</span><span>Lab & QC Manager</span></div></>}
      </div>
      <div className="actions"><Btn kind="s" onClick={() => window.print()}>Print</Btn></div>
    </Modal>
  );
}

function Register({ c, code }: any) {
  const [ghat, setGhat] = useState('');
  const done = c.trips.filter((t: any) => t.dn && (!ghat || t.ghat === ghat));
  return (
    <Card title="Delivery register" right={<Sel aria-label="Ghat filter" style={{ width: 220 }} placeholder="All Ghats / places" options={c.ghats} value={ghat} onChange={(e: any) => setGhat(e.target.value)} />}>
      <table className="t"><thead><tr><th>DN</th><th>Date</th><th>Vehicle</th><th>Class</th><th>Party</th><th>Ghat / place</th><th>Type</th><th>Items</th><th className="n">Net t</th><th>Gate-out</th></tr></thead>
        <tbody>{done.map((t: any) => <tr key={t.id}><td>{t.dn}</td><td>{dmy(t.dnAt || t.entry)}</td><td>{t.vehicle}</td><td>{t.cls}</td><td>{t.party}</td><td>{t.ghat || '—'}</td><td>{t.delivery}</td>
          <td>{code === 'ACL' ? (t.delivery === 'Bag' ? `${t.bags} bags ${PRODUCT_LABEL[t.product] || ''}` : `Bulk ${PRODUCT_LABEL[t.product] || ''}`) : [...(t.nf || []).map((l: any) => `${itemOf(c, l.item).name} ${l.qty} ${itemOf(c, l.item).uom}`), ...(t.fgLines || []).map((l: any) => `FG ${l.qty} MT`)].join(', ')}</td>
          <td className="n">{fmt(t.gross - t.tare, 3)}</td><td>{t.gateOut ? hm(t.gateOut) : <Badge tone="a">inside</Badge>}</td></tr>)}</tbody></table>
      {done.length === 0 && <div className="empty">No deliveries for this filter.</div>}
    </Card>
  );
}

function SOs({ c }: any) {
  return (
    <Card title="Open Sales Orders (read from the sales system)">
      <table className="t"><thead><tr><th>SO no.</th><th>Party</th><th>Address</th><th>Product</th><th className="n">Ordered</th><th className="n">Delivered</th><th className="n">Balance</th><th>Valid to</th></tr></thead>
        <tbody>{c.salesOrders.map((o: any) => { const ord = o.qtyBags ?? o.bulkMT ?? o.qtyMT, del = o.deliveredBags ?? o.deliveredMT, u = o.qtyBags != null ? 'bags' : 'MT'; return <tr key={o.no}><td>{o.no}</td><td>{o.party}</td><td>{o.address}</td><td>{PRODUCT_LABEL[o.product] || o.product}{o.bag ? ` · ${o.bag}` : ''}</td><td className="n">{fmt(ord, 0)} {u}</td><td className="n">{fmt(del, 1)}</td><td className="n"><b>{fmt(ord - del, 1)}</b></td><td>{o.valid < todayISO() ? <Badge tone="r">expired {dmy(o.valid)}</Badge> : dmy(o.valid)}</td></tr>; })}</tbody></table>
    </Card>
  );
}

function Vendors({ c, canEdit, setM, close }: any) {
  const [sel, setSel] = useState<any>(null);
  const v = c.vendors.find((x: any) => x.id === sel);
  return (
    <div className="grid g2">
      <Card title="Vendor enlistment" right={canEdit && <Btn onClick={() => setM(<VendorForm onClose={close} />)}>+ Enlist vendor</Btn>}>
        <table className="t"><thead><tr><th>Vendor</th><th>Type</th><th>Contact</th><th>Documents valid to</th><th>Status</th><th /></tr></thead>
          <tbody>{c.vendors.map((x: any) => <tr key={x.id} className={sel === x.id ? 'sel' : ''}><td>{x.name}</td><td>{x.type}</td><td>{x.contact} · {x.mobile}</td><td>{dmy(x.docExpiry)}</td><td><Badge>{x.status}</Badge></td>
            <td style={{ whiteSpace: 'nowrap' }}><Btn className="btn s sm" onClick={() => setSel(x.id)}>Profile</Btn>{canEdit && x.status === 'Pending' && <Btn className="btn g sm" style={{ marginLeft: 4 }} onClick={() => attempt(() => act('Vendor enlisted', (d) => { d.vendors.find((y: any) => y.id === x.id).status = 'Enlisted'; return `Vendor ${x.name} enlisted`; }), 'Vendor enlisted.')}>Enlist</Btn>}</td></tr>)}</tbody></table>
      </Card>
      <Card title={v ? `Vendor profile — ${v.name}` : 'Vendor profile'}>
        {!v ? <div className="empty">Select a vendor to see the profile.</div> : <>
          <div className="kpi-row"><div>Type<b>{v.type}</b></div><div>Trade licence<b>{v.licence}</b></div><div>Status<b><Badge>{v.status}</Badge></b></div></div>
          <p style={{ fontSize: 14 }}>Contact: {v.contact} · {v.mobile}<br />Documents valid to {dmy(v.docExpiry)}</p>
          <h4>Vehicles</h4>{c.vehicles.filter((x: any) => x.vendor === v.id).map((x: any) => <span key={x.no} className="chip">{x.no}</span>)}
          <h4>Trips</h4>{c.trips.filter((t: any) => t.vendor === v.id || c.vehicles.find((x: any) => x.no === t.vehicle)?.vendor === v.id).map((t: any) => <div key={t.id} style={{ fontSize: 13 }}>{t.token} · {t.party} · {t.dn || t.stage}</div>)}
        </>}
      </Card>
    </div>
  );
}
function VendorForm({ onClose }: any) {
  const [f, setF] = useState<any>({ name: '', type: 'Transport', contact: '', mobile: '', licence: '', docExpiry: '' });
  const s = (k: string) => (e: any) => setF({ ...f, [k]: e.target.value });
  const save = () => attempt(() => act('Vendor enlistment', (x) => {
    if (!f.name || !f.contact || !f.mobile || !f.licence || !f.docExpiry) throw new Error('All enlistment fields are required.');
    x.vendors.push({ id: 'V' + Date.now(), ...f, status: 'Pending' });
    onClose(); return `Vendor ${f.name} submitted for enlistment`;
  }), 'Vendor submitted (status Pending).');
  return (
    <Modal title="Vendor enlistment" onClose={onClose}>
      <div className="form">
        <Field label="Vendor name" req><Inp value={f.name} onChange={s('name')} /></Field>
        <Field label="Type" req><Sel options={['Transport', 'Trawler / Ghat', 'Other']} value={f.type} onChange={s('type')} /></Field>
        <Field label="Contact person" req><Inp value={f.contact} onChange={s('contact')} /></Field>
        <Field label="Mobile" req><Inp value={f.mobile} onChange={s('mobile')} /></Field>
        <Field label="Trade licence no." req><Inp value={f.licence} onChange={s('licence')} /></Field>
        <Field label="Documents valid to" req><Inp type="date" value={f.docExpiry} onChange={s('docExpiry')} /></Field>
      </div>
      <div className="actions"><Btn kind="s" onClick={onClose}>Cancel</Btn><Btn onClick={save}>Submit</Btn></div>
    </Modal>
  );
}
