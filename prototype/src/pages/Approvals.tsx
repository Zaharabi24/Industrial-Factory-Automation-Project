import React, { useState } from 'react';
import { useDB, act, user, stockIn, itemOf } from '../data/store';
import { hm, dmy, todayISO } from '../data/calc';
import { Page, Card, Btn, Badge, Tabs, Inp, attempt } from '../ui';

function execute(x: any, a: any, outcome: 'approve' | 'reject') {
  const o = a.onApprove;
  if (!o) return '';
  if (o.kind === 'qcert') {
    const q = x.qcerts.find((y: any) => y.no === o.no);
    if (outcome === 'approve') { q.status = 'Approved'; q.lines.forEach((l: any) => stockIn(x, l.item, l.received, `GRN ${q.grn} / ${q.no}`, { procurement: 'Local' })); return ` — Stock In posted for ${q.lines.length} line(s)`; }
    q.status = 'Rejected'; return ' — received quantity held for return / replacement (not added to stock)';
  }
  if (o.kind === 'heat-release') {
    const h = x.heats.find((y: any) => y.no === o.heat);
    if (outcome === 'approve') { h.status = 'Approved'; h.deviation = a.id; return ` — heat ${h.no} released under deviation`; }
    return ` — heat ${h.no} stays on HOLD`;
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
