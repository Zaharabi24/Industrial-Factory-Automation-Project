import history from './history.json';
import { evaluateHeat } from './calc';

const today = new Date();
const iso = (d: Date) => d.toISOString();
const at = (h: number, m = 0, dayOffset = 0) => { const d = new Date(today); d.setDate(d.getDate() + dayOffset); d.setHours(h, m, 0, 0); return iso(d); };
const dayISO = (off: number) => { const d = new Date(today); d.setDate(d.getDate() + off); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const month = dayISO(0).slice(0, 7);

export const ROLES = ['Plant Head', 'CCR Operator', 'Lab & QC Manager', 'Store Manager', 'Security Operator', 'Logistics & Distribution Manager'];

export const USERS = [
  { id: 'u1', name: 'Md. Zaharabi Bhuiyain Rafi', login: 'rafi', companies: { ACL: 'Plant Head', AIL: 'Plant Head' } },
  { id: 'u2', name: 'Eng. Mostafizur Rahman', login: 'acl.planthead', companies: { ACL: 'Plant Head' } },
  { id: 'u3', name: 'Habib', login: 'acl.ccr', companies: { ACL: 'CCR Operator' } },
  { id: 'u4', name: 'R. Karim', login: 'acl.lab', companies: { ACL: 'Lab & QC Manager' } },
  { id: 'u5', name: 'Reza A. Ullah', login: 'acl.store', companies: { ACL: 'Store Manager' } },
  { id: 'u6', name: 'Gate Desk ACL', login: 'acl.security', companies: { ACL: 'Security Operator' } },
  { id: 'u7', name: 'Distribution In-charge', login: 'acl.logistics', companies: { ACL: 'Logistics & Distribution Manager' } },
  { id: 'u8', name: 'Plant Head AIL', login: 'ail.planthead', companies: { AIL: 'Plant Head' } },
  { id: 'u9', name: 'Riyad (Chemist)', login: 'ail.lab', companies: { AIL: 'Lab & QC Manager' } },
  { id: 'u10', name: 'Store Keeper AIL', login: 'ail.store', companies: { AIL: 'Store Manager' } },
  { id: 'u11', name: 'Gate Desk AIL', login: 'ail.security', companies: { AIL: 'Security Operator' } },
  { id: 'u12', name: 'Logistics In-charge AIL', login: 'ail.logistics', companies: { AIL: 'Logistics & Distribution Manager' } },
];

export const COMPANIES = {
  ACL: { code: 'ACL', name: 'Anwar Cement Ltd.', short: 'Anwar Cement', site: 'Tataitola, B.K. Roypara, Gazaria, Munshiganj', color: '#C55A11', packs: ['cement'] },
  AIL: { code: 'AIL', name: 'Anwar Ispat Ltd.', short: 'Anwar Ispat', site: 'Kunia Pachor, Targach, Gazipur', color: '#00807F', packs: ['steel'] },
};


// AGI indent with a stage history: stages = list of [stage, dayOffset, ref?]
const STG = ['Raised', 'Approved', 'RFQ', 'CS', 'PO/WO issued', 'Received (GRN)', 'Issued', 'Closed'];
const SRC: Record<string, string> = { Raised: 'AGI Online Approval', Approved: 'AGI Online Approval', RFQ: 'SCM', CS: 'SCM', 'PO/WO issued': 'SCM', 'Received (GRN)': 'Store (GRN)', Issued: 'Store (SRIN)', Closed: 'Store' };
function agi(no: string, raisedOff: number, dept: string, item: string, qty: number, unit: string, forWhat: { link?: string; purpose?: string }, steps: [string, number, string?][], extra: any = {}) {
  const history = [['Raised', raisedOff] as [string, number, string?], ...steps].map(([st, off, ref]) => ({ stage: st, at: at(10, 0, off), by: st === 'Raised' || ['Approved', 'RFQ', 'CS', 'PO/WO issued'].includes(st) ? SRC[st] : 'Store In-charge', ref: ref || '', source: SRC[st], auto: true }));
  const last = history[history.length - 1].stage;
  const stage = STG.indexOf(last);
  const issued = history.find((h) => h.stage === 'Issued');
  return { no, raised: dayISO(raisedOff), dept, item, qty, unit, link: forWhat.link || null, purpose: forWhat.purpose || '', stage, status: last === 'Closed' ? 'Closed' : 'Open', closedAt: last === 'Closed' ? history[history.length - 1].at : undefined, issuedAt: issued?.at, history, ...extra };
}

const mv = (item: string, qty: number, type: string, ref: string, date = dayISO(-30), extra = {}) => ({ id: Math.random().toString(36).slice(2, 9), item, qty, type, ref, date, ...extra });

function common(code: 'ACL' | 'AIL') {
  return {
    seq: {} as Record<string, number>,
    departments: code === 'ACL'
      ? ['Production', 'Mechanical', 'Electrical', 'Lab & QC', 'Distribution', 'Transport', 'Admin', 'Power', 'Civil', 'Store']
      : ['Melting (SMS)', 'Rolling Mill', 'Mechanical', 'Electrical', 'Lab & QC', 'Transport', 'Admin', 'Store', 'Logistics'],
    approvals: [] as any[],
    agiIndents: [] as any[], workOrders: [] as any[], grns: [] as any[], qcerts: [] as any[],
    lcShipments: [] as any[], srins: [] as any[], trips: [] as any[],
    audit: [] as any[], counts: [] as any[], shifts: {} as any, tickets: [] as any[], alerts: [] as any[],
  };
}

// ------------------------------------------------------------------ ACL
function seedACL() {
  const c: any = common('ACL');
  c.items = [
    { code: '6841', name: 'RM: Clinker', uom: 'MT', cat: 'Raw Material', safety: 6000 },
    { code: '6843', name: 'RM: Gypsum', uom: 'MT', cat: 'Raw Material', safety: 800 },
    { code: '6842', name: 'RM: D. Fly Ash', uom: 'MT', cat: 'Raw Material', safety: 1500 },
    { code: '6844', name: 'RM: Lime Stone', uom: 'MT', cat: 'Raw Material', safety: 1200 },
    { code: '6846', name: 'RM: Slag-1', uom: 'MT', cat: 'Raw Material', safety: 2000 },
    { code: '6459', name: 'Pp- 1 Ply Cement Bag (Anwar)', uom: 'Pcs', cat: 'Packing Material', safety: 150000 },
    { code: '6460', name: 'Pp1 Ply Cement Bag Anwar (EXP)', uom: 'Pcs', cat: 'Packing Material', safety: 20000 },
    { code: '4676', name: 'Grinding Aid', uom: 'kgs', cat: 'Imported Material', safety: 5000 },
    { code: '41020', name: 'Bearing 22228 CCK/W33', uom: 'Pcs', cat: 'Mechanical', safety: 4 },
    { code: '41187', name: 'V-Belt C-120', uom: 'Pcs', cat: 'Mechanical', safety: 20 },
    { code: '52310', name: 'ID Fan Motor Winding Wire 1.6 mm', uom: 'KG', cat: 'Electrical', safety: 50 },
  ];
  c.movements = [
    mv('6841', 14250, 'Opening', 'Physical count'), mv('6843', 1185, 'Opening', 'Physical count'), mv('6842', 3480, 'Opening', 'Physical count'),
    mv('6844', 2210, 'Opening', 'Physical count'), mv('6846', 9120, 'Opening', 'Physical count'), mv('6459', 162000, 'Opening', 'Physical count'),
    mv('6460', 24000, 'Opening', 'Physical count'), mv('4676', 4800, 'Opening', 'Physical count'), mv('41020', 4, 'Opening', 'Physical count'),
    mv('41187', 26, 'Opening', 'Physical count'), mv('52310', 18, 'Opening', 'Physical count'),
  ];
  c.mills = [
    { code: 'Mill-1', unit: 'Unit-1' }, { code: 'Mill-2', unit: 'Unit-1' }, { code: 'Mill-3', unit: 'Unit-2' },
  ];
  c.recipes = [
    { id: 'R-PCC-M12-v4', product: 'PCC', mills: ['Mill-1', 'Mill-2'], mix: { Clinker: 61.5, Gypsum: 5, 'Fly ash': 16, Limestone: 11.5, Slag: 6 }, status: 'Active', from: dayISO(-18) },
    { id: 'R-PCC-M3-v4', product: 'PCC', mills: ['Mill-3'], mix: { Clinker: 61.5, Gypsum: 5, 'Fly ash': 16, Limestone: 11.5, Slag: 6 }, status: 'Active', from: dayISO(-18) },
    { id: 'R-ACSL-v2', product: 'OPC-ACSL', mills: ['Mill-1', 'Mill-2', 'Mill-3'], mix: { Clinker: 75.5, Gypsum: 4.5, 'Fly ash': 20, Limestone: 0, Slag: 0 }, status: 'Active', from: dayISO(-60) },
    { id: 'R-OPC-M12-v2', product: 'OPC', mills: ['Mill-1', 'Mill-2'], mix: { Clinker: 69, Gypsum: 5, 'Fly ash': 0, Limestone: 15, Slag: 11 }, status: 'Active', from: dayISO(-60) },
    { id: 'R-OPC-M3-v2', product: 'OPC', mills: ['Mill-3'], mix: { Clinker: 77, Gypsum: 4, 'Fly ash': 0, Limestone: 11, Slag: 8 }, status: 'Active', from: dayISO(-60) },
    { id: 'R-OPCFF-v1', product: 'OPC(FF)', mills: ['Mill-1', 'Mill-2'], mix: { Clinker: 56, Gypsum: 5, 'Fly ash': 0, Limestone: 25, Slag: 14 }, status: 'Active', from: dayISO(-90) },
    { id: 'R-BIS-v1', product: 'PPC-BIS', mills: ['Mill-1', 'Mill-2', 'Mill-3'], mix: { Clinker: 56, Gypsum: 4, 'Fly ash': 30, Limestone: 4, Slag: 6 }, status: 'Active', from: dayISO(-90) },
  ];
  c.silos = [
    { code: 'Silo-1', product: 'OPC-ACSL', open: 940, capacity: 2500 }, { code: 'Silo-2', product: 'OPC', open: 210, capacity: 1500 }, { code: 'Silo-3', product: 'OPC(FF)', open: 60, capacity: 1000 },
    { code: 'Silo-4', product: 'PPC-BIS', open: 120, capacity: 1500 }, { code: 'Silo-6', product: 'PCC', open: 2860, capacity: 6000 },
  ];
  c.siloMoves = [];
  c.packedBagsOpen = 9800; // packed, undelivered bags at day start
  const fr = (cl: number, g: number, s: number, fa: number, ls: number) => ({ Clinker: cl, Gypsum: g, Slag: s, 'Fly ash': fa, Limestone: ls });
  c.runs = [
    { id: 'MR-M3-' + dayISO(0).slice(2).replace(/-/g, '') + '-A-1', mill: 'Mill-3', product: 'PCC', recipe: 'R-PCC-M3-v4', silo: 'Silo-6', shift: 'A', start: at(0), stop: at(8), status: 'Closed',
      open: fr(1000, 200, 300, 400, 500), close: fr(1000 + 528.6, 200 + 43, 300 + 51.6, 400 + 137.6, 500 + 99), hours: 8 },
    { id: 'MR-M1-' + dayISO(0).slice(2).replace(/-/g, '') + '-A-1', mill: 'Mill-1', product: 'PCC', recipe: 'R-PCC-M12-v4', silo: 'Silo-6', shift: 'A', start: at(0), stop: at(8), status: 'Closed',
      open: fr(100, 50, 60, 70, 80), close: fr(100 + 72.6, 50 + 5.9, 60 + 7.1, 70 + 18.9, 80 + 13.6), hours: 8 },
    { id: 'MR-M2-' + dayISO(0).slice(2).replace(/-/g, '') + '-A-1', mill: 'Mill-2', product: 'OPC-ACSL', recipe: 'R-ACSL-v2', silo: 'Silo-1', shift: 'A', start: at(0), stop: at(8), status: 'Closed',
      open: fr(300, 30, 0, 90, 0), close: fr(300 + 93.1, 30 + 5.5, 0, 90 + 24.7, 0), hours: 8 },
    { id: 'MR-M3-' + dayISO(0).slice(2).replace(/-/g, '') + '-B-1', mill: 'Mill-3', product: 'PCC', recipe: 'R-PCC-M3-v4', silo: 'Silo-6', shift: 'B', start: at(8), stop: null, status: 'Open',
      open: fr(1528.6, 243, 351.6, 537.6, 599), close: null, hours: null },
  ];
  const FI: Record<string, string> = { Clinker: '6841', Gypsum: '6843', 'Fly ash': '6842', Limestone: '6844', Slag: '6846' };
  c.runs.filter((r: any) => r.close).forEach((r: any) => Object.keys(FI).forEach((f) => {
    const q = Math.round(((r.close[f] || 0) - (r.open[f] || 0)) * 1000) / 1000;
    if (q > 0) c.movements.push(mv(FI[f], -q, 'Stock Out', `Consumption ${r.id}`, dayISO(0)));
  }));
  c.downtime = [
    { id: 'DT-M2-1', mill: 'Mill-2', equipment: 'ID fan', category: 'Electrical', reason: 'ID fan motor burn / trip', from: at(8), to: null, detail: 'ID fan motor burn — electrical rewinding' },
    { id: 'DT-M1-1', mill: 'Mill-1', equipment: 'Bucket elevator', category: 'Mechanical', reason: 'Bucket elevator', from: at(8, 30), to: at(9), detail: 'B/E chain slack' },
  ];
  c.reasonCodes = {
    Mechanical: ['RB jam / check', 'Bucket elevator', 'Return jam', 'Manhole / liner work'],
    Electrical: ['ID fan motor burn / trip', 'Compressor S/C trip', 'Bag filter check'],
    Process: ['Feed fluctuation', 'High residue'],
    'Power / utility': ['Power failure (PF)', 'REB power'],
    'Material shortage': ['Clinker stock low', 'Gypsum stock low'],
    'Planned maintenance': ['Scheduled maintenance (SM/SMM/MM)'],
    Other: ['Other'],
  };
  c.history = history;
  // QC
  c.millTests = [
    ['07:00', 4127, 9.84, 107, 72, 3, 0, 25, 0, 246, 32.4, 'Silo-4'], ['08:00', 4184, 9.28, 107, 72, 3, 0, 25, 0, null, null, 'Silo-4'],
    ['09:00', 3880, 11.36, 104, 80, 3, 3, 10, 4, null, null, 'Silo-6'], ['10:00', 4365, 8.72, 104, 80, 3, 3, 10, 4, 185, 31.2, 'Silo-6'],
    ['11:00', 4304, 8.96, 104, 80, 3, 3, 10, 4, null, null, 'Silo-6'], ['12:00', 4250, 9.42, 104, 80, 3, 3, 10, 4, null, null, 'Silo-6'],
    ['13:00', 4304, 9.08, 104, 80, 3, 3, 10, 4, null, 31.0, 'Silo-6'],
  ].map((r, i) => ({ id: 'QC-M3-' + i, date: dayISO(0), mill: 'Mill-3', time: r[0], fineness: r[1], residue: r[2], feed: r[3], mix: { Clinker: r[4], Gypsum: r[5], Slag: r[6], 'Fly ash': r[7], Limestone: r[8] }, initialSet: r[9], h2o: r[10], silo: r[11], by: 'R. Karim' }));
  c.packTests = [
    ['07:00', 4280, 9.52, null, null, 'Silo-6', 'DM-TA-22-4992'], ['08:00', 4365, 8.46, 188, 31.2, 'Silo-6', 'DM-TA-24-4130'],
    ['09:00', 4304, 8.72, null, 30.8, 'Silo-6', 'DM-TA-12-1502'], ['10:00', 4250, 9.46, 186, null, 'Silo-6', 'DM-TA-22-4158'],
    ['11:00', 4410, 8.04, null, null, 'Silo-6', 'DM-TA-12-4189'], ['13:00', 4304, 8.76, 190, 31.0, 'Silo-6', 'DM-TA-18-2207'],
  ].map((r, i) => ({ id: 'QC-PK-' + i, date: dayISO(0), time: r[0], fineness: r[1], residue: r[2], initialSet: r[3], h2o: r[4], silo: r[5], truck: r[6], by: 'R. Karim' }));
  c.chem = Array.from({ length: 10 }, (_, i) => {
    const base = 50 + Math.sin(i) * 1.2;
    return { id: 'CH-' + i, date: dayISO(-9 + i), point: i % 2 ? 'Packing' : 'Mill', A: +(base + 0.3).toFixed(2), B: +(base - 0.2).toFixed(2), C: +(base + 0.1).toFixed(2), SO3: +(2.6 + Math.cos(i) * 0.15).toFixed(2), IR: +(14 + Math.sin(i * 1.7)).toFixed(2), LOI: +(7.8 + Math.cos(i) * 0.4).toFixed(2), Cl: +(0.032 + (i % 3) * 0.001).toFixed(3), remarks: i % 2 ? 'C-59, G-5, F-15, L-13, S-8' : '' };
  });
  c.cementSpec = { fineness: [3500, 4800], residue: [0, 12], initialSet: [45, 300], SO3: [0, 3.5], LOI: [0, 9], Cl: [0, 0.1] };
  // Planning
  c.skuDemand = [
    { id: 'D1', period: month, sku: 'PCC', pack: 'Bag', bag: 'Stitch', qty: 52000 },
    { id: 'D2', period: month, sku: 'PCC', pack: 'Bag', bag: 'Paste', qty: 12000 },
    { id: 'D3', period: month, sku: 'PCC', pack: 'Bulk', bag: '', qty: 4500 },
    { id: 'D4', period: month, sku: 'OPC', pack: 'Bulk', bag: '', qty: 16000 },
    { id: 'D5', period: month, sku: 'OPC', pack: 'Bag', bag: 'Stitch', qty: 1500 },
    { id: 'D6', period: month, sku: 'OPC', pack: 'Bag', bag: 'Paste', qty: 600 },
  ];
  c.planLines = [
    { id: 'P1', date: dayISO(0), mill: 'Mill-1', product: 'PCC', hours: 22 },
    { id: 'P2', date: dayISO(0), mill: 'Mill-2', product: 'OPC-ACSL', hours: 22 },
    { id: 'P3', date: dayISO(0), mill: 'Mill-3', product: 'PCC', hours: 22 },
  ];
  c.salesPlan = ['01', '02', '03', '04', '05', '06', '07', '08', '09', '10', '11', '12'].map((m, i) => ({
    month: `2026-${m}`, PCC: 70000 + i * 900, OPC: 17000 + (i % 4) * 400, pricePCC: 9200, priceOPC: 9800,
    actualPCC: i < 11 ? 66000 + i * 850 + (i % 3) * 1200 : 0, actualOPC: i < 11 ? 16200 + (i % 4) * 380 : 0,
  }));
  // Sales orders and logistics
  c.ghats = Array.from({ length: 12 }, (_, i) => `Ghat-${i + 1}`).concat(['Main Loading Point', 'Bulk Loading Bay']);
  c.salesOrders = [
    { no: 'ACL/2026/24290', party: 'Rahman Traders', address: 'Narayanganj', product: 'PCC', bag: 'Stitch', qtyBags: 4000, deliveredBags: 1600, valid: dayISO(10) },
    { no: 'ACL/2026/24311', party: 'Mollah Enterprise', address: 'Munshiganj Sadar', product: 'PCC', bag: 'Paste', qtyBags: 2000, deliveredBags: 0, valid: dayISO(6) },
    { no: 'ACL/2026/24318', party: 'Anwar Cement Sheet Ltd.', address: 'ACSL Factory', product: 'OPC-ACSL', bulkMT: 600, deliveredMT: 0, valid: dayISO(2) },
    { no: 'ACL/2026/24322', party: 'Depot-05 Cumilla', address: 'Cumilla depot', product: 'PCC', bag: 'Stitch', qtyBags: 6000, deliveredBags: 2400, valid: dayISO(15) },
    { no: 'ACL/2026/23950', party: 'Shapla Builders', address: 'Dhaka', product: 'PCC', bag: 'Stitch', qtyBags: 800, deliveredBags: 800, valid: dayISO(-3) },
  ];
  c.vendors = [
    { id: 'V1', name: 'Meghna Transport Agency', type: 'Transport', contact: 'Md. Selim', mobile: '01711-000111', licence: 'TL-5521', status: 'Enlisted', docExpiry: dayISO(140) },
    { id: 'V2', name: 'Padma Trawler Service', type: 'Trawler / Ghat', contact: 'Jalal Master', mobile: '01819-223344', licence: 'TL-7710', status: 'Enlisted', docExpiry: dayISO(60) },
    { id: 'V3', name: 'Rupali Carriers', type: 'Transport', contact: 'Kamal', mobile: '01911-445566', licence: 'TL-8890', status: 'Pending', docExpiry: dayISO(200) },
  ];
  c.vehicles = [
    { no: 'DM-TA-22-4992', class: 'Hire Vehicle', vendor: 'V1', capacity: 20 }, { no: 'DM-TA-11-2041', class: 'Own Vehicle', capacity: 20 },
    { no: 'DM-SHA-14-7781', class: 'Party Vehicle / Party Troller', capacity: 25 }, { no: 'MV Sagor Troller-3', class: 'Depo Troller', capacity: 200 },
    { no: 'BULK-ACSL-07', class: 'Own Vehicle', capacity: 35 },
  ];
  c.trips = [
    { id: 'ACL-TKN-1', token: 'ACL-TKN-' + dayISO(0).slice(2).replace(/-/g, '') + '-0041', vehicle: 'DM-TA-22-4992', driver: 'Abdul Kader', mobile: '01712-345678', party: 'Rahman Traders', purpose: 'Cement loading', entry: at(9, 10), stage: 'Tare weighed', tare: 7.42, gross: null, cls: 'Hire Vehicle', delivery: 'Bag', so: [], ghat: '', bags: 0, burst: 0, ls: null, dn: null },
    { id: 'ACL-TKN-2', token: 'ACL-TKN-' + dayISO(0).slice(2).replace(/-/g, '') + '-0040', vehicle: 'BULK-ACSL-07', driver: 'Nurul Islam', mobile: '01815-998877', party: 'Anwar Cement Sheet Ltd.', purpose: 'Bulk loading', entry: at(8, 40), stage: 'Loading', tare: 12.1, gross: null, cls: 'Own Vehicle', delivery: 'Bulk', so: ['ACL/2026/24318'], ghat: 'Bulk Loading Bay', bags: 0, bulkMT: 30, ls: 'ACL-LS-26-0388', dn: null },
    { id: 'ACL-TKN-3', token: 'ACL-TKN-' + dayISO(0).slice(2).replace(/-/g, '') + '-0038', vehicle: 'DM-SHA-14-7781', driver: 'Mizan', mobile: '01716-112233', party: 'Depot-05 Cumilla', purpose: 'Cement loading', entry: at(7, 55), stage: 'Gate-out', tare: 8.05, gross: 28.31, cls: 'Party Vehicle / Party Troller', delivery: 'Bag', so: ['ACL/2026/24322'], ghat: 'Main Loading Point', bags: 400, burst: 2, ls: 'ACL-LS-26-0387', dn: 'ACL/26/067730', gateOut: at(9, 5) },
  ];
  c.trips.push({ id: 'ACL-TKN-4', token: 'ACL-TKN-' + dayISO(0).slice(2).replace(/-/g, '') + '-0042', vehicle: 'DM-TA-15-3310', driver: 'Rubel', mobile: '01719-554433', party: 'Meghna Transport Agency', purpose: 'Raw material delivery', direction: 'In', entry: at(10, 5), stage: 'Gross weighed', gross: 31.62, grossAt: at(10, 12), tare: null, cls: 'Hire Vehicle', delivery: 'Bulk', so: [], ghat: '', bags: 0, nf: [], fgLines: [], weighReason: 'Weighbridge indicator' });
  c.tickets = [{ no: 'ACL-WB-5001', at: at(10, 12), trip: 'ACL-TKN-4', token: 'ACL-TKN-' + dayISO(0).slice(2).replace(/-/g, '') + '-0042', vehicle: 'DM-TA-15-3310', kind: 'gross', weight: 31.62, net: null, mode: 'Weighbridge indicator', by: 'Gate Desk ACL' }];
  // Store chain samples
  c.agiIndents = [
    agi('AGI-IND-26-11874', 0, 'Electrical', 'ID fan motor rewinding (315 kW)', 1, 'job', { link: 'DT-M2-1' }, [['Approved', 0, 'AGI approval 4471'], ['RFQ', 0], ['CS', 0, 'CS-26-0912']]),
    agi('AGI-IND-26-11873', 0, 'Mechanical', 'Bucket elevator chain link 160 mm', 24, 'pcs', { link: 'DT-M1-1' }, [['Approved', 0], ['RFQ', 0], ['CS', 0], ['PO/WO issued', 0, 'WO 26/731'], ['Received (GRN)', 0, 'RN # 26/1702'], ['Issued', 0, 'SRIN 20531'], ['Closed', 0]]),
    agi('AGI-IND-26-11861', -3, 'Mechanical', 'Bearing 22228 CCK/W33', 4, 'Pcs', { purpose: 'Mill-1 spare' }, [['Approved', -2], ['RFQ', -2], ['CS', -1], ['PO/WO issued', -1, 'WO 26/701 · H.Mill Machineries']], { itemCode: '41020', wo: '26/701', supplier: 'H.Mill Machineries', ordered: 4 }),
    agi('AGI-IND-26-11790', -6, 'Packing', 'Packer spout rubber', 40, 'pcs', { purpose: 'Routine' }, [['Approved', -6], ['RFQ', -5], ['CS', -4], ['PO/WO issued', -3], ['Received (GRN)', -1], ['Issued', 0], ['Closed', 0]]),
    agi('AGI-IND-26-11655', -14, 'Mechanical', 'Return-belt idler stud bolt M36', 60, 'pcs', { purpose: 'RB jam — repeat failure' }, [['Approved', -13], ['RFQ', -11], ['CS', -9], ['PO/WO issued', -7, 'WO 26/688'], ['Received (GRN)', -1, 'RN # 26/1688']], { ordered: 60, received: 60 }),
    agi('AGI-IND-26-11502', -20, 'Lab & QC', 'Blaine apparatus mercury & cell', 1, 'set', { purpose: 'Calibration' }, [['Approved', -19], ['RFQ', -16], ['CS', -12], ['PO/WO issued', -9], ['Received (GRN)', -2, 'RN # 26/1679']], { ordered: 1, received: 1 }),
    agi('AGI-IND-26-11320', -28, 'Electrical', 'Cable lug 240 sq mm', 100, 'pcs', { purpose: 'Stock' }, [['Approved', -27], ['RFQ', -25], ['CS', -23], ['PO/WO issued', -21], ['Received (GRN)', -17], ['Issued', -16], ['Closed', -16]]),
    agi('AGI-IND-26-11411', -24, 'Production', 'Grinding media 25 mm (Mill-1)', 3, 'MT', { purpose: 'Charge top-up' }, [['Approved', -22], ['RFQ', -18, 'RFQ-26-0377']]),
  ];
  c.workOrders = [{ no: '26/701', agi: 'AGI-IND-26-11861', supplier: 'H.Mill Machineries', date: dayISO(-4), lines: [{ item: '41020', qty: 4, received: 0 }], status: 'Open' }];
  c.lcShipments = [
    { ref: 'LC-296026020701', item: '6841', captain: 'Capt. Wang Lei', vessel: 'MV Sagor-3', expectedMT: 8000, details: 'Clinker from Thailand; B/L 8,000 MT', stage: 'Unloading', deliveries: [
      { id: 'L1', lighter: 'MV Al-Madina', port: 'Chattogram outer anchorage', expected: 2200, received: 2210, weight: 2197.9, date: dayISO(0), stocked: true },
      { id: 'L2', lighter: 'MV Rupsha-7', port: 'Chattogram outer anchorage', expected: 2000, received: null, weight: null, date: null, stocked: false },
    ] },
  ];
  c.movements.push(mv('6841', 2197.9, 'Stock In', 'LC-296026020701 / MV Al-Madina (verified weight)', dayISO(0)));
  c.lcShipments.push({ ref: 'LC-296026020632', item: '6846', captain: 'Capt. Liu Yang', vessel: 'MV Ares', expectedMT: 8000, details: 'Granulated B.F. slag from China (via Cemcoa); B/L 8,000 MT', stage: 'Unloading', deliveries: [
    { id: 'S1', lighter: 'MV Padma-2', port: 'Chattogram outer anchorage', expected: 2350, received: 2350, weight: 2350, date: dayISO(0), stocked: false, hold: true },
    { id: 'S2', lighter: 'MV Kirtonkhola-5', port: 'Chattogram outer anchorage', expected: 2000, received: null, weight: null, date: null, stocked: false },
  ] });
  c.srins = [{ no: '20528', dept: 'Distribution', date: dayISO(-1), lines: [{ item: '6460', req: 1200, issued: 1200, section: 'Export loading', remarks: 'Muhuri Fishing' }], signoff: { prepared: 'Store', authorized: 'Plant Head', issued: 'Store', received: 'Debabrata Datta', kardex: 'Store' } }];
  c.movements.push(mv('6460', -1200, 'Stock Out', 'SRIN 20528', dayISO(-1)));
  c.machines = [
    { code: 'Mill-1', name: 'Ball Mill-1', cat: 'Prime Machine', area: 'Unit-1 Grinding', spec: 'Ball mill, closed circuit, 2009', status: 'Running', capacity: 15, unit: 'tonnes/hour', availability: 'Available' },
    { code: 'Mill-2', name: 'Ball Mill-2', cat: 'Prime Machine', area: 'Unit-1 Grinding', spec: 'Ball mill, closed circuit, 2009', status: 'Under Maintenance', capacity: 15, unit: 'tonnes/hour', availability: 'Not Available' },
    { code: 'Mill-3', name: 'Ball Mill-3', cat: 'Prime Machine', area: 'Unit-2 Grinding', spec: 'Ball mill with high-efficiency separator, 2018', status: 'Running', capacity: 107, unit: 'tonnes/hour', availability: 'Available' },
    { code: 'PK-R1', name: 'Rotary Packer', cat: 'Prime Machine', area: 'Packing', spec: '8-spout rotary packer', status: 'Running', capacity: 2200, unit: 'bags/hour', availability: 'Available' },
    { code: 'PK-S1', name: 'Stationary Packer', cat: 'Prime Machine', area: 'Packing', spec: '2-spout stationary packer', status: 'Idle', capacity: 700, unit: 'bags/hour', availability: 'Partially Available' },
    { code: 'CMP-1', name: 'Air Compressor-1', cat: 'Additional Machine', area: 'Utilities', spec: 'Screw compressor 110 kW', status: 'Running', capacity: 110, unit: 'kW', availability: 'Available' },
  ];
  c.machinePeriods = [
    { id: 'MP1', machine: 'Mill-3', date: dayISO(-1), planned: 24, idle: 2, idleUnit: 'Hours', downtime: 0, actual: 2200, good: 2200 },
    { id: 'MP2', machine: 'Mill-1', date: dayISO(-1), planned: 24, idle: 0, idleUnit: 'Hours', downtime: 4, actual: 290, good: 290 },
    { id: 'MP3', machine: 'PK-R1', date: dayISO(-1), planned: 20, idle: 90, idleUnit: 'Minutes', downtime: 1, actual: 36500, good: 36380 },
  ];
  c.approvals = [
    { id: 'AP-1', type: 'QC deviation', ref: 'LC-296026020701 / MV Al-Madina', title: 'Accept clinker lighter at C₃S 55.8% (min 57%)', raisedBy: 'R. Karim', raisedRole: 'Lab & QC Manager', date: at(7, 30), steps: [{ role: 'Lab & QC Manager', status: 'Approved', by: 'R. Karim (self-raised → not allowed)' }], chain: ['Plant Head'], status: 'Pending' },
  ];
  c.approvals[0].steps = [];
  c.parties = ['Rahman Traders', 'Mollah Enterprise', 'Anwar Cement Sheet Ltd.', 'Depot-05 Cumilla', 'Shapla Builders', 'H.Mill Machineries', 'Meghna Transport Agency'];
  return c;
}

// ------------------------------------------------------------------ AIL
function seedAIL() {
  const c: any = common('AIL');
  c.nfCategories = ['Aluminium', 'Copper', 'Lead / Battery', 'Brass', 'Stainless Steel'];
  c.items = [
    { code: '6261', name: 'Heavy Melting Scrap (HMS-1 & 2)', uom: 'MT', cat: 'Raw Material', safety: 3000 },
    { code: '10139', name: 'Sponge Iron (S I)', uom: 'MT', cat: 'Raw Material', safety: 800 },
    { code: '3970', name: 'Cast Iron (C.I)', uom: 'MT', cat: 'Raw Material', safety: 200 },
    { code: '5244', name: 'Ferro Manganese', uom: 'kg', cat: 'Raw Material', safety: 8000 },
    { code: '9936', name: 'Silico Manganese', uom: 'kg', cat: 'Raw Material', safety: 10000 },
    { code: '5246', name: 'Ferro Silicon', uom: 'kg', cat: 'Raw Material', safety: 3000 },
    { code: '90064', name: 'Light Aluminum From HMS', uom: 'MT', cat: 'Non-Ferrous', safety: 0, nf: { category: 'Aluminium', material: 'Light aluminium scrap' } },
    { code: '90182', name: 'Copper Wire From HMS', uom: 'kg', cat: 'Non-Ferrous', safety: 0, nf: { category: 'Copper', material: 'Copper wire / winding' } },
    { code: '91990', name: 'Battery From HMS', uom: 'MT', cat: 'Non-Ferrous', safety: 0, nf: { category: 'Lead / Battery', material: 'Lead-acid battery' } },
    { code: '5402', name: 'Fire Bricks (Standard) 230x115x75mm', uom: 'pcs', cat: 'Refractory', safety: 2000 },
    { code: '9982', name: 'Slide Gate Plate 30mm', uom: 'pcs', cat: 'Refractory', safety: 10 },
  ];
  c.movements = [
    mv('6261', 4200, 'Opening', 'Physical count'), mv('10139', 950, 'Opening', 'Physical count'), mv('3970', 260, 'Opening', 'Physical count'),
    mv('5244', 9200, 'Opening', 'Physical count'), mv('9936', 9600, 'Opening', 'Physical count'), mv('5246', 3400, 'Opening', 'Physical count'),
    mv('90064', 6.4, 'Stock In', 'Scrap separation', dayISO(-5)), mv('90182', 820, 'Stock In', 'Scrap separation', dayISO(-5)), mv('91990', 3.1, 'Stock In', 'Scrap separation', dayISO(-5)),
    mv('5402', 1850, 'Opening', 'Physical count'), mv('9982', 14, 'Opening', 'Physical count'),
  ];
  c.furnaces = [
    ...['A', 'B', 'C', 'D', 'E', 'F'].map((l) => ({ code: `FUR-20-${l}`, display: `20 ton-${l}`, type: '20 MT', capacity: 20 })),
    { code: 'FUR-12-A', display: '12 ton-A', type: '12 MT', capacity: 12 }, { code: 'FUR-12-B', display: '12 ton-B', type: '12 MT', capacity: 12 },
  ];
  const chem = (C, Si, Mn, P, S, Cr, Cu, Ni, Mo, V, Sn) => ({ C, Si, Mn, P, S, Cr, Cu, Ni, Mo, V, Sn });
  const test = (id, heat, point, cycle, x, grade, at_, chemist = 'Riyad') => { const e = evaluateHeat(x, grade); return { id, heat, point, cycle, ...x, CE: e.CE, cuIndex: e.cuIndex, decision: e.decision, at: at_, chemist }; };
  c.heats = [
    { no: 'D-052', furnace: 'FUR-20-D', date: dayISO(0), shift: 'A', grade: '500DWR', charge: 20.4, melter: 'Akbor', shiftIC: 'Dolar', hotLen: '6210 / 16mm', opened: at(1, 10), status: 'Released', fgMT: 18.6, released: 18.6,
      cycles: [{ n: 1, type: 'Initial', point: '50%', test: 'T-052-1', Mn: 60, SiMn: 90, uom: 'kg', start: at(1, 10), end: at(3, 0) }, { n: 1, type: 'Initial', point: '100%', test: 'T-052-2', Mn: 0, SiMn: 0, uom: 'kg', start: at(3, 0), end: at(4, 0) }] },
    { no: 'D-053', furnace: 'FUR-20-A', date: dayISO(0), shift: 'A', grade: '500DWR', charge: 20.1, melter: 'Mahtab', shiftIC: 'Dolar', hotLen: '6300 / 20mm', opened: at(2, 0), status: 'Correction Required', fgMT: null,
      cycles: [{ n: 1, type: 'Initial', point: '50%', test: 'T-053-1', Mn: 55, SiMn: 85, uom: 'kg', start: at(2, 0), end: at(4, 0) }, { n: 1, type: 'Initial', point: '100%', test: 'T-053-2', Mn: 0, SiMn: 0, uom: 'kg', start: at(4, 0), end: at(5, 0) }] },
    { no: 'D-054', furnace: 'FUR-12-A', date: dayISO(0), shift: 'B', grade: '500CWR', charge: 12.0, melter: 'Salah', shiftIC: 'Sachin', hotLen: '6210 / 12mm', opened: at(8, 20), status: 'Waiting for QC (50%)', fgMT: null,
      cycles: [{ n: 1, type: 'Initial', point: '50%', test: null, Mn: 0, SiMn: 0, uom: 'kg', start: at(8, 20), end: null }] },
    { no: 'D-055', furnace: 'FUR-20-B', date: dayISO(0), shift: 'A', grade: '500DWR', charge: 20.0, melter: 'Akbor', shiftIC: 'Dolar', hotLen: '6210 / 16mm', opened: at(3, 0), status: 'HOLD', fgMT: null,
      cycles: [{ n: 1, type: 'Initial', point: '50%', test: 'T-055-1', Mn: 50, SiMn: 80, uom: 'kg', start: at(3, 0), end: at(5, 0) }, { n: 1, type: 'Initial', point: '100%', test: 'T-055-2', Mn: 0, SiMn: 0, uom: 'kg', start: at(5, 0), end: at(6, 0) }] },
    { no: 'D-051', furnace: 'FUR-20-C', date: dayISO(0), shift: 'A', grade: '500DWR', charge: 20.2, melter: 'Habib', shiftIC: 'Dolar', hotLen: '6300 / 20mm', opened: at(0, 20), status: 'Released', fgMT: 18.9, released: 18.9,
      cycles: [{ n: 1, type: 'Initial', point: '50%', test: 'T-051-1', Mn: 65, SiMn: 95, uom: 'kg', start: at(0, 20), end: at(2, 0) }, { n: 1, type: 'Initial', point: '100%', test: 'T-051-2', Mn: 0, SiMn: 0, uom: 'kg', start: at(2, 0), end: at(3, 0) }, { n: 2, type: 'Correction', point: 'Correction', test: 'T-051-3', Mn: 25, SiMn: 30, uom: 'kg', start: at(3, 0), end: at(3, 40) }] },
  ];
  c.tests = [
    test('T-052-1', 'D-052', '50%', 1, chem(0.27, 0.18, 0.55, 0.036, 0.03, 0.15, 0.19, 0.06, 0.013, 0.005, 0.015), '500DWR', at(2, 10)),
    test('T-052-2', 'D-052', '100%', 1, chem(0.30, 0.24, 0.75, 0.035, 0.03, 0.15, 0.19, 0.06, 0.013, 0.005, 0.015), '500DWR', at(3, 50)),
    test('T-053-1', 'D-053', '50%', 1, chem(0.28, 0.2, 0.6, 0.038, 0.043, 0.12, 0.18, 0.05, 0.008, 0.006, 0.014), '500DWR', at(3, 10)),
    test('T-053-2', 'D-053', '100%', 1, chem(0.27, 0.29, 0.86, 0.038, 0.039, 0.12, 0.18, 0.05, 0.008, 0.006, 0.014), '500DWR', at(5, 10)),
    test('T-055-1', 'D-055', '50%', 1, chem(0.28, 0.3, 0.6, 0.05, 0.025, 0.13, 0.1, 0.03, 0.001, 0.008, 0.006), '500DWR', at(4, 0)),
    test('T-055-2', 'D-055', '100%', 1, chem(0.30, 0.35, 0.72, 0.052, 0.025, 0.13, 0.1, 0.03, 0.001, 0.008, 0.006), '500DWR', at(6, 10)),
    test('T-051-1', 'D-051', '50%', 1, chem(0.26, 0.2, 0.55, 0.042, 0.026, 0.17, 0.11, 0.08, 0.009, 0.006, 0.007), '500DWR', at(1, 30)),
    test('T-051-2', 'D-051', '100%', 1, chem(0.30, 0.26, 0.62, 0.042, 0.026, 0.17, 0.11, 0.08, 0.009, 0.006, 0.007), '500DWR', at(2, 50)),
    test('T-051-3', 'D-051', 'Correction', 2, chem(0.31, 0.28, 0.84, 0.032, 0.026, 0.17, 0.11, 0.08, 0.009, 0.006, 0.007), '500DWR', at(3, 50)),
  ];
  // force the approved heats' final test decision to Approved (within all limits)
  // stage records
  c.stage = {
    // released quantities waiting to be received by the next stage
    billet: [{ id: 'BL-1', heat: 'D-051', grade: '500DWR', receivedMT: 18.9, size: '125 x 125 mm', length: 6300, pcs: 24, mt: 18.4, loss: 0.5, shift: 'A', date: dayISO(0), releasedMT: 18.4, releasedPcs: 24 }],
    rolling: [{ id: 'RM-1', heat: 'D-051', grade: '500DWR', recvPcs: 24, recvMT: 18.4, dia: 20, rolledPcs: 24, outMT: 17.9, missRoll: 0.2, crop: 0.3, date: dayISO(0), releasedMT: 17.9 }],
    cooling: [{ id: 'CP-1', heat: 'D-051', grade: '500DWR', dia: 20, recvMT: 17.9, position: 'Cooling bed-2', placedAt: at(6, 30), toCutting: 17.9, loss: 0, date: dayISO(0) }],
    cutting: [{ id: 'CT-1', heat: 'D-051', grade: '500DWR', dia: 20, recvMT: 17.9, length: '12 m', bendMT: 4.2, bendPcs: 142, straightMT: 13.4, straightPcs: 452, scrap: 0.3, date: dayISO(0) }],
  };
  c.fg = [
    { id: 'FG-1', heat: 'D-051', grade: '500DWR', dia: 20, form: 'Bend', mt: 4.2, pcs: 142, date: dayISO(0) },
    { id: 'FG-2', heat: 'D-051', grade: '500DWR', dia: 20, form: 'Straight', mt: 13.4, pcs: 452, date: dayISO(0) },
    { id: 'FG-0', heat: 'D-044', grade: '500DWR', dia: 16, form: 'Straight', mt: 46.5, pcs: 2452, date: dayISO(-1) },
    { id: 'FG-00', heat: 'D-046', grade: '500DWR', dia: 12, form: 'Bend', mt: 21.8, pcs: 2045, date: dayISO(-1) },
  ];
  c.scrapSeparation = [{ id: 'SS-1', date: dayISO(-5), shift: 'B', source: 'HMS lot LC-3037-2611', ferrousMT: 412.5, nf: [{ item: '90064', qty: 6.4 }, { item: '90182', qty: 820 }, { item: '91990', qty: 3.1 }] }];
  c.salesPlan = ['01', '02', '03', '04', '05', '06', '07', '08', '09', '10', '11', '12'].map((m, i) => ({
    month: `2026-${m}`, Bend: 4200 + i * 60, Straight: 13800 + i * 120, priceBend: 92000, priceStraight: 94500,
    actualBend: i < 11 ? 3900 + i * 55 + (i % 3) * 140 : 0, actualStraight: i < 11 ? 13100 + i * 110 + (i % 2) * 300 : 0,
  }));
  c.salesOrders = [
    { no: 'AIL/2026/SO-1182', party: 'Bashundhara Builders', address: 'Dhaka', product: 'Rebar 20 mm 500DWR', qtyMT: 30, deliveredMT: 0, valid: dayISO(9) },
    { no: 'AIL/2026/SO-1190', party: 'Metro Scrap Traders', address: 'Tongi', product: 'Non-Ferrous scrap', qtyMT: 5, deliveredMT: 0, valid: dayISO(5) },
  ];
  c.vendors = [{ id: 'V1', name: 'Gazipur Transport Line', type: 'Transport', contact: 'Rafiq', mobile: '01713-777888', licence: 'TL-3301', status: 'Enlisted', docExpiry: dayISO(90) }];
  c.vehicles = [{ no: 'DM-TA-18-5520', class: 'Hire Vehicle', vendor: 'V1', capacity: 15 }, { no: 'GAZ-TA-11-0907', class: 'Party Vehicle / Party Troller', capacity: 10 }];
  c.ghats = ['Main Gate', 'FG Yard', 'Scrap Yard'];
  c.trips = [
    { id: 'AIL-TKN-1', token: 'AIL-TKN-' + dayISO(0).slice(2).replace(/-/g, '') + '-0012', vehicle: 'GAZ-TA-11-0907', driver: 'Shahin', mobile: '01717-121212', party: 'Metro Scrap Traders', purpose: 'Non-Ferrous dispatch', entry: at(9, 0), stage: 'Tare weighed', tare: 4.86, gross: null, cls: 'Party Vehicle / Party Troller', delivery: 'Bulk', so: ['AIL/2026/SO-1190'], nf: [], docs: [] },
  ];
  c.lcShipments = [{ ref: 'LC-3037-2611', item: '6261', captain: 'Capt. R. Fernando', vessel: 'MV Ocean Pride', expectedMT: 12000, details: 'HMS 80:20 from Chile', stage: 'Expected', deliveries: [] }];
  c.machines = [
    ...c.furnaces.map((f) => ({ code: f.code, name: `Induction Furnace ${f.display}`, cat: 'Prime Machine', area: 'Melting (SMS)', spec: `Induction furnace ${f.type}`, status: f.code === 'FUR-20-F' ? 'Under Maintenance' : 'Running', capacity: f.capacity / 2.5, unit: 'tonnes/hour', availability: f.code === 'FUR-20-F' ? 'Not Available' : 'Available' })),
    { code: 'CCM-1', name: 'Continuous Casting Machine', cat: 'Prime Machine', area: 'Billet casting', spec: '3-strand CCM', status: 'Running', capacity: 30, unit: 'tonnes/hour', availability: 'Available' },
    { code: 'RM-1', name: 'Roughing Mill', cat: 'Prime Machine', area: 'Rolling Mill', spec: '6-stand roughing train', status: 'Running', capacity: 45, unit: 'tonnes/hour', availability: 'Available' },
    { code: 'SH-1', name: 'Cold Shear', cat: 'Additional Machine', area: 'Cutting Pad', spec: 'Cold shear 400 t', status: 'Running', capacity: 60, unit: 'tonnes/hour', availability: 'Available' },
  ];
  c.machinePeriods = [
    { id: 'MP1', machine: 'RM-1', date: dayISO(-1), planned: 22, idle: 1.5, idleUnit: 'Hours', downtime: 2, actual: 760, good: 742 },
    { id: 'MP2', machine: 'FUR-20-A', date: dayISO(-1), planned: 24, idle: 0, idleUnit: 'Hours', downtime: 1, actual: 162, good: 158 },
  ];
  c.agiIndents = [
    agi('AGI-IND-26-20411', -9, 'Melting (SMS)', 'Fire bricks (standard) 230x115x75 mm', 600, 'pcs', { link: 'FUR-20-F' }, [['Approved', -8], ['RFQ', -6], ['CS', -3, 'CS-26-1180']], { itemCode: '5402' }),
    agi('AGI-IND-26-20398', -15, 'Rolling Mill', 'Roughing stand bearing 22230', 4, 'pcs', { link: 'RM-1' }, [['Approved', -14], ['RFQ', -12], ['CS', -10], ['PO/WO issued', -6, 'WO 26/402']]),
    agi('AGI-IND-26-20377', -25, 'Electrical', 'Sensor 460551/110132', 2, 'Nos', { purpose: 'CCM level control' }, [['Approved', -24], ['RFQ', -22], ['CS', -20], ['PO/WO issued', -18, 'PO F26/1237 · Banglamark'], ['Received (GRN)', -13, 'Challan MRK/SPQ/SENB/2026/86'], ['Issued', -13], ['Closed', -12]]),
    agi('AGI-IND-26-20430', -2, 'Mechanical', 'Slide gate plate 30 mm', 12, 'pcs', { link: 'CCM-1' }, [['Approved', -1]], { itemCode: '9982' }),
  ];
  c.parties = ['Bashundhara Builders', 'Metro Scrap Traders', 'Gazipur Transport Line', 'Banglamark Corporation'];
  c.dailyTargetMT = 80;
  return c;
}

export function seed() {
  return { version: 1, companies: { ACL: seedACL(), AIL: seedAIL() } };
}
