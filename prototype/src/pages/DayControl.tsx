import React, { useState } from 'react';
import { act, raiseApproval, user } from '../data/store';
import { runMT, downtimeHours, isToday } from '../data/derive';
import { fmt, hm, shiftOf, todayISO, nowISO } from '../data/calc';
import { Btn, Badge, Modal, Field, Inp, Sel, attempt } from '../ui';
import { execute } from './Approvals';

const SHIFTS = ['A', 'B', 'C'];
const WIN: Record<string, string> = { A: '00:00–08:00', B: '08:00–16:00', C: '16:00–24:00' };

// Shift close → day submission (CCR) → Plant Head approval → locked day → re-open request → Plant Head approval
export default function DayControl({ c, role }: any) {
  const today = todayISO();
  const [m, setM] = useState<any>(null);
  const shifts = (c.shifts || {})[today] || {};
  const sub = (c.daySubmit || {})[today];
  const closed = (c.dayClose || {})[today];
  const rev = (c.dayRevisions || {})[today] || 0;
  const cur = shiftOf(new Date());
  const pendingReopen = c.approvals.find((a: any) => a.onApprove?.kind === 'day-reopen' && a.onApprove.date === today && a.status === 'Pending');
  const pendingClose = c.approvals.find((a: any) => a.onApprove?.kind === 'day-close' && a.onApprove.date === today && a.status === 'Pending');
  const isCCR = role === 'CCR Operator', isPH = role === 'Plant Head';
  const approveInline = () => attempt(() => act('Daily report approved', (x) => {
    const ap = x.approvals.find((a: any) => a.id === pendingClose.id);
    if (ap.raisedBy === user().name) throw new Error('Segregation of duties: you cannot approve your own submission.');
    ap.steps.push({ role, by: user().name, status: 'Approved', at: nowISO(), remarks: '' });
    ap.status = 'Approved';
    return `${ap.id} daily report approved${execute(x, ap, 'approve')}`;
  }), 'Day closed and report locked. Distributed to the configured e-mail list.');
  return (
    <div>
      <div className="shift-strip">
        {SHIFTS.map((s) => (
          <div key={s} className={`shift-box ${shifts[s] ? 'done' : s === cur && !closed ? 'cur' : ''}`}>
            <div><b>Shift {s}</b> <small>{WIN[s]}</small></div>
            {shifts[s] ? <small>Closed by {shifts[s].by} · {hm(shifts[s].at)} · {fmt(shifts[s].mt, 0)} MT</small> : <small>{s === cur ? 'Running' : s < cur ? 'Not closed' : 'Upcoming'}</small>}
          </div>
        ))}
        <div className={`shift-box ${closed ? 'done' : sub?.status === 'Pending' ? 'cur' : ''}`}>
          <div><b>Day</b> {rev ? <small>revision {rev}</small> : null}</div>
          <small>{closed ? `Closed by ${closed.by} · ${hm(closed.at)}` : sub?.status === 'Pending' ? `Submitted by ${sub.by} · awaiting Plant Head` : sub?.status === 'Returned' ? 'Returned to CCR' : 'Open'}</small>
        </div>
      </div>
      <div className="actions" style={{ justifyContent: 'flex-start', flexWrap: 'wrap' }}>
        {isCCR && !closed && <Btn kind="s" onClick={() => setM(<ShiftClose c={c} onClose={() => setM(null)} />)}>Close a shift</Btn>}
        {isCCR && !closed && !pendingClose && <Btn onClick={() => setM(<Submit c={c} onClose={() => setM(null)} />)}>Submit day for approval</Btn>}
        {isPH && pendingClose && <Btn kind="g" onClick={approveInline}>Approve & close day</Btn>}
        {isPH && !pendingClose && !closed && <span className="muted" style={{ fontSize: 13 }}>Waiting for the CCR Operator to close the shifts and submit the day.</span>}
        {closed && !isPH && !pendingReopen && <Btn kind="s" onClick={() => setM(<Reopen onClose={() => setM(null)} />)}>Request re-opening</Btn>}
        {pendingReopen && <Badge tone="a">Re-opening requested — awaiting Plant Head</Badge>}
        {closed && isPH && !pendingReopen && <span className="muted" style={{ fontSize: 13 }}>Locked. Corrections need a re-opening request from CCR or Lab, approved by you.</span>}
      </div>
      {m}
    </div>
  );
}

function ShiftClose({ c, onClose }: any) {
  const today = todayISO();
  const done = (c.shifts || {})[today] || {};
  const cur = shiftOf(new Date());
  const open = SHIFTS.filter((s) => !done[s] && s <= cur);
  const [s, setS] = useState(open[0] || '');
  const runs = c.runs.filter((r: any) => isToday(r.start) && r.shift === s);
  const mt = runs.reduce((a: number, r: any) => a + runMT(r), 0);
  const dt = c.downtime.filter((d: any) => isToday(d.from) && shiftOf(new Date(d.from)) === s).reduce((a: number, d: any) => a + downtimeHours(d), 0);
  const save = () => attempt(() => act('Shift closed', (x) => {
    if (!s) throw new Error('No shift is open for closing.');
    const openRun = x.runs.find((r: any) => isToday(r.start) && r.shift === s && r.status === 'Open');
    if (openRun) throw new Error(`Run ${openRun.id} is still open. Record its readings and close it first.`);
    x.shifts = x.shifts || {}; x.shifts[today] = x.shifts[today] || {};
    x.shifts[today][s] = { by: user().name, at: nowISO(), mt, down: dt };
    onClose(); return `Shift ${s} closed: ${fmt(mt, 1)} MT, ${fmt(dt, 1)} h downtime`;
  }), `Shift ${s} closed.`);
  return (
    <Modal title="Close shift" onClose={onClose}>
      {open.length === 0 ? <p>All started shifts are already closed.</p> : <>
        <div className="form">
          <Field label="Shift" req><Sel options={open.map((x) => ({ value: x, label: `Shift ${x} (${WIN[x]})` }))} value={s} onChange={(e: any) => setS(e.target.value)} /></Field>
          <Field label="Runs in shift"><Inp readOnly value={`${runs.length} run(s) · ${runs.filter((r: any) => r.status === 'Open').length} open`} /></Field>
          <Field label="Measured production"><Inp readOnly value={`${fmt(mt, 1)} MT`} /></Field>
          <Field label="Downtime"><Inp readOnly value={`${fmt(dt, 1)} h`} /></Field>
        </div>
        <p className="hint" style={{ marginTop: 12 }}>Closing signs the shift log. Runs must be closed with feeder readings first.</p>
      </>}
      <div className="actions"><Btn kind="s" onClick={onClose}>Cancel</Btn><Btn onClick={save} disabled={!open.length}>Close shift</Btn></div>
    </Modal>
  );
}

function Submit({ c, onClose }: any) {
  const today = todayISO();
  const [note, setNote] = useState('');
  const save = () => attempt(() => act('Day submitted for approval', (x) => {
    const done = (x.shifts || {})[today] || {};
    if (x.runs.some((r: any) => isToday(r.start) && r.status === 'Open')) throw new Error('Close all open runs before submitting the day.');
    const withRuns = [...new Set(x.runs.filter((r: any) => isToday(r.start)).map((r: any) => r.shift))] as string[];
    const unclosed = withRuns.filter((s) => !done[s]);
    if (unclosed.length) throw new Error(`Close shift ${unclosed.join(', ')} before submitting.`);
    x.daySubmit = x.daySubmit || {}; x.daySubmit[today] = { status: 'Pending', by: user().name, at: nowISO(), note };
    raiseApproval(x, { type: 'Daily report', ref: `DAS-${today}`, title: `Daily Activity Summary ${today} — ${withRuns.length} shift(s) closed${note ? ` · ${note}` : ''}`, chain: ['Plant Head'], onApprove: { kind: 'day-close', date: today } });
    onClose(); return `Day ${today} submitted for approval`;
  }), 'Day submitted. The Plant Head has been notified.');
  return (
    <Modal title="Submit day for approval" onClose={onClose}>
      <p className="hint">All runs must be closed and every shift with production must be closed. After approval the day is locked.</p>
      <Field label="Note for the Plant Head"><Inp value={note} onChange={(e: any) => setNote(e.target.value)} /></Field>
      <div className="actions"><Btn kind="s" onClick={onClose}>Cancel</Btn><Btn onClick={save}>Submit</Btn></div>
    </Modal>
  );
}

function Reopen({ onClose }: any) {
  const today = todayISO();
  const [reason, setReason] = useState('');
  const save = () => attempt(() => act('Day re-opening requested', (x) => {
    if (!reason.trim()) throw new Error('A reason is required to re-open a closed day.');
    raiseApproval(x, { type: 'Day re-opening', ref: `DAS-${today}`, title: `Re-open ${today}: ${reason}`, chain: ['Plant Head'], onApprove: { kind: 'day-reopen', date: today } });
    onClose(); return `Re-opening of ${today} requested`;
  }), 'Request sent to the Plant Head.');
  return (
    <Modal title="Request day re-opening" onClose={onClose}>
      <Field label="Reason (what must be corrected)" req><Inp value={reason} onChange={(e: any) => setReason(e.target.value)} /></Field>
      <div className="actions"><Btn kind="s" onClick={onClose}>Cancel</Btn><Btn onClick={save}>Send request</Btn></div>
    </Modal>
  );
}
