import React, { useState } from 'react';
import { useDB, act, user, stockIn, itemOf } from '../data/store';
import { hm, dmy, todayISO } from '../data/calc';
import { Page, Card, Btn, Badge, Tabs, Inp, attempt } from '../ui';

const me = () => user()?.name || 'System';
export function execute(x: any, a: any, outcome: 'approve' | 'reject') {
  const o = a.onApprove;
  if (!o) return '';
  if (o.kind === 'qcert') {
    const q = x.qcerts.find((y: any) => y.no === o.no);
    if (outcome === 'approve') {
      q.status = 'Approved'; q.lines.forEach((l: any) => stockIn(x, l.item, l.received, `GRN ${q.grn} / ${q.no}`, { procurement: 'Local' }));
      const g = x.grns.find((y: any) => y.no === q.grn); const w = g && x.workOrders.find((y: any) => y.no === g.wo);
      const ind = w?.agi && (x.agiIndents || []).find((y: any) => y.no === w.agi && y.status === 'Open');
      let extra = '';
      if (ind && ind.stage < 5) { const rec = q.lines.reduce((s: number, l: any) => s + l.received, 0); ind.stage = 5; ind.grn = q.grn; ind.received = rec; ind.partial = rec < (ind.ordered || ind.qty); ind.history.push({ stage: 'Received (GRN)', at: new Date().toISOString(), by: me(), ref: `${q.grn} / ${q.no}`, source: 'Store (GRN)', auto: true }); extra = `; ${ind.no} moved to Received (GRN)`; }
      return ` — Stock In posted for ${q.lines.length} line(s)${extra}`;
    }
    q.status = 'Rejected'; return ' — received quantity held for return / replacement (not added to stock)';
  }
  if (o.kind === 'heat-release') {
    const h = x.heats.find((y: any) => y.no === o.heat);
    if (outcome === 'approve') { h.status = 'Approved'; h.deviation = a.id; return ` — heat ${h.no} released under deviation`; }
    return ` — heat ${h.no} stays on HOLD`;
  }
  if (o.kind === 'yard-release') {
    const sh = x.lcShipments.find((y: any) => y.ref === o.ref); const dl = sh.deliveries.find((y: any) => y.id === o.id);
    dl.hold = false;
    if (outcome === 'approve') { dl.stocked = true; stockIn(x, sh.item, dl.dryMT, `${sh.ref} / ${dl.lighter} (dry, deviation ${a.id})`); return ` — ${dl.dryMT} MT dry released to stock under deviation`; }
    dl.rejected = true; return ' — delivery rejected, not added to stock';
  }
  if (o.kind === 'req') {
    const q = x.requisitions.find((y: any) => y.no === o.no);
    q.status = outcome === 'approve' ? 'Approved' : 'Rejected';
    return outcome === 'approve' ? ` — requisition ${q.no} can now be indented or issued` : ` — requisition ${q.no} closed`;
  }
  if (o.kind === 'stock-adjust') {
    const k = x.counts.find((y: any) => y.id === o.id);
    k.status = outcome === 'approve' ? 'Approved' : 'Rejected';
    if (outcome === 'approve' && k.variance !== 0) { x.movements.push({ id: Math.random().toString(36).slice(2, 9), item: k.item, qty: k.variance, type: 'Adjustment', ref: `Physical count ${k.id} (${k.reason})`, date: todayISO() }); return ` — adjustment of ${k.variance} posted`; }
    return outcome === 'approve' ? ' — no variance to post' : ' — book stock unchanged';
  }
  if (o.kind === 'recipe') {
    const r = x.recipes.find((y: any) => y.id === o.id);
    if (outcome === 'approve') {
      x.recipes.forEach((y: any) => { if (y !== r && y.product === r.product && y.status === 'Active' && y.mills.some((m: string) => r.mills.includes(m))) y.status = 'Retired'; });
      r.status = 'Active'; r.from = todayISO(); return ` — ${r.id} active; previous version retired`;
    }
    r.status = 'Rejected'; return ` — ${r.id} rejected`;
  }
  if (o.kind === 'cement-spec') {
    if (outcome === 'approve') { const old = x.cementSpec[o.param]; x.cementSpec[o.param] = o.value; return ` — ${o.param} limits ${old.join('–')} → ${o.value.join('–')}`; }
    return ' — specification unchanged';
  }
  if (o.kind === 'day-close') {
    if (outcome === 'approve') { x.dayClose = x.dayClose || {}; x.dayClose[o.date] = { by: me(), at: new Date().toISOString() }; x.daySubmit[o.date].status = 'Approved'; return ` — day ${o.date} closed and locked`; }
    x.daySubmit[o.date].status = 'Returned'; return ' — day returned to CCR';
  }
  if (o.kind === 'day-reopen') {
    if (outcome === 'approve') { delete x.dayClose[o.date]; if (x.daySubmit?.[o.date]) x.daySubmit[o.date].status = 'Re-opened'; x.dayRevisions = x.dayRevisions || {}; x.dayRevisions[o.date] = (x.dayRevisions[o.date] || 0) + 1; return ` — day ${o.date} re-opened (revision ${x.dayRevisions[o.date]})`; }
    return ' — day stays locked';
  }
  if (o.kind === 'gate-override') {
    const t = x.trips.find((y: any) => y.id === o.trip);
    if (outcome === 'approve') { t.overrideApproved = true; return ` — ${t.vehicle} may leave without DN`; }
    return ` — ${t.vehicle} stays inside`;
  }
  if (o.kind === 'vendor') {
    const v = x.vendors.find((y: any) => y.id === o.id);
    v.status = outcome === 'approve' ? 'Enlisted' : 'Rejected';
    return ` — ${v.name} ${v.status.toLowerCase()}`;
  }
  if (o.kind === 'weight-variance') {
    const t = x.trips.find((y: any) => y.id === o.trip);
    if (outcome === 'approve') { t.varianceApproved = true; return ` — trip ${t.token} may receive its Delivery Note`; }
    return ` — trip ${t.token} remains blocked`;
  }
  return '';
}

export default function Approvals({ code, role }: any) {
  const db = useDB();
  const c = db.companies[code];
  const [tab, setTab] = useState('Waiting');
  const [remarks, setRemarks] = useState<Record<string, string>>({});
  const me = user();
  const list = c.approvals.filter((a: any) => (tab === 'Waiting' ? a.status === 'Pending' : a.status !== 'Pending'));
  const decide = (a: any, decision: 'Approved' | 'Rejected' | 'Returned') => attempt(() => act(`Approval ${decision.toLowerCase()}`, (x) => {
    const ap = x.approvals.find((y: any) => y.id === a.id);
    const next = ap.chain[ap.steps.length];
    if (next !== role) throw new Error(`This step is for the ${next}.`);
    if (ap.raisedBy === me.name) throw new Error('Segregation of duties: you cannot approve a request you raised.');
    if (decision !== 'Approved' && !(remarks[a.id] || '').trim()) throw new Error('A comment is required to reject or return.');
    ap.steps.push({ role, by: me.name, status: decision, at: new Date().toISOString(), remarks: remarks[a.id] || '' });
    let extra = '';
    if (decision === 'Approved' && ap.steps.length === ap.chain.length) { ap.status = 'Approved'; extra = execute(x, ap, 'approve'); }
    else if (decision === 'Rejected') { ap.status = 'Rejected'; extra = execute(x, ap, 'reject'); }
    else if (decision === 'Returned') ap.status = 'Returned';
    return `${ap.id} ${ap.type} (${ap.ref}): ${decision} by ${role}${extra}`;
  }), `Decision recorded.`);
  return (
    <Page title="Approvals" sub="Configurable chains per document type · approve, reject or return with comment · no one approves their own request">
      <Tabs tabs={['Waiting', 'Decided']} value={tab} onChange={setTab} />
      {list.length === 0 && <Card><div className="empty">Nothing here.</div></Card>}
      <div className="grid">
        {list.map((a: any) => {
          const next = a.chain[a.steps.length];
          const mine = a.status === 'Pending' && next === role && a.raisedBy !== me.name;
          return (
            <Card key={a.id} title={<span>{a.id} · <Badge tone="n">{a.type}</Badge> {a.title}</span>} right={<Badge>{a.status}</Badge>}>
              <div style={{ fontSize: 13 }} className="muted">Reference {a.ref} · raised by {a.raisedBy} ({a.raisedRole}) · {dmy(a.date)} {hm(a.date)}</div>
              <div style={{ margin: '8px 0', display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {a.chain.map((r: string, i: number) => { const s = a.steps[i]; return <span key={i} className="chip">{i + 1}. {r}: {s ? `${s.status} by ${s.by}${s.remarks ? ` — “${s.remarks}”` : ''}` : i === a.steps.length && a.status === 'Pending' ? 'waiting' : '—'}</span>; })}
              </div>
              {a.status === 'Pending' && (mine ? (
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                  <Inp aria-label="Comment" placeholder="Comment (required to reject / return)" style={{ maxWidth: 420 }} value={remarks[a.id] || ''} onChange={(e: any) => setRemarks({ ...remarks, [a.id]: e.target.value })} />
                  <Btn kind="g" onClick={() => decide(a, 'Approved')}>Approve</Btn><Btn kind="s" onClick={() => decide(a, 'Returned')}>Return</Btn><Btn kind="d" onClick={() => decide(a, 'Rejected')}>Reject</Btn>
                </div>
              ) : <div className="muted" style={{ fontSize: 13 }}>{a.raisedBy === me.name ? 'You raised this request; another approver must decide.' : `Waiting for the ${next}.`}</div>)}
            </Card>
          );
        })}
      </div>
    </Page>
  );
}
