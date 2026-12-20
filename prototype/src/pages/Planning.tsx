import React, { useState } from 'react';
import { useDB, act } from '../data/store';
import { planningChain } from '../data/derive';
import { fmt, STD_RATE, PRODUCTS, PRODUCT_LABEL, todayISO } from '../data/calc';
import { Page, Card, Btn, Modal, Field, Inp, Sel, attempt, ViewOnly, Badge, num } from '../ui';

export default function Planning({ code, canEdit }: any) {
  const db = useDB();
  const c = db.companies[code];
  const period = todayISO().slice(0, 7);
  const ch = planningChain(c, period);
  const [dm, setDm] = useState(false);
  const [pl, setPl] = useState(false);
  const [edit, setEdit] = useState<any>(null);
  const T = (k: string) => ch.rows.reduce((s: number, r: any) => s + r[k], 0);
  const today = todayISO();
  const dim = new Date(+period.slice(0, 4), +period.slice(5, 7), 0).getDate();
  const left = dim - new Date().getDate() + 1;
  return (
    <Page title="SKU Demand & Production Planning" sub={`Demand → Demand Against Production → Production Against Supply → Actual Production · ${period}`}
      right={canEdit && <><Btn kind="s" onClick={() => setPl(true)}>+ Plan line (mill-hours)</Btn><Btn onClick={() => setDm(true)}>+ SKU demand</Btn></>}>
      {!canEdit && <ViewOnly />}
      <div className="flow"><span className="on">SKU-wise Demand</span><i>→</i><span className="on">Demand Against Production</span><i>→</i><span className="on">Production Against Supply</span><i>→</i><span className="on">Actual Production (calculated)</span></div>
      <div className="tiles">
        <div className="tile"><div className="tile-l">Demand (month)</div><div className="tile-v">{fmt(T('qty'), 0)}<span>MT</span></div></div>
        <div className="tile"><div className="tile-l">Planned (DAP)</div><div className="tile-v">{fmt(T('planned'), 0)}<span>MT</span></div></div>
        <div className="tile"><div className="tile-l">Supplied (PAS, DN gate-out)</div><div className="tile-v">{fmt(T('supplied'), 0)}<span>MT</span></div></div>
        <div className="tile g"><div className="tile-l">Actual production (calculated)</div><div className="tile-v">{fmt(T('actual'), 0)}<span>MT</span></div><div className="tile-s">Need/day to meet demand: {fmt(Math.max(0, T('qty') - T('supplied')) / left, 0)} MT</div></div>
      </div>
      <Card title="SKU planning chain">
        <table className="t"><thead><tr><th>SKU</th><th>Pack</th><th>Bag</th><th className="n">Demand</th><th className="n">Planned (DAP)</th><th className="n">Supplied (PAS)</th><th className="n">Actual (AP)</th><th className="n">Unplanned</th><th className="n">Unsupplied</th><th className="n">Attainment</th>{canEdit && <th />}</tr></thead>
          <tbody>{ch.rows.map((r: any) => (
            <tr key={r.id}><td><b>{r.sku}</b></td><td>{r.pack}</td><td>{r.bag || '—'}</td><td className="n">{fmt(r.qty, 0)}</td><td className="n">{fmt(r.planned, 0)}</td><td className="n">{fmt(r.supplied, 0)}</td><td className="n"><b>{fmt(r.actual, 0)}</b></td>
              <td className="n">{fmt(r.unplanned, 0)}</td><td className="n">{fmt(r.unsupplied, 0)}</td><td className="n">{fmt(r.attainment, 0)}%</td>{canEdit && <td className="actions-cell"><Btn kind="s" className="btn s sm" onClick={() => setEdit(r)}>Edit</Btn><Btn kind="s" className="btn s sm" onClick={() => attempt(() => act('SKU demand removed', (x) => { x.skuDemand = x.skuDemand.filter((d: any) => d.id !== r.id); return `Demand ${r.key} removed`; }), 'Demand line removed.')}>Delete</Btn></td>}</tr>))}
            <tr className="tot"><td colSpan={3}>Total</td><td className="n">{fmt(T('qty'), 0)}</td><td className="n">{fmt(T('planned'), 0)}</td><td className="n">{fmt(T('supplied'), 0)}</td><td className="n">{fmt(T('actual'), 0)}</td><td className="n">{fmt(T('unplanned'), 0)}</td><td className="n">{fmt(T('unsupplied'), 0)}</td><td />{canEdit && <td />}</tr>
          </tbody></table>
        <div className="hint" style={{ marginTop: 12, marginBottom: 0 }}>
          <b>Actual Production</b> = Production Against Supply + closing FG stock − opening FG stock (silo + packed bags). Reconciliation with CCR measured output this month:
          PCC {fmt(ch.measured.PCC, 0)} MT · OPC {fmt(ch.measured.OPC, 0)} MT. {Math.abs(T('actual') - (ch.measured.PCC + ch.measured.OPC)) / Math.max(1, ch.measured.PCC + ch.measured.OPC) > 0.05
            ? <Badge tone="a">Variance above 5% — check stock and dispatch records</Badge> : <Badge tone="g">Within tolerance</Badge>}
        </div>
      </Card>
      <Card title={`Today's production plan (${today})`} className="" right={<span className="muted" style={{ fontSize: 13 }}>Planned MT = hours × standard rate · max 24 h per mill per day</span>}>
        <table className="t"><thead><tr><th>Mill</th><th>Product</th><th className="n">Hours</th><th className="n">Std rate</th><th className="n">Planned MT</th>{canEdit && <th />}</tr></thead>
          <tbody>{c.planLines.filter((p: any) => p.date === today).map((p: any) => <tr key={p.id}><td>{p.mill}</td><td>{PRODUCT_LABEL[p.product]}</td><td className="n">{p.hours}</td><td className="n">{STD_RATE[p.mill]?.[p.product]}</td><td className="n">{fmt(p.hours * (STD_RATE[p.mill]?.[p.product] || 0), 0)}</td>{canEdit && <td><Btn kind="s" className="btn s sm" disabled={!!(c.dayClose || {})[today]} onClick={() => attempt(() => act('Plan line removed', (x) => { if ((x.dayClose || {})[today]) throw new Error('The day is closed.'); x.planLines = x.planLines.filter((y: any) => y.id !== p.id); return `Plan line ${p.mill} ${p.product} removed`; }), 'Plan line removed.')}>Delete</Btn></td>}</tr>)}</tbody></table>
      </Card>
      {dm && <DemandForm c={c} period={period} onClose={() => setDm(false)} />}
      {pl && <PlanForm c={c} onClose={() => setPl(false)} />}
      {edit && <EditDemand d={edit} onClose={() => setEdit(null)} />}
    </Page>
  );
}

function DemandForm({ period, onClose }: any) {
  const [f, setF] = useState<any>({ period, sku: 'PCC', pack: 'Bag', bag: 'Stitch', unit: 'MT', qty: '' });
  const s = (k: string) => (e: any) => setF({ ...f, [k]: e.target.value });
  const save = () => attempt(() => act('SKU demand added', (c) => {
    const q = num(f.qty);
    if (!(q > 0)) throw new Error('Demand quantity must be greater than 0.');
    if (f.pack === 'Bag' && !f.bag) throw new Error('Bag classification (Stitch / Paste) is required for Bag.');
    const mt = f.pack === 'Bag' && f.unit === 'Bags' ? q / 20 : q;
    const ex = c.skuDemand.find((d: any) => d.period === f.period && d.sku === f.sku && d.pack === f.pack && (d.bag || '') === (f.pack === 'Bag' ? f.bag : ''));
    if (ex) ex.qty += mt; else c.skuDemand.push({ id: 'D' + Date.now(), period: f.period, sku: f.sku, pack: f.pack, bag: f.pack === 'Bag' ? f.bag : '', qty: mt });
    onClose();
    return `Demand ${f.sku}-${f.pack}${f.pack === 'Bag' ? '-' + f.bag : ''} +${mt} MT for ${f.period}`;
  }), 'Demand saved.');
  return (
    <Modal title="SKU-wise demand" onClose={onClose}>
      <div className="form">
        <Field label="Demand period" req><Inp type="month" value={f.period} onChange={s('period')} /></Field>
        <Field label="SKU type" req><Sel options={['PCC', 'OPC']} value={f.sku} onChange={s('sku')} /></Field>
        <Field label="Pack classification" req><Sel options={['Bag', 'Bulk']} value={f.pack} onChange={(e: any) => setF({ ...f, pack: e.target.value, unit: 'MT' })} /></Field>
        {f.pack === 'Bag' && <Field label="Bag classification" req><Sel options={['Stitch', 'Paste']} value={f.bag} onChange={s('bag')} /></Field>}
        <Field label="Demand quantity" req hint={f.pack === 'Bag' ? '20 bags = 1 MT' : 'Bulk is entered in MT'}><Inp type="number" min="0" value={f.qty} onChange={s('qty')} /></Field>
        {f.pack === 'Bag' && <Field label="Unit"><Sel options={['MT', 'Bags']} value={f.unit} onChange={s('unit')} /></Field>}
      </div>
      <div className="actions"><Btn kind="s" onClick={onClose}>Cancel</Btn><Btn onClick={save}>Save demand</Btn></div>
    </Modal>
  );
}

function PlanForm({ c, onClose }: any) {
  const [f, setF] = useState<any>({ mill: 'Mill-3', product: 'PCC', hours: 8 });
  const s = (k: string) => (e: any) => setF({ ...f, [k]: e.target.value });
  const today = todayISO();
  const prods = PRODUCTS.filter((p) => STD_RATE[f.mill]?.[p]);
  const save = () => attempt(() => act('Plan line added', (x) => {
    const h = num(f.hours);
    if (!(h > 0)) throw new Error('Planned hours must be greater than 0.');
    const used = x.planLines.filter((p: any) => p.date === today && p.mill === f.mill).reduce((a: number, p: any) => a + p.hours, 0);
    if (used + h > 24) throw new Error(`${f.mill} already has ${used} h planned today; the plan cannot exceed 24 h per mill per day.`);
    x.planLines.push({ id: 'P' + Date.now(), date: today, mill: f.mill, product: f.product, hours: h });
    onClose();
    return `Plan ${f.mill} ${f.product} ${h} h`;
  }), 'Plan line added.');
  return (
    <Modal title="Plan line for today" onClose={onClose}>
      <div className="form">
        <Field label="Mill" req><Sel options={c.mills.map((m: any) => m.code)} value={f.mill} onChange={(e: any) => setF({ ...f, mill: e.target.value, product: 'PCC' })} /></Field>
        <Field label="Product" req><Sel options={prods.map((p) => ({ value: p, label: PRODUCT_LABEL[p] }))} value={f.product} onChange={s('product')} /></Field>
        <Field label="Planned hours" req hint={`Std rate ${STD_RATE[f.mill]?.[f.product] || '—'} MT/h → ${fmt((STD_RATE[f.mill]?.[f.product] || 0) * (num(f.hours) || 0), 0)} MT`}><Inp type="number" value={f.hours} onChange={s('hours')} /></Field>
      </div>
      <div className="actions"><Btn kind="s" onClick={onClose}>Cancel</Btn><Btn onClick={save}>Add</Btn></div>
    </Modal>
  );
}

function EditDemand({ d, onClose }: any) {
  const [q, setQ] = useState<any>(d.qty);
  const save = () => attempt(() => act('SKU demand edited', (x) => {
    const v = num(q); if (!(v > 0)) throw new Error('Demand quantity must be greater than 0.');
    const row = x.skuDemand.find((y: any) => y.id === d.id); const old = row.qty; row.qty = v;
    onClose(); return `Demand ${d.key}: ${old} → ${v} MT`;
  }), 'Demand updated.');
  return <Modal title={`Edit demand — ${d.sku} ${d.pack}${d.bag ? ' ' + d.bag : ''}`} onClose={onClose}><Field label="Demand quantity (MT)" req><Inp type="number" value={q} onChange={(e: any) => setQ(e.target.value)} /></Field><div className="actions"><Btn kind="s" onClick={onClose}>Cancel</Btn><Btn onClick={save}>Save</Btn></div></Modal>;
}
