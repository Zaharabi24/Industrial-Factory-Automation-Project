// Business rules and formulas from the Factory Automation Platform BRD.

export const BAG_KG = 50;
export const BAGS_PER_MT = 20;
export const r1 = (n: number) => Math.round(n * 10) / 10;
export const r2 = (n: number) => Math.round(n * 100) / 100;
export const r3 = (n: number) => Math.round(n * 1000) / 1000;
export const fmt = (n: number, d = 1) =>
  n == null || isNaN(n) ? '—' : Number(n).toLocaleString('en-IN', { minimumFractionDigits: d, maximumFractionDigits: d });

// ---------- Steel QC (BRD §9) ----------
// [internal min, internal max, standard max]
export type Lim = [number | null, number, number];
export const GRADES: Record<string, { label: string; C: Lim; Mn: Lim; Si: Lim; S: Lim; P: Lim; CE: Lim }> = {
  '500CWR': { label: 'B500CWR / 500W (8–28 mm)', C: [0.18, 0.22, 0.22], Mn: [0.6, 0.75, 1.6], Si: [0.18, 0.3, 0.6], S: [null, 0.045, 0.05], P: [null, 0.045, 0.05], CE: [0.37, 0.42, 0.5] },
  '500W': { label: '500W (32–40 mm)', C: [0.18, 0.22, 0.22], Mn: [0.75, 0.9, 1.6], Si: [0.18, 0.3, 0.6], S: [null, 0.045, 0.05], P: [null, 0.045, 0.05], CE: [0.37, 0.46, 0.5] },
  '500DWR': { label: 'B500DWR', C: [0.29, 0.32, 0.32], Mn: [0.65, 0.95, 1.8], Si: [0.18, 0.3, 0.55], S: [null, 0.04, 0.04], P: [null, 0.04, 0.04], CE: [0.48, 0.52, 0.61] },
  '420DWR': { label: 'B420DWR', C: [0.28, 0.3, 0.3], Mn: [0.8, 1.25, 1.5], Si: [0.18, 0.3, 0.5], S: [null, 0.04, 0.04], P: [null, 0.04, 0.04], CE: [0.5, 0.54, 0.55] },
  '60G': { label: '60G400 / B400DWR', C: [0.25, 0.29, 0.29], Mn: [0.65, 0.8, 1.8], Si: [0.18, 0.3, 0.55], S: [null, 0.04, 0.04], P: [null, 0.04, 0.04], CE: [0.42, 0.5, 0.56] },
};
export const TRAMP: Record<string, number> = { Cr: 0.35, Ni: 0.25, Cu: 0.35, Mo: 0.045, V: 0.05, Sn: 0.045, Sb: 0.035, Pb: 0.035 };
export const TRAMP_SUM_MAX = 0.9;
export const CU_INDEX_MAX = 0.65;
export const ELEMENTS = ['C', 'Si', 'Mn', 'P', 'S', 'Cr', 'Cu', 'Ni', 'Mo', 'V', 'Sn'];

export const carbonEquivalent = (x: any) =>
  r2((+x.C || 0) + (+x.Mn || 0) / 6 + ((+x.Cr || 0) + (+x.Mo || 0) + (+x.V || 0)) / 5 + ((+x.Ni || 0) + (+x.Cu || 0)) / 15);
export const cuIndex = (x: any) => r3((+x.Cu || 0) + 8 * ((+x.Sn || 0) + (+x.Sb || 0)) - (+x.Ni || 0));
export const trampSum = (x: any) => r3(Object.keys(TRAMP).reduce((s, k) => s + (+x[k] || 0), 0));

export type ElStatus = 'ok' | 'low' | 'warn' | 'fail';
export function evaluateHeat(x: any, grade: string) {
  const g = GRADES[grade];
  const res: Record<string, ElStatus> = {};
  const vals = { ...x, CE: carbonEquivalent(x) };
  (['C', 'Mn', 'Si', 'S', 'P', 'CE'] as const).forEach((k) => {
    const [lo, hi, std] = g[k];
    const v = +vals[k];
    if (v > std) res[k] = 'fail';
    else if (v > hi) res[k] = 'warn';
    else if (lo != null && v < lo) res[k] = 'low';
    else res[k] = 'ok';
  });
  Object.keys(TRAMP).forEach((k) => {
    if (vals[k] == null || vals[k] === '') return;
    res[k] = +vals[k] > TRAMP[k] ? 'fail' : 'ok';
  });
  const ci = cuIndex(vals), ts = trampSum(vals);
  res.CuIndex = ci > CU_INDEX_MAX ? 'fail' : 'ok';
  res.Tramp = ts > TRAMP_SUM_MAX ? 'fail' : 'ok';
  const statuses = Object.values(res);
  // P / S above standard cannot be corrected by alloy additions -> HOLD
  const hold = res.P === 'fail' || res.S === 'fail' || res.CuIndex === 'fail' || res.Tramp === 'fail' || Object.keys(TRAMP).some((k) => res[k] === 'fail');
  const needsCorrection = statuses.some((s) => s !== 'ok');
  const decision = hold ? 'HOLD' : needsCorrection ? 'Correction Required' : 'Approved';
  // correction hint: first ensure minimum CE, then minimum Mn
  const hints: string[] = [];
  if (res.CE === 'low') hints.push(`Raise CE by ${r2((g.CE[0] as number) - vals.CE)} (first ensure minimum CE)`);
  if (res.Mn === 'low') hints.push(`Raise Mn by ${r2((g.Mn[0] as number) - vals.Mn)} % (then minimum Mn)`);
  if (res.C === 'low') hints.push(`C below internal minimum by ${r2((g.C[0] as number) - vals.C)} %`);
  if (res.Si === 'low') hints.push(`Si below internal minimum by ${r2((g.Si[0] as number) - vals.Si)} %`);
  ['C', 'Mn', 'Si', 'CE'].forEach((k) => { if (res[k] === 'warn' || res[k] === 'fail') hints.push(`${k} above internal limit`); });
  return { res, CE: vals.CE, cuIndex: ci, trampSum: ts, decision, hints };
}

// ---------- OEE (BRD §14) ----------
export function oee(p: { planned: number; idle: number; downtime: number; capacity: number; actual: number; good: number }) {
  const run = Math.max(0, p.planned - p.idle - p.downtime);
  const A = p.planned > 0 ? run / p.planned : 0;
  const P = run > 0 && p.capacity > 0 ? p.actual / (p.capacity * run) : 0;
  const Q = p.actual > 0 ? p.good / p.actual : 0;
  return { run, A, P, Q, OEE: Math.min(A, 1) * Math.min(P, 1) * Math.min(Q, 1), perfOver: P > 1 };
}
export const toHours = (v: number, unit: string) => (unit === 'Minutes' ? v / 60 : v);

// ---------- Inventory (BRD §11.6) ----------
export function safetyStatus(available: number, safety: number) {
  if (safety == null || safety === 0) return 'Normal';
  if (available > safety) return 'Normal';
  if (available === safety) return 'Reached Safety Stock';
  return 'Below Safety Stock';
}

// ---------- Weighbridge (BRD §12.6) ----------
export function expectedWeightKg(bags: number, bulkMT: number, bagTareKg = 0.12) {
  return bags * (BAG_KG + bagTareKg) + bulkMT * 1000;
}
export const variancePct = (net: number, expected: number) => (expected > 0 ? ((net - expected) / expected) * 100 : 0);

// ---------- CCR (BRD §7.3) ----------
export const STD_RATE: Record<string, Record<string, number>> = {
  'Mill-1': { PCC: 15, 'OPC-ACSL': 15, OPC: 10, 'OPC(FF)': 10, 'PPC-BIS': 16 },
  'Mill-2': { PCC: 15, 'OPC-ACSL': 15, OPC: 10, 'OPC(FF)': 10, 'PPC-BIS': 16 },
  'Mill-3': { PCC: 107, 'OPC-ACSL': 110, OPC: 90, 'PPC-BIS': 90 },
};
export const FEEDERS = ['Clinker', 'Gypsum', 'Slag', 'Fly ash', 'Limestone'];
export const PRODUCTS = ['PCC', 'OPC-ACSL', 'OPC', 'OPC(FF)', 'PPC-BIS'];
export const PRODUCT_LABEL: Record<string, string> = { PCC: 'PCC', 'OPC-ACSL': 'OPC bulk (ACSL)', OPC: 'OPC', 'OPC(FF)': 'OPC(FF)', 'PPC-BIS': 'PPC-BIS' };
export const SKU_TYPE: Record<string, string> = { PCC: 'PCC', 'OPC-ACSL': 'OPC', OPC: 'OPC', 'OPC(FF)': 'OPC', 'PPC-BIS': 'PCC' };

export function shiftOf(d: Date) {
  const h = d.getHours();
  return h < 8 ? 'A' : h < 16 ? 'B' : 'C';
}
const pad2 = (n: number) => String(n).padStart(2, '0');
export const localDay = (iso: string) => { if (!iso) return ''; if (iso.length === 10) return iso; const d = new Date(iso); return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`; };
export const todayISO = () => localDay(new Date().toISOString());
export const nowISO = () => new Date().toISOString();
export const hm = (iso: string) => (iso ? new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) : '—');
export const dmy = (iso: string) => (iso ? localDay(iso).split('-').reverse().join('-') : '—');
export const hoursBetween = (a: string, b: string) => (new Date(b).getTime() - new Date(a).getTime()) / 3600000;
