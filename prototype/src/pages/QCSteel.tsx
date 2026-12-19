import React, { useState } from 'react';
import { LineChart, Line, XAxis, YAxis, Tooltip, ReferenceLine, ResponsiveContainer, CartesianGrid } from 'recharts';
import { useDB, act, user } from '../data/store';
import { fmt, GRADES, TRAMP, TRAMP_SUM_MAX, CU_INDEX_MAX, ELEMENTS, evaluateHeat, nowISO, todayISO, dmy, r2 } from '../data/calc';
import { Page, Card, Btn, Badge, Modal, Field, Inp, Sel, attempt, ViewOnly, Tabs, num } from '../ui';

const cellCls = (s: string) => (s === 'fail' ? 'bad' : s === 'warn' ? 'warn' : s === 'low' ? 'low' : '');

export default function QCSteel({ code, canEdit }: any) {
  const db = useDB();
  const c = db.companies[code];
  const [tab, setTab] = useState('Sample queue');
  const [entry, setEntry] = useState<any>(null);
  const queue = c.heats.filter((h: any) => h.status.startsWith('Waiting'));
  const fur = (code: string) => c.furnaces.find((f: any) => f.code === code)?.display || code;
  const heatsToday = c.heats.filter((h: any) => h.date === todayISO());
  return (
    <Page title="QC & Laboratory — Steel" sub="Heat chemistry checked against internal limits and BDS ISO 6935-2:2016 cast analysis; CE, copper index and tramp elements; correction loop with Furnace Production">
      {!canEdit && <ViewOnly />}
      <Tabs tabs={['Sample queue', 'Chemical Test Report', 'Grade specification', 'SQC']} value={tab} onChange={setTab} />
      {tab === 'Sample queue' && (
        <Card title={`Samples waiting for analysis (${queue.length})`}>
          {queue.length === 0 ? <div className="empty">No samples waiting.</div> : (
            <table className="t"><thead><tr><th>Heat</th><th>Furnace</th><th>Grade</th><th>Sample point</th><th>Cycle</th><th>Sent</th><th /></tr></thead>
              <tbody>{queue.map((h: any) => { const cy = h.cycles[h.cycles.length - 1]; return (
                <tr key={h.no}><td><b>{h.no}</b></td><td>{h.furnace} ({fur(h.furnace)})</td><td>{h.grade}</td><td>{cy.point}</td><td>{cy.n}</td><td>{new Date(cy.start).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}</td>
                  <td>{canEdit && <Btn className="btn p sm" onClick={() => setEntry(h)}>Enter result</Btn>}</td></tr>); })}</tbody></table>)}
        </Card>
      )}
      {tab === 'Chemical Test Report' && (
        <Card title={`Anwar Ispat Ltd — Chemical Test Report · Production date ${dmy(todayISO())}`} right={<Btn kind="s" onClick={() => window.print()}>Print</Btn>}>
          <table className="t"><thead><tr><th>Sl</th><th>Heat no</th><th>Furnace</th><th className="n">Opening C</th>{ELEMENTS.map((e) => <th key={e} className="n">{e}</th>)}<th className="n">CE</th><th>Grade</th><th>Hot L/Dia</th><th>Chemist</th><th>Melter</th><th>Shift I/C</th></tr></thead>
            <tbody>{heatsToday.map((h: any, i: number) => {
              const ts = c.tests.filter((t: any) => t.heat === h.no); const t = ts[ts.length - 1]; if (!t) return null;
              const ev = evaluateHeat(t, h.grade);
              return (<tr key={h.no}><td>{i + 1}</td><td>{h.no}</td><td>{fur(h.furnace)}</td><td className="n"><b>{ts[0].C}</b></td>
                {ELEMENTS.map((e) => <td key={e} className={`n ${cellCls(ev.res[e])}`}>{t[e]}</td>)}<td className={`n ${cellCls(ev.res.CE)}`}>{ev.CE}</td>
                <td>{t.decision === 'Approved' || h.status === 'Released' ? <b>{h.grade}</b> : t.decision === 'HOLD' ? <Badge tone="r">HOLD</Badge> : <Badge tone="a">{t.decision}</Badge>}</td><td>{h.hotLen}</td><td>{t.chemist}</td><td>{h.melter}</td><td>{h.shiftIC}</td></tr>);
            })}</tbody></table>
          <p className="muted" style={{ fontSize: 12 }}>Red = outside the standard limit (HOLD) · amber = outside the internal limit or below the internal minimum (correction). CE = C + Mn/6 + (Cr+Mo+V)/5 + (Ni+Cu)/15.</p>
        </Card>
      )}
      {tab === 'Grade specification' && (
        <Card title="Grade limits — internal upper critical limit / standard cast analysis (BDS ISO 6935-2:2016)">
          <table className="t"><thead><tr><th>Grade</th>{['C', 'Mn', 'Si', 'S', 'P', 'CE'].map((k) => <th key={k}>{k} %</th>)}</tr></thead>
            <tbody>{Object.entries(GRADES).map(([g, v]: any) => <tr key={g}><td><b>{v.label}</b></td>{['C', 'Mn', 'Si', 'S', 'P', 'CE'].map((k) => <td key={k}>{v[k][0] != null ? `${v[k][0]}–${v[k][1]}` : v[k][1]} / {v[k][2]} max</td>)}</tr>)}</tbody></table>
          <h4>Tramp limits for rebar grades</h4>
          <p style={{ fontSize: 14 }}>{Object.entries(TRAMP).map(([k, v]) => `${k} ${v} max`).join(' · ')} · <b>sum ≤ {TRAMP_SUM_MAX}</b> · <b>Cu index = Cu + 8 × (Sn + Sb) − Ni ≤ {CU_INDEX_MAX}</b></p>
          <p className="hint">Production rule: first ensure the minimum CE, then the minimum Mn.</p>
        </Card>
      )}
      {tab === 'SQC' && <SQC c={c} />}
      {entry && <Entry c={c} heat={entry} onClose={() => setEntry(null)} />}
    </Page>
  );
}

function Entry({ c, heat, onClose }: any) {
  const cy = heat.cycles[heat.cycles.length - 1];
  const prev = c.tests.filter((t: any) => t.heat === heat.no).slice(-1)[0];
  const [x, setX] = useState<any>(Object.fromEntries([...ELEMENTS, 'Sb', 'Pb'].map((e) => [e, prev && !['C', 'Mn', 'Si'].includes(e) ? prev[e] ?? '' : ''])));
  const filled = ELEMENTS.every((e) => x[e] !== '' && !isNaN(+x[e]));
  const vals = Object.fromEntries(Object.entries(x).map(([k, v]) => [k, v === '' ? null : +v]));
  const ev = filled ? evaluateHeat(vals, heat.grade) : null;
  const save = () => attempt(() => act('Heat QC result', (d) => {
    if (!filled) throw new Error('Enter all elements C, Si, Mn, P, S, Cr, Cu, Ni, Mo, V, Sn.');
    if (Object.values(vals).some((v: any) => v != null && (v < 0 || v > 5))) throw new Error('Element percentages must be between 0 and 5 %.');
    const h = d.heats.find((y: any) => y.no === heat.no);
    const line = h.cycles[h.cycles.length - 1];
    const id = `T-${heat.no.slice(2)}-${d.tests.filter((t: any) => t.heat === heat.no).length + 1}`;
    const e = evaluateHeat(vals, h.grade);
    d.tests.push({ id, heat: heat.no, point: line.point, cycle: line.n, ...vals, CE: e.CE, cuIndex: e.cuIndex, decision: line.point === '50%' && e.decision !== 'HOLD' ? 'Alloy addition' : e.decision, at: nowISO(), chemist: user().name });
    line.test = id; line.end = line.end || nowISO();
    if (line.point === '50%') h.status = e.decision === 'HOLD' ? 'HOLD' : 'Add alloys (50% result)';
    else h.status = e.decision;
    return `Heat ${heat.no} ${line.point} result ${id}: ${line.point === '50%' && e.decision !== 'HOLD' ? 'production to add Mn / SiMn' : e.decision}`;
  }), 'Result saved and sent to Furnace Production.');
  return (
    <Modal title={`Chemical analysis — heat ${heat.no} · ${cy.point} sample · cycle ${cy.n} · target ${GRADES[heat.grade].label}`} onClose={onClose} wide>
      <div className="form" style={{ gridTemplateColumns: 'repeat(7, minmax(0,1fr))' }}>
        {[...ELEMENTS, 'Sb', 'Pb'].map((e) => (
          <Field key={e} label={`${e} %`} req={ELEMENTS.includes(e)}><Inp aria-label={e} type="number" step="0.001" value={x[e]} onChange={(ev2: any) => setX({ ...x, [e]: ev2.target.value })} className={`inp`} style={ev && ev.res[e] && ev.res[e] !== 'ok' ? { borderColor: ev.res[e] === 'fail' ? '#c62828' : '#b26a00', background: ev.res[e] === 'fail' ? '#fdecea' : '#fff4e0' } : undefined} /></Field>
        ))}
      </div>
      {ev ? (
        <div className="hint" style={{ marginTop: 12 }}>
          CE <b>{ev.CE}</b> ({ev.res.CE}) · Cu index <b>{ev.cuIndex}</b> ({ev.res.CuIndex}) · tramp sum <b>{ev.trampSum}</b> ({ev.res.Tramp}) →{' '}
          <Badge tone={ev.decision === 'Approved' ? 'g' : ev.decision === 'HOLD' ? 'r' : 'a'}>{cy.point === '50%' && ev.decision !== 'HOLD' ? 'Production adds Mn / SiMn, then 100% sample' : ev.decision}</Badge>
          {ev.hints.length > 0 && <div style={{ marginTop: 4 }}>{ev.hints.join(' · ')}</div>}
        </div>
      ) : <div className="hint" style={{ marginTop: 12 }}>Enter all required elements to see the automatic evaluation.</div>}
      <div className="actions"><Btn kind="s" onClick={onClose}>Cancel</Btn><Btn onClick={save}>Save & send decision</Btn></div>
    </Modal>
  );
}

function SQC({ c }: any) {
  const [el, setEl] = useState('Mn');
  const finals = c.tests.filter((t: any) => t.point !== '50%');
  const data = finals.map((t: any) => ({ t: t.id.replace('T-', ''), v: el === 'CE' ? t.CE : t[el] }));
  const v = data.map((d: any) => d.v);
  const m = v.reduce((a: number, b: number) => a + b, 0) / Math.max(1, v.length);
  const mr = v.slice(1).map((x: number, i: number) => Math.abs(x - v[i]));
  const s = (mr.reduce((a: number, b: number) => a + b, 0) / Math.max(1, mr.length)) / 1.128 || 0.0001;
  const g = GRADES['500DWR'] as any;
  const lim = g[el] || [null, TRAMP[el], TRAMP[el]];
  const lsl = lim[0] ?? 0, usl = lim[1];
  const cp = (usl - lsl) / (6 * s), cpk = Math.min(usl - m, m - lsl) / (3 * s);
  const heats = c.heats.filter((h: any) => c.tests.some((t: any) => t.heat === h.no && t.point !== '50%'));
  const ftr = heats.filter((h: any) => !h.cycles.some((y: any) => y.type === 'Correction') && h.status !== 'HOLD').length;
  return (
    <>
      <div className="kpi-row"><div>First-time-right heats<b>{heats.length ? fmt((ftr / heats.length) * 100, 0) : '—'} %</b></div><div>Avg cycles per heat<b>{fmt(c.heats.reduce((a: number, h: any) => a + Math.max(...h.cycles.map((y: any) => y.n)), 0) / c.heats.length, 2)}</b></div><div>HOLD rate<b>{fmt((c.heats.filter((h: any) => h.status === 'HOLD').length / c.heats.length) * 100, 0)} %</b></div><div>Cp / Cpk ({el}, vs internal limits)<b>{fmt(cp, 2)} / {fmt(cpk, 2)}</b></div></div>
      <Card title={`I-MR control chart — ${el} (grade 500DWR, final samples)`} right={<Sel aria-label="Element" style={{ width: 110 }} options={['C', 'Mn', 'Si', 'P', 'S', 'CE', 'Cu']} value={el} onChange={(e: any) => setEl(e.target.value)} />}>
        <div style={{ height: 280 }}><ResponsiveContainer><LineChart data={data}><CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="t" fontSize={11} /><YAxis domain={['auto', 'auto']} fontSize={11} /><Tooltip />
          <ReferenceLine y={r2(m + 3 * s)} stroke="#c62828" strokeDasharray="4 4" label={{ value: 'UCL', fontSize: 10 }} /><ReferenceLine y={r2(m)} stroke="#2e7d32" label={{ value: 'CL', fontSize: 10 }} /><ReferenceLine y={r2(m - 3 * s)} stroke="#c62828" strokeDasharray="4 4" label={{ value: 'LCL', fontSize: 10 }} />
          <ReferenceLine y={usl} stroke="#b26a00" label={{ value: 'USL (internal)', fontSize: 10 }} />{lim[0] != null && <ReferenceLine y={lsl} stroke="#b26a00" label={{ value: 'LSL', fontSize: 10 }} />}
          <Line dataKey="v" name={el} stroke="#00807f" strokeWidth={2} /></LineChart></ResponsiveContainer></div>
      </Card>
    </>
  );
}
