import { FEEDERS, STD_RATE, todayISO, localDay, hoursBetween, nowISO, BAGS_PER_MT, SKU_TYPE } from './calc';

export const runFeederMT = (r: any) => {
  const out: Record<string, number> = {};
  FEEDERS.forEach((f) => { out[f] = r.close ? Math.max(0, (+r.close[f] || 0) - (+r.open[f] || 0)) : 0; });
  return out;
};
export const runMT = (r: any) => Object.values(runFeederMT(r)).reduce((a, b) => a + b, 0);
export const runEstimate = (r: any) => (r.hours || 0) * (STD_RATE[r.mill]?.[r.product] || 0);
export const isToday = (iso: string) => !!iso && localDay(iso) === todayISO();

export function productionToday(c: any) {
  const m: Record<string, Record<string, number>> = {};
  c.mills.forEach((x: any) => (m[x.code] = {}));
  c.runs.filter((r: any) => isToday(r.start)).forEach((r: any) => { m[r.mill][r.product] = (m[r.mill][r.product] || 0) + runMT(r); });
  return m;
}
export const millTotal = (row: Record<string, number>) => Object.values(row).reduce((a, b) => a + b, 0);

export function consumptionToday(c: any) {
  const used: Record<string, number> = {};
  FEEDERS.forEach((f) => (used[f] = 0));
  c.runs.filter((r: any) => isToday(r.start)).forEach((r: any) => { const fm = runFeederMT(r); FEEDERS.forEach((f) => (used[f] += fm[f])); });
  return used;
}
export const FEEDER_ITEM: Record<string, string> = { Clinker: '6841', Gypsum: '6843', 'Fly ash': '6842', Limestone: '6844', Slag: '6846' };

export function downtimeHours(d: any) { return hoursBetween(d.from, d.to || nowISO()); }
export function downtimeToday(c: any) { return c.downtime.filter((d: any) => isToday(d.from)); }

export function dispatchToday(c: any) {
  const trips = c.trips.filter((t: any) => t.dn && isToday(t.gateOut || t.dnAt || t.entry));
  const bags = trips.reduce((s: number, t: any) => s + (t.bags || 0), 0);
  const bulk = trips.reduce((s: number, t: any) => s + (t.delivery === 'Bulk' ? (t.netMT || t.bulkMT || 0) : 0), 0);
  const byProduct: Record<string, number> = {};
  trips.forEach((t: any) => { const p = t.product || 'PCC'; byProduct[p] = (byProduct[p] || 0) + (t.delivery === 'Bulk' ? (t.netMT || t.bulkMT || 0) : (t.bags || 0) / BAGS_PER_MT); });
  return { trips, bags, bulk, mt: bags / BAGS_PER_MT + bulk, byProduct, inProgress: c.trips.filter((t: any) => !t.gateOut).length };
}

export function silos(c: any) {
  const prod = productionToday(c);
  const disp = dispatchToday(c).byProduct;
  return c.silos.map((s: any) => {
    const made = Object.values(prod).reduce((a: number, row: any) => a + (row[s.product] || 0), 0) as number;
    const sent = disp[s.product] || 0;
    return { ...s, made, sent, now: s.open + made - sent };
  });
}

// ---------- planning chain (BRD §6.4) ----------
export function planningChain(c: any, period: string) {
  const skuKey = (d: any) => `${d.sku}-${d.pack}${d.bag ? '-' + d.bag : ''}`;
  const hist = c.history.filter((h: any) => h.date.startsWith(period));
  // supplied (PAS): DN gate-out in the period — history (bags = PCC stitched/paste split, bulk ACSL = OPC bulk, bulk PCC) + live trips
  const supplied: Record<string, number> = {};
  const add = (k: string, v: number) => (supplied[k] = (supplied[k] || 0) + v);
  hist.forEach((h: any) => { add('PCC-Bag-Stitch', (h.bags * 0.82) / 20); add('PCC-Bag-Paste', (h.bags * 0.18) / 20); add('OPC-Bulk', h.bulkACSL); add('PCC-Bulk', h.bulkPCC); });
  c.trips.filter((t: any) => t.gateOut && localDay(t.gateOut).startsWith(period)).forEach((t: any) => {
    const st = SKU_TYPE[t.product || 'PCC'];
    if (t.delivery === 'Bulk') add(`${st}-Bulk`, t.netMT || t.bulkMT || 0); else add(`${st}-Bag-${t.bag || 'Stitch'}`, (t.bags || 0) / 20);
  });
  // planned (DAP): plan lines in period × std rate, mapped to SKU type; split over that SKU type's demand lines pro rata
  const plannedByType: Record<string, number> = { PCC: 0, OPC: 0 };
  c.planLines.filter((p: any) => p.date.startsWith(period)).forEach((p: any) => { plannedByType[SKU_TYPE[p.product]] += p.hours * (STD_RATE[p.mill]?.[p.product] || 0); });
  hist.forEach((h: any) => { plannedByType.PCC += (h.m3 + h.m1) * 1.02; plannedByType.OPC += h.m2 * 1.02; });
  const demand = c.skuDemand.filter((d: any) => d.period === period);
  const demandByType: Record<string, number> = {};
  demand.forEach((d: any) => (demandByType[d.sku] = (demandByType[d.sku] || 0) + d.qty));
  // FG stock change: silo closing - opening (today live) + packed undelivered bag balance change
  const silo = silos(c);
  const fgDelta: Record<string, number> = { PCC: 0, OPC: 0 };
  silo.forEach((s: any) => (fgDelta[SKU_TYPE[s.product]] += s.now - s.open));
  const rows = demand.map((d: any) => {
    const k = skuKey(d);
    const share = demandByType[d.sku] ? d.qty / demandByType[d.sku] : 0;
    const planned = plannedByType[d.sku] * share;
    const sup = supplied[k] || 0;
    const actual = sup + fgDelta[d.sku] * share;
    return { ...d, key: k, planned, supplied: sup, actual, unplanned: d.qty - planned, unsupplied: d.qty - sup, attainment: planned ? (actual / planned) * 100 : 0 };
  });
  // measured production (CCR) for reconciliation
  const measured: Record<string, number> = { PCC: 0, OPC: 0 };
  hist.forEach((h: any) => { measured.PCC += h.m1 + h.m3; measured.OPC += h.m2; });
  c.runs.filter((r: any) => localDay(r.start).startsWith(period)).forEach((r: any) => (measured[SKU_TYPE[r.product]] += runMT(r)));
  return { rows, measured, plannedByType, supplied };
}
