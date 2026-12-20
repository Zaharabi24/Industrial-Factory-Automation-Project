import { useSyncExternalStore } from 'react';
import { seed, USERS, COMPANIES } from './seed';
import { nowISO, todayISO } from './calc';

const KEY = 'fap-prototype-v4';
const SKEY = 'fap-session-v1';

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) { const d = JSON.parse(raw); if (d.version === 1 && d.seededOn === new Date().toDateString()) return d; }
  } catch {}
  const s = seed(); (s as any).seededOn = new Date().toDateString(); return s;
}
let state: any = load();
let session: any = (() => { try { return JSON.parse(sessionStorage.getItem(SKEY) || 'null'); } catch { return null; } })();
const subs = new Set<() => void>();
let version = 0;
const emit = () => { version++; try { localStorage.setItem(KEY, JSON.stringify(state)); } catch {} subs.forEach((f) => f()); };
const subscribe = (f: () => void) => { subs.add(f); return () => subs.delete(f); };

export function useDB() {
  useSyncExternalStore(subscribe, () => version);
  return state;
}
export function useSession() {
  useSyncExternalStore(subscribe, () => version);
  return session;
}
export const getSession = () => session;
export const user = () => USERS.find((u) => u.id === session?.userId);
export const role = (code = session?.company) => (user()?.companies as any)?.[code] || null;

export function login(code: string, loginId: string, password: string) {
  const u = USERS.find((x) => x.login === loginId.trim().toLowerCase());
  if (!u || password !== 'demo') return { ok: false, msg: 'Invalid user ID or password.' };
  if (!(u.companies as any)[code]) return { ok: false, msg: `This account is not mapped to ${(COMPANIES as any)[code].name} Access denied and logged.` };
  session = { userId: u.id, company: code, at: nowISO() };
  sessionStorage.setItem(SKEY, JSON.stringify(session));
  audit(code, 'Login', `Signed in as ${(u.companies as any)[code]}`);
  emit();
  return { ok: true };
}
export function logout() { session = null; sessionStorage.removeItem(SKEY); emit(); }
export function switchCompany(code: string) {
  const u = user();
  if (!u || !(u.companies as any)[code]) return false;
  session = { ...session, company: code };
  sessionStorage.setItem(SKEY, JSON.stringify(session));
  audit(code, 'Company switch', `Switched active company to ${code}`);
  emit();
  return true;
}
export function resetData() { state = seed(); state.seededOn = new Date().toDateString(); emit(); }

export function audit(code: string, action: string, detail: string, old?: any, nw?: any) {
  const u = user();
  state.companies[code].audit.unshift({ at: nowISO(), user: u?.name || 'System', role: role(code) || '—', action, detail, old, new: nw });
}

// Mutate the active company's data inside fn; throws an Error to reject with a message.
export function act(action: string, fn: (c: any) => string | void) {
  const code = session.company;
  const draft = structuredClone(state.companies[code]);
  const detail = fn(draft); // throws -> nothing is committed
  state = { ...state, companies: { ...state.companies, [code]: draft } };
  audit(code, action, detail || action);
  emit();
  return detail;
}

export function nextNo(c: any, code: string, prefix: string, pad = 4, withDate = false) {
  const k = prefix + (withDate ? todayISO() : '');
  c.seq[k] = (c.seq[k] || 0) + 1;
  const yy = todayISO().slice(2, 4);
  const mid = withDate ? todayISO().slice(2).replace(/-/g, '') : yy;
  return `${code}-${prefix}-${mid}-${String(c.seq[k] + (withDate ? 40 : 100)).padStart(pad, '0')}`;
}

// ---------- inventory helpers ----------
export const stockOf = (c: any, item: string) => c.movements.filter((m: any) => m.item === item).reduce((s: number, m: any) => s + m.qty, 0);
export const itemOf = (c: any, code: string) => c.items.find((i: any) => i.code === code) || { code, name: code, uom: '' };
export function stockOut(c: any, item: string, qty: number, ref: string) {
  const avail = stockOf(c, item);
  if (qty > avail + 1e-9) throw new Error(`Negative stock blocked: ${itemOf(c, item).name} available ${avail}, requested ${qty}.`);
  c.movements.push({ id: Math.random().toString(36).slice(2, 9), item, qty: -qty, type: 'Stock Out', ref, date: todayISO() });
}
export function stockIn(c: any, item: string, qty: number, ref: string, extra = {}) {
  c.movements.push({ id: Math.random().toString(36).slice(2, 9), item, qty, type: 'Stock In', ref, date: todayISO(), ...extra });
}

// ---------- approvals ----------
export function raiseApproval(c: any, a: any) {
  const id = 'AP-' + (c.approvals.length + 1);
  const u = user();
  c.approvals.unshift({ id, status: 'Pending', steps: [], raisedBy: u?.name || 'System', raisedRole: role() || 'System', date: nowISO(), ...a });
  return id;
}
