import React, { useState } from 'react';
import { useDB, act, stockOf, raiseApproval, user } from '../data/store';
import { fmt, todayISO, dmy, FEEDERS, PRODUCTS, PRODUCT_LABEL, STD_RATE, GRADES, TRAMP } from '../data/calc';
import { Page, Card, Btn, Badge, Modal, Field, Inp, Sel, attempt, Tabs, num } from '../ui';

const PH = 'Plant Head', ST = 'Store Manager', LAB = 'Lab & QC Manager', LOG = 'Logistics & Distribution Manager', SEC = 'Security Operator';
const UOMS = ['MT', 'kg', 'KG', 'kgs', 'Pcs', 'pcs', 'Set', 'Ltr', 'Bag', 'pair', 'ft', 'mtr', 'Nos', 'Pkt', 'GL'];
const CLASSES = ['Own Vehicle', 'Hire Vehicle', 'Party Vehicle / Party Troller', 'Depo Troller'];

export default function MasterData({ code, role }: any) {
  const db = useDB();
  const c = db.companies[code];
  const tabs = ['Items', 'Parties & Sales Orders', 'Vehicles & places', ...(code === 'ACL' ? ['Recipes', 'Cement specification'] : ['Grade specification']), 'Production masters', 'Departments & reason codes'];
  const [tab, setTab] = useState(tabs[0]);
  const [m, setM] = useState<any>(null);
  const close = () => setM(null);
  const can = (...r: string[]) => r.includes(role);
  return (
    <Page title="Master Data" sub="The single source for codes, units, parties, vehicles, recipes and specifications used by every form. Used records are deactivated, never deleted; every change is audited.">
      <Tabs tabs={tabs} value={tab} onChange={setTab} />
      {tab === 'Items' && (
        <Card title={`Item master (${c.items.length})`} right={can(ST, PH) && <Btn onClick={() => setM(<ItemForm c={c} code={code} onClose={close} />)}>+ New item</Btn>}>
          <table className="t"><thead><tr><th>Item code</th><th>Item name</th><th>Category</th>{code === 'AIL' && <th>Non-Ferrous class</th>}<th>UOM</th><th className="n">Safety level</th><th className="n">Available</th><th>Status</th><th /></tr></thead>
            <tbody>{c.items.map((i: any) => <tr key={i.code}><td>{i.code}</td><td>{i.name}</td><td>{i.cat}</td>{code === 'AIL' && <td>{i.nf ? `${i.nf.category} · ${i.nf.material}` : '—'}</td>}<td>{i.uom}</td><td className="n">{fmt(i.safety, 0)}</td><td className="n">{fmt(stockOf(c, i.code), i.uom === 'MT' ? 1 : 0)}</td><td><Badge tone={i.inactive ? 'n' : 'g'}>{i.inactive ? 'Inactive' : 'Active'}</Badge></td>
              <td>{can(ST, PH) && <Btn kind="s" className="btn s sm" onClick={() => setM(<ItemForm c={c} code={code} item={i} onClose={close} />)}>Edit</Btn>}</td></tr>)}</tbody></table>
        </Card>
      )}
      {tab === 'Parties & Sales Orders' && (
        <div className="grid">
          <Card title="Sales Orders (entered or imported from the sales system)" right={can(LOG, PH) && <div className="page-r"><Btn kind="s" onClick={() => setM(<SOImport onClose={close} />)}>Import (CSV)</Btn><Btn onClick={() => setM(<SOForm c={c} code={code} onClose={close} />)}>+ Sales Order</Btn></div>}>
            <table className="t"><thead><tr><th>SO no.</th><th>Party</th><th>Address</th><th>Product</th><th className="n">Ordered</th><th className="n">Delivered</th><th className="n">Balance</th><th>Valid to</th></tr></thead>
              <tbody>{c.salesOrders.map((o: any) => { const ord = o.qtyBags ?? o.bulkMT ?? o.qtyMT, del = o.deliveredBags ?? o.deliveredMT, u = o.qtyBags != null ? 'bags' : 'MT'; return <tr key={o.no}><td>{o.no}</td><td>{o.party}</td><td>{o.address}</td><td>{PRODUCT_LABEL[o.product] || o.product}{o.bag ? ` · ${o.bag}` : ''}</td><td className="n">{fmt(ord, 0)} {u}</td><td className="n">{fmt(del, 1)}</td><td className="n"><b>{fmt(ord - del, 1)}</b></td><td>{o.valid < todayISO() ? <Badge tone="r">expired {dmy(o.valid)}</Badge> : dmy(o.valid)}</td></tr>; })}</tbody></table>
          </Card>
          <Card title={`Parties (${(c.parties || []).length})`} right={can(LOG, PH, ST) && <Btn kind="s" onClick={() => setM(<SimpleAdd title="New party" label="Party name" onSave={(x: any, v: string) => { if ((x.parties || []).includes(v)) throw new Error('Party already exists.'); x.parties = [...(x.parties || []), v]; return `Party ${v} added`; }} onClose={close} />)}>+ Party</Btn>}>
            <div>{(c.parties || []).map((p: string) => <span key={p} className="chip lg">{p}</span>)}</div>
          </Card>
        </div>
      )}
      {tab === 'Vehicles & places' && (
        <div className="grid g2">
          <Card title={`Vehicles (${c.vehicles.length})`} right={can(LOG, SEC, PH) && <Btn onClick={() => setM(<VehicleForm c={c} onClose={close} />)}>+ Vehicle</Btn>}>
            <table className="t"><thead><tr><th>Vehicle no.</th><th>Class</th><th>Vendor</th><th className="n">Capacity t</th></tr></thead>
              <tbody>{c.vehicles.map((v: any) => <tr key={v.no}><td>{v.no}</td><td>{v.class}</td><td>{c.vendors.find((x: any) => x.id === v.vendor)?.name || '—'}</td><td className="n">{v.capacity}</td></tr>)}</tbody></table>
          </Card>
          <Card title={`Ghats / delivery places (${c.ghats.length})`} right={can(LOG, PH) && <Btn kind="s" onClick={() => setM(<SimpleAdd title="New Ghat / place" label="Name" onSave={(x: any, v: string) => { if (x.ghats.includes(v)) throw new Error('Already exists.'); x.ghats.push(v); return `Place ${v} added`; }} onClose={close} />)}>+ Place</Btn>}>
            <div>{c.ghats.map((g: string) => <span key={g} className="chip lg">{g}</span>)}</div>
          </Card>
        </div>
      )}
      {tab === 'Recipes' && (
        <Card title="Recipe versions (proposed by Lab & QC, approved by the Plant Head)" right={can(LAB) && <Btn onClick={() => setM(<RecipeForm c={c} onClose={close} />)}>+ Propose recipe version</Btn>}>
          <table className="t"><thead><tr><th>Version</th><th>Product</th><th>Mills</th>{FEEDERS.map((f) => <th key={f} className="n">{f} %</th>)}<th className="n">Σ</th><th>Effective</th><th>Status</th></tr></thead>
            <tbody>{c.recipes.map((r: any) => <tr key={r.id}><td>{r.id}</td><td>{PRODUCT_LABEL[r.product]}</td><td>{r.mills.join(', ')}</td>{FEEDERS.map((f) => <td key={f} className="n">{r.mix[f]}</td>)}<td className="n">{fmt(FEEDERS.reduce((s, f) => s + (+r.mix[f] || 0), 0), 1)}</td><td>{dmy(r.from)}</td><td><Badge tone={r.status === 'Active' ? 'g' : r.status === 'Pending approval' ? 'a' : 'n'}>{r.status}</Badge></td></tr>)}</tbody></table>
        </Card>
      )}
      {tab === 'Cement specification' && (
        <Card title="Cement product specification" right={can(LAB) && <Btn onClick={() => setM(<SpecForm c={c} onClose={close} />)}>Request limit change</Btn>}>
          <table className="t"><thead><tr><th>Parameter</th><th className="n">Min</th><th className="n">Max</th><th>Pending change</th></tr></thead>
            <tbody>{Object.entries(c.cementSpec).map(([k, v]: any) => { const p = c.approvals.find((a: any) => a.onApprove?.kind === 'cement-spec' && a.onApprove.param === k && a.status === 'Pending'); return <tr key={k}><td>{k}</td><td className="n">{v[0]}</td><td className="n">{v[1]}</td><td>{p ? <Badge tone="a">{p.onApprove.value.join(' – ')} awaiting Plant Head</Badge> : '—'}</td></tr>; })}</tbody></table>
        </Card>
      )}
      {tab === 'Grade specification' && (
        <Card title="Rebar grade limits — internal / BDS ISO 6935-2:2016 (standard-controlled, read-only)">
          <table className="t"><thead><tr><th>Grade</th>{['C', 'Mn', 'Si', 'S', 'P', 'CE'].map((k) => <th key={k}>{k} %</th>)}</tr></thead>
            <tbody>{Object.values(GRADES).map((v: any) => <tr key={v.label}><td><b>{v.label}</b></td>{['C', 'Mn', 'Si', 'S', 'P', 'CE'].map((k) => <td key={k}>{v[k][0] != null ? `${v[k][0]}–${v[k][1]}` : v[k][1]} / {v[k][2]}</td>)}</tr>)}</tbody></table>
          <p className="muted" style={{ fontSize: 13 }}>Tramp: {Object.entries(TRAMP).map(([k, v]) => `${k} ≤ ${v}`).join(' · ')} · sum ≤ 0.90 · Cu index ≤ 0.65.</p>
        </Card>
      )}
      {tab === 'Production masters' && (code === 'ACL' ? (
        <div className="grid g2">
          <Card title="Mills and standard rates (MT/h)">
            <table className="t"><thead><tr><th>Mill</th><th>Unit</th>{PRODUCTS.map((p) => <th key={p} className="n">{PRODUCT_LABEL[p]}</th>)}</tr></thead>
              <tbody>{c.mills.map((m: any) => <tr key={m.code}><td>{m.code}</td><td>{m.unit}</td>{PRODUCTS.map((p) => <td key={p} className="n">{STD_RATE[m.code][p] ?? '—'}</td>)}</tr>)}</tbody></table>
          </Card>
          <Card title="Silos">
            <table className="t"><thead><tr><th>Silo</th><th>Product</th><th className="n">Capacity MT</th></tr></thead>
              <tbody>{c.silos.map((s: any) => <tr key={s.code}><td>{s.code}</td><td>{PRODUCT_LABEL[s.product]}</td><td className="n">{fmt(s.capacity, 0)}</td></tr>)}</tbody></table>
          </Card>
        </div>
      ) : (
        <Card title="Furnaces">
          <table className="t"><thead><tr><th>Furnace code</th><th>Shop-floor name</th><th>Type</th><th className="n">Capacity MT</th></tr></thead>
            <tbody>{c.furnaces.map((f: any) => <tr key={f.code}><td>{f.code}</td><td>{f.display}</td><td>{f.type}</td><td className="n">{f.capacity}</td></tr>)}</tbody></table>
        </Card>
      ))}
      {tab === 'Departments & reason codes' && (
        <div className="grid g2">
          <Card title="Departments" right={can(PH) && <Btn kind="s" onClick={() => setM(<SimpleAdd title="New department" label="Department" onSave={(x: any, v: string) => { if (x.departments.includes(v)) throw new Error('Already exists.'); x.departments.push(v); return `Department ${v} added`; }} onClose={close} />)}>+ Department</Btn>}>
            <div>{c.departments.map((d: string) => <span key={d} className="chip lg">{d}</span>)}</div>
          </Card>
          <Card title="Downtime reason codes">
            {c.reasonCodes ? Object.entries(c.reasonCodes).map(([k, v]: any) => <div key={k} style={{ marginBottom: 8 }}><b style={{ fontSize: 13 }}>{k}</b><div>{v.map((r: string) => <span key={r} className="chip">{r}</span>)}</div></div>) : <div className="empty">Stage stoppages use free reason text at AIL.</div>}
          </Card>
        </div>
      )}
      {m}
    </Page>
  );
}

function SimpleAdd({ title, label, onSave, onClose }: any) {
  const [v, setV] = useState('');
  const save = () => attempt(() => act(title, (x) => { if (!v.trim()) throw new Error(`${label} is required.`); const r = onSave(x, v.trim()); onClose(); return r; }), 'Saved.');
  return <Modal title={title} onClose={onClose}><Field label={label} req><Inp value={v} onChange={(e: any) => setV(e.target.value)} autoFocus /></Field><div className="actions"><Btn kind="s" onClick={onClose}>Cancel</Btn><Btn onClick={save}>Save</Btn></div></Modal>;
}

function ItemForm({ c, code, item, onClose }: any) {
  const [f, setF] = useState<any>(item ? { ...item, nfCat: item.nf?.category || '', nfMat: item.nf?.material || '', inactive: !!item.inactive } : { code: '', name: '', uom: 'Pcs', cat: '', safety: 0, nfCat: '', nfMat: '', inactive: false });
  const s = (k: string) => (e: any) => setF({ ...f, [k]: e.target.value });
  const cats = [...new Set(c.items.map((i: any) => i.cat))] as string[];
  const save = () => attempt(() => act(item ? 'Item edited' : 'Item created', (x) => {
    if (!f.code.trim() || !f.name.trim() || !f.uom || !f.cat.trim()) throw new Error('Item code, name, UOM and category are required.');
    if (!item && x.items.some((i: any) => i.code === f.code.trim())) throw new Error('Item code must be unique within the company.');
    if (!item && x.items.some((i: any) => i.name.toLowerCase() === f.name.trim().toLowerCase())) throw new Error('An item with this name already exists.');
    if (!(num(f.safety) >= 0)) throw new Error('Safety level must be 0 or more.');
    if (f.nfCat && !f.nfMat.trim()) throw new Error('Material type is required for Non-Ferrous items.');
    const rec: any = { code: f.code.trim(), name: f.name.trim(), uom: f.uom, cat: f.nfCat ? 'Non-Ferrous' : f.cat.trim(), safety: num(f.safety), inactive: f.inactive === true || f.inactive === 'true', ...(f.nfCat ? { nf: { category: f.nfCat, material: f.nfMat.trim() } } : {}) };
    if (item) { const it = x.items.find((i: any) => i.code === item.code); if (it.uom !== rec.uom && x.movements.some((mv: any) => mv.item === it.code)) throw new Error('UOM cannot change after stock movements exist.'); Object.assign(it, rec); if (!f.nfCat) delete it.nf; }
    else x.items.push(rec);
    onClose(); return `${item ? 'Edited' : 'Created'} item ${rec.code} · ${rec.name}`;
  }), 'Item saved.');
  return (
    <Modal title={item ? `Edit item ${item.code}` : 'New item'} onClose={onClose} wide>
      <div className="form">
        <Field label="Item code" req><Inp value={f.code} onChange={s('code')} readOnly={!!item} /></Field>
        <Field label="Item name" req><Inp value={f.name} onChange={s('name')} /></Field>
        <Field label="Category" req hint="Choose or type a new category"><Inp list="cats" value={f.cat} onChange={s('cat')} /><datalist id="cats">{cats.map((x) => <option key={x} value={x} />)}</datalist></Field>
        <Field label="Unit of measurement" req><Sel options={UOMS} value={f.uom} onChange={s('uom')} /></Field>
        <Field label="Safety stock level"><Inp type="number" value={f.safety} onChange={s('safety')} /></Field>
        <Field label="Status"><Sel options={[{ value: 'false', label: 'Active' }, { value: 'true', label: 'Inactive (no new transactions)' }]} value={String(f.inactive)} onChange={s('inactive')} /></Field>
        {code === 'AIL' && <Field label="Non-Ferrous category" hint="AIL only"><Sel placeholder="— not Non-Ferrous —" options={c.nfCategories} value={f.nfCat} onChange={s('nfCat')} /></Field>}
        {code === 'AIL' && f.nfCat && <Field label="Material type" req><Inp value={f.nfMat} onChange={s('nfMat')} /></Field>}
      </div>
      <div className="actions"><Btn kind="s" onClick={onClose}>Cancel</Btn><Btn onClick={save}>Save item</Btn></div>
    </Modal>
  );
}

function SOForm({ c, code, onClose }: any) {
  const [f, setF] = useState<any>({ no: '', party: (c.parties || [])[0] || '', address: '', product: code === 'ACL' ? 'PCC' : 'Rebar', pack: 'Bag', bag: 'Stitch', qty: '', valid: todayISO() });
  const s = (k: string) => (e: any) => setF({ ...f, [k]: e.target.value });
  const save = () => attempt(() => act('Sales Order added', (x) => {
    if (!f.no.trim() || !f.party || !f.address.trim()) throw new Error('SO number, party and address are required.');
    if (x.salesOrders.some((o: any) => o.no === f.no.trim())) throw new Error('Sales Order number already exists.');
    const q = num(f.qty); if (!(q > 0)) throw new Error('Quantity must be greater than 0.');
    if (f.valid < todayISO()) throw new Error('Validity date cannot be in the past.');
    const base = { no: f.no.trim(), party: f.party, address: f.address.trim(), product: f.product, valid: f.valid };
    x.salesOrders.unshift(code === 'ACL' ? (f.pack === 'Bag' ? { ...base, bag: f.bag, qtyBags: q, deliveredBags: 0 } : { ...base, bulkMT: q, deliveredMT: 0 }) : { ...base, qtyMT: q, deliveredMT: 0 });
    onClose(); return `Sales Order ${f.no} for ${f.party}`;
  }), 'Sales Order added.');
  return (
    <Modal title="New Sales Order" onClose={onClose}>
      <div className="form">
        <Field label="SO number" req><Inp value={f.no} onChange={s('no')} placeholder={code === 'ACL' ? 'ACL/2026/24400' : 'AIL/2026/SO-1200'} /></Field>
        <Field label="Party" req><Sel options={c.parties || []} value={f.party} onChange={s('party')} /></Field>
        <Field label="Delivery address" req><Inp value={f.address} onChange={s('address')} /></Field>
        {code === 'ACL' ? <Field label="Product" req><Sel options={PRODUCTS.map((p) => ({ value: p, label: PRODUCT_LABEL[p] }))} value={f.product} onChange={s('product')} /></Field> : <Field label="Product" req><Inp value={f.product} onChange={s('product')} /></Field>}
        {code === 'ACL' && <Field label="Pack" req><Sel options={['Bag', 'Bulk']} value={f.pack} onChange={s('pack')} /></Field>}
        {code === 'ACL' && f.pack === 'Bag' && <Field label="Bag type" req><Sel options={['Stitch', 'Paste']} value={f.bag} onChange={s('bag')} /></Field>}
        <Field label={`Quantity (${code === 'ACL' && f.pack === 'Bag' ? 'bags' : 'MT'})`} req><Inp type="number" value={f.qty} onChange={s('qty')} /></Field>
        <Field label="Valid to" req><Inp type="date" value={f.valid} onChange={s('valid')} /></Field>
      </div>
      <div className="actions"><Btn kind="s" onClick={onClose}>Cancel</Btn><Btn onClick={save}>Save</Btn></div>
    </Modal>
  );
}

function SOImport({ onClose }: any) {
  const [txt, setTxt] = useState('');
  const save = () => attempt(() => act('Sales Orders imported', (x) => {
    const lines = txt.split('\n').map((l) => l.trim()).filter(Boolean);
    if (!lines.length) throw new Error('Paste at least one line.');
    let n = 0;
    lines.forEach((l, i) => {
      const [no, party, address, product, pack, bag, qty, valid] = l.split(',').map((v) => v.trim());
      if (!no || !party || !(+qty > 0) || !valid) throw new Error(`Line ${i + 1}: expected SO no, party, address, product, pack, bag, qty, valid-to.`);
      if (x.salesOrders.some((o: any) => o.no === no)) return;
      if (!(x.parties || []).includes(party)) x.parties = [...(x.parties || []), party];
      x.salesOrders.push(pack === 'Bulk' || !pack ? { no, party, address, product, bulkMT: +qty, deliveredMT: 0, valid, ...(pack ? {} : { qtyMT: +qty }) } : { no, party, address, product, bag, qtyBags: +qty, deliveredBags: 0, valid });
      n++;
    });
    onClose(); return `${n} Sales Order(s) imported`;
  }), 'Import complete.');
  return (
    <Modal title="Import Sales Orders (CSV)" onClose={onClose} wide>
      <p className="hint">One line per order: <code>SO no, party, address, product, pack (Bag/Bulk), bag (Stitch/Paste), qty, valid-to (yyyy-mm-dd)</code>. Existing SO numbers are skipped.</p>
      <textarea className="inp" rows={6} value={txt} onChange={(e) => setTxt(e.target.value)} placeholder="ACL/2026/24410, Rahman Traders, Narayanganj, PCC, Bag, Stitch, 3000, 2026-12-31" />
      <div className="actions"><Btn kind="s" onClick={onClose}>Cancel</Btn><Btn onClick={save}>Import</Btn></div>
    </Modal>
  );
}

function VehicleForm({ c, onClose }: any) {
  const [f, setF] = useState<any>({ no: '', class: CLASSES[0], vendor: '', capacity: '' });
  const s = (k: string) => (e: any) => setF({ ...f, [k]: e.target.value });
  const save = () => attempt(() => act('Vehicle added', (x) => {
    const no = f.no.trim().toUpperCase();
    if (!no || !(num(f.capacity) > 0)) throw new Error('Vehicle number and capacity are required.');
    if (x.vehicles.some((v: any) => v.no === no)) throw new Error('Vehicle already registered.');
    if (f.class === 'Hire Vehicle' && !f.vendor) throw new Error('Hire vehicles must belong to an enlisted vendor.');
    x.vehicles.push({ no, class: f.class, vendor: f.vendor || undefined, capacity: num(f.capacity) });
    onClose(); return `Vehicle ${no} (${f.class})`;
  }), 'Vehicle added.');
  return (
    <Modal title="New vehicle" onClose={onClose}>
      <div className="form">
        <Field label="Vehicle / transportation no." req><Inp value={f.no} onChange={s('no')} /></Field>
        <Field label="Vehicle class" req><Sel options={CLASSES} value={f.class} onChange={s('class')} /></Field>
        <Field label="Vendor" req={f.class === 'Hire Vehicle'}><Sel placeholder="— none —" options={c.vendors.filter((v: any) => v.status === 'Enlisted').map((v: any) => ({ value: v.id, label: v.name }))} value={f.vendor} onChange={s('vendor')} /></Field>
        <Field label="Capacity (t)" req><Inp type="number" value={f.capacity} onChange={s('capacity')} /></Field>
      </div>
      <div className="actions"><Btn kind="s" onClick={onClose}>Cancel</Btn><Btn onClick={save}>Save</Btn></div>
    </Modal>
  );
}

function RecipeForm({ c, onClose }: any) {
  const [f, setF] = useState<any>({ product: 'PCC', mills: ['Mill-3'], reason: '', mix: Object.fromEntries(FEEDERS.map((k) => [k, ''])) });
  const sum = FEEDERS.reduce((a, k) => a + (num(f.mix[k]) || 0), 0);
  const toggle = (m: string) => setF({ ...f, mills: f.mills.includes(m) ? f.mills.filter((x: string) => x !== m) : [...f.mills, m] });
  const save = () => attempt(() => act('Recipe proposed', (x) => {
    if (!f.mills.length) throw new Error('Select at least one mill.');
    if (f.mills.some((m: string) => !STD_RATE[m][f.product])) throw new Error('One of the selected mills does not make this product.');
    if (Math.abs(sum - 100) > 0.05) throw new Error(`Recipe must total 100.0% (now ${fmt(sum, 1)}%).`);
    if (FEEDERS.some((k) => num(f.mix[k]) < 0 || num(f.mix[k]) > 100)) throw new Error('Each component must be between 0 and 100%.');
    if (!f.reason.trim()) throw new Error('Reason / trial reference is required.');
    const n = x.recipes.filter((r: any) => r.product === f.product).length + 1;
    const id = `R-${f.product.replace(/[^A-Z]/gi, '')}-${f.mills.map((m: string) => m.replace('Mill-', '')).join('')}-v${n}`;
    x.recipes.unshift({ id, product: f.product, mills: f.mills, mix: Object.fromEntries(FEEDERS.map((k) => [k, num(f.mix[k]) || 0])), status: 'Pending approval', from: todayISO(), reason: f.reason });
    raiseApproval(x, { type: 'Recipe change', ref: id, title: `${PRODUCT_LABEL[f.product]} on ${f.mills.join(', ')}: ${FEEDERS.map((k) => `${k} ${num(f.mix[k]) || 0}`).join(' / ')} — ${f.reason}`, chain: ['Plant Head'], onApprove: { kind: 'recipe', id } });
    onClose(); return `Recipe ${id} proposed`;
  }), 'Recipe proposed and sent to the Plant Head.');
  return (
    <Modal title="Propose recipe version" onClose={onClose} wide>
      <div className="form">
        <Field label="Product" req><Sel options={PRODUCTS.map((p) => ({ value: p, label: PRODUCT_LABEL[p] }))} value={f.product} onChange={(e: any) => setF({ ...f, product: e.target.value })} /></Field>
        <Field label="Mills" req><div style={{ display: 'flex', gap: 12, paddingTop: 8 }}>{c.mills.map((m: any) => <label key={m.code} style={{ fontSize: 14 }}><input type="checkbox" checked={f.mills.includes(m.code)} onChange={() => toggle(m.code)} /> {m.code}</label>)}</div></Field>
        {FEEDERS.map((k) => <Field key={k} label={`${k} (%)`} req><Inp type="number" step="0.1" value={f.mix[k]} onChange={(e: any) => setF({ ...f, mix: { ...f.mix, [k]: e.target.value } })} /></Field>)}
        <Field label="Total"><Inp readOnly value={`${fmt(sum, 1)} %`} style={{ color: Math.abs(sum - 100) > 0.05 ? '#c62828' : '#2e7d32', fontWeight: 600 }} /></Field>
        <Field label="Reason / new-proportion trial reference" req><Inp value={f.reason} onChange={(e: any) => setF({ ...f, reason: e.target.value })} /></Field>
      </div>
      <div className="actions"><Btn kind="s" onClick={onClose}>Cancel</Btn><Btn onClick={save}>Submit for approval</Btn></div>
    </Modal>
  );
}

function SpecForm({ c, onClose }: any) {
  const keys = Object.keys(c.cementSpec);
  const [f, setF] = useState<any>({ param: keys[0], min: c.cementSpec[keys[0]][0], max: c.cementSpec[keys[0]][1], reason: '' });
  const save = () => attempt(() => act('Specification change requested', (x) => {
    const lo = num(f.min), hi = num(f.max);
    if (!(lo >= 0) || !(hi > lo)) throw new Error('Max must be greater than min.');
    if (!f.reason.trim()) throw new Error('Reason (standard / customer requirement) is required.');
    if (x.approvals.some((a: any) => a.onApprove?.kind === 'cement-spec' && a.onApprove.param === f.param && a.status === 'Pending')) throw new Error('A change for this parameter is already pending.');
    raiseApproval(x, { type: 'Specification change', ref: f.param, title: `${f.param}: ${x.cementSpec[f.param].join('–')} → ${lo}–${hi} — ${f.reason}`, chain: ['Plant Head'], onApprove: { kind: 'cement-spec', param: f.param, value: [lo, hi] } });
    onClose(); return `Spec change ${f.param} → ${lo}–${hi} requested`;
  }), 'Change request sent to the Plant Head.');
  return (
    <Modal title="Request specification change" onClose={onClose}>
      <div className="form">
        <Field label="Parameter" req><Sel options={keys} value={f.param} onChange={(e: any) => setF({ ...f, param: e.target.value, min: c.cementSpec[e.target.value][0], max: c.cementSpec[e.target.value][1] })} /></Field>
        <Field label="Current"><Inp readOnly value={c.cementSpec[f.param].join(' – ')} /></Field>
        <Field label="New min" req><Inp type="number" value={f.min} onChange={(e: any) => setF({ ...f, min: e.target.value })} /></Field>
        <Field label="New max" req><Inp type="number" value={f.max} onChange={(e: any) => setF({ ...f, max: e.target.value })} /></Field>
        <Field label="Reason" req><Inp value={f.reason} onChange={(e: any) => setF({ ...f, reason: e.target.value })} /></Field>
      </div>
      <div className="actions"><Btn kind="s" onClick={onClose}>Cancel</Btn><Btn onClick={save}>Send for approval</Btn></div>
    </Modal>
  );
}
