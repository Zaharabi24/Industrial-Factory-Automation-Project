import React, { useState, useSyncExternalStore } from 'react';

// ---------- toast ----------
let toasts: { id: number; msg: string; kind: string }[] = [];
const tsubs = new Set<() => void>();
let tver = 0;
export function toast(msg: string, kind: 'ok' | 'err' | 'info' = 'ok') {
  const id = Date.now() + Math.random();
  toasts = [...toasts, { id, msg, kind }]; tver++; tsubs.forEach((f) => f());
  setTimeout(() => { toasts = toasts.filter((t) => t.id !== id); tver++; tsubs.forEach((f) => f()); }, kind === 'err' ? 6000 : 3500);
}
export function Toasts() {
  useSyncExternalStore((f) => { tsubs.add(f); return () => tsubs.delete(f); }, () => tver);
  return <div className="toasts">{toasts.map((t) => <div key={t.id} className={`toast ${t.kind}`}>{t.msg}</div>)}</div>;
}
// run an action; show its error as a toast
export function attempt(fn: () => any, okMsg?: string) {
  try { const r = fn(); if (okMsg) toast(okMsg); return r ?? true; } catch (e: any) { toast(e.message || String(e), 'err'); return false; }
}

export const Card = ({ title, right, children, className = '' }: any) => (
  <section className={`card ${className}`}>
    {(title || right) && <div className="card-h"><h3>{title}</h3><div>{right}</div></div>}
    <div className="card-b">{children}</div>
  </section>
);
export const Tile = ({ label, value, unit, sub, tone }: any) => (
  <div className={`tile ${tone || ''}`}>
    <div className="tile-l">{label}</div>
    <div className="tile-v">{value}<span>{unit}</span></div>
    {sub && <div className="tile-s">{sub}</div>}
  </div>
);
const TONE: Record<string, string> = {
  Approved: 'g', Released: 'g', Normal: 'g', Enlisted: 'g', Closed: 'n', Delivered: 'g', 'Gate-out': 'g', Pass: 'g', ok: 'g', Running: 'g', Available: 'g', Received: 'g', Active: 'g', 'Stock In': 'g',
  Pending: 'a', Open: 'a', 'Waiting for QC (50%)': 'a', 'Waiting for QC (100%)': 'a', 'Reached Safety Stock': 'a', warn: 'a', low: 'a', Idle: 'a', 'Partially Available': 'a', 'Under Maintenance': 'a', Loading: 'a', 'Tare weighed': 'a', Indented: 'n', Unloading: 'a', Expected: 'n', Returned: 'a',
  HOLD: 'r', Rejected: 'r', 'Below Safety Stock': 'r', Fail: 'r', fail: 'r', 'Correction Required': 'r', 'Out of Service': 'r', 'Not Available': 'r', Suspended: 'r', 'Stock Out': 'n',
};
export const Badge = ({ children, tone }: any) => <span className={`badge ${tone || TONE[children] || 'n'}`}>{children}</span>;
export const Btn = ({ children, kind = 'p', ...p }: any) => <button className={`btn ${kind}`} {...p}>{children}</button>;

export function Modal({ title, onClose, children, wide }: any) {
  return (
    <div className="modal-bg" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`modal ${wide ? 'wide' : ''}`} role="dialog" aria-label={title}>
        <div className="modal-h"><h3>{title}</h3><button className="x" onClick={onClose} aria-label="Close">×</button></div>
        <div className="modal-b">{children}</div>
      </div>
    </div>
  );
}
export const Field = ({ label, hint, children, req }: any) => (
  <label className="field"><span className="fl">{label}{req && <b className="req">*</b>}</span>{children}{hint && <small>{hint}</small>}</label>
);
export const Inp = (p: any) => <input className="inp" {...p} />;
export const Sel = ({ options, placeholder, ...p }: any) => (
  <select className="inp" {...p}>
    {placeholder !== undefined && <option value="">{placeholder}</option>}
    {options.map((o: any) => typeof o === 'string' ? <option key={o} value={o}>{o}</option> : <option key={o.value} value={o.value}>{o.label}</option>)}
  </select>
);
export function Tabs({ tabs, value, onChange }: any) {
  return <div className="tabs">{tabs.map((t: string) => <button key={t} className={t === value ? 'on' : ''} onClick={() => onChange(t)}>{t}</button>)}</div>;
}
export function useTab(def: string) { return useState(def); }
export const Page = ({ title, sub, right, children }: any) => (
  <div className="page">
    <div className="page-h"><div><h1>{title}</h1>{sub && <p>{sub}</p>}</div><div className="page-r">{right}</div></div>
    {children}
  </div>
);
export const Empty = ({ children }: any) => <div className="empty">{children}</div>;
export const ViewOnly = () => <div className="viewonly">View only — your role can read this page but not change it.</div>;
export const num = (v: any) => (v === '' || v == null ? NaN : Number(v));
