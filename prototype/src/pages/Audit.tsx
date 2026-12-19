import React from 'react';
import { useDB } from '../data/store';
import { dmy, hm } from '../data/calc';
import { Page, Card } from '../ui';

export default function Audit({ code }: any) {
  const db = useDB();
  const c = db.companies[code];
  return (
    <Page title="Audit Trail" sub="Every action recorded with user, role, company and time; entries cannot be edited">
      <Card>
        <table className="t"><thead><tr><th>Date</th><th>Time</th><th>User</th><th>Role</th><th>Action</th><th>Detail</th></tr></thead>
          <tbody>{c.audit.map((a: any, i: number) => <tr key={i}><td>{dmy(a.at)}</td><td>{hm(a.at)}</td><td>{a.user}</td><td>{a.role}</td><td>{a.action}</td><td>{a.detail}</td></tr>)}</tbody></table>
        {c.audit.length === 0 && <div className="empty">No activity recorded yet.</div>}
      </Card>
    </Page>
  );
}
