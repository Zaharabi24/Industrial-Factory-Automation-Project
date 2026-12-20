# Factory Automation Platform — Prototype

Clickable prototype of the *Factory Automation Platform* BRD (`Factory_Automation_Platform_BRD.docx`): one SaaS platform with separate environments for **Anwar Cement Ltd.** and **Anwar Ispat Ltd.**

## Run

```bash
npm install
npm run dev        # http://localhost:5180
```

- `/` company portal · `/acl` and `/ail` company landing pages with login
- Demo accounts are listed on each login page; the password for all of them is `demo`
- `rafi` is mapped to both companies (Plant Head) and shows the Company Selector
- Sample data lives in the browser (localStorage) and is re-seeded each day; use **Reset sample data** in the sidebar to start again

## What is included

| Area | Anwar Cement Ltd. | Anwar Ispat Ltd. |
|---|---|---|
| Production & Plan | Plant Today, Daily Report (auto-built, day close), SKU demand (PCC/OPC × Bag/Bulk × Stitch/Paste), Demand → DAP → PAS → Actual Production | Furnace board (8 furnaces), heats with 50% / 100% / correction cycles, Mn & SiMn per cycle, Billet (PCS + MT), Roughing Mill, Cooling Pad, Cutting Pad, Bend / Straight FG, scrap separation |
| CCR | Mill Log: product runs, feeder totalisers, measured vs estimated MT, mix vs recipe, coded downtime | — (not available) |
| QC & Lab | Hourly mill test, packing sample, shift / 24 h chemistry, SQC (I-MR, Cpk) | Heat chemistry vs grade limits (BDS ISO 6935-2:2016), CE, Cu index, tramp, HOLD / downgrade / deviation, SQC |
| Store | AGI Indent Tracker (Raised → Approved → RFQ → CS → PO/WO → GRN → Issued → Closed); Raw Material Yard with QC hold and dry-weight release; Work Order → GRN → Quality certificate (Lab → Plant Head) → Stock In; LC shipments with quantity & weight verification; SRIN stock out; safety stock | same + Non-Ferrous classification |
| Logistics | Entry token, tare / gross scaling, Sales Order check, Loading Slip, Ghat filter, weighbridge variance approval, Delivery Note, gate-out, vendors | Entry token, scaling, Non-Ferrous / FG item recording, net weight, Scaling Copy, DN, VAT Copy, MTC |
| Shared | Machinery register & OEE, Production Dashboard vs sales plan, approvals engine (segregation of duties), audit trail | |

## v0.2 improvements

The full audit, gap list and function → input → output → approval map is in [`docs/platform-audit-and-mapping.md`](docs/platform-audit-and-mapping.md). Highlights:

- **Production Status** page for both companies: progress vs plan, mill/furnace timelines, silo levels, stage pipeline (WIP and yield), heat tracker.
- **Master Data** module: items, Sales Orders (with CSV import), parties, vehicles, Ghats, recipes, specifications, departments.
- **Weighbridge** tab with empty / loaded scale inputs, ticket register and scaling copies; empty weight can be captured at entry; inbound deliveries (loaded → empty) linked to LC / GRN receipts.
- **Approval chains** added: requisitions, stock adjustments (physical count), recipe changes, spec changes, daily report submission, day re-opening, gate override, vendor enlistment.
- Shift close and day submission for CCR; SRIN issue against approved requisitions; sales plan input; machine edit and OEE auto-fill.
- Redesigned interface: icon navigation, breadcrumbs, notification centre, consistent cards, tables, forms and modals.

Stack: React 18 + Vite + TypeScript, React Router, Recharts. No backend: every rule runs in the browser (`src/data/calc.ts`, `src/data/derive.ts`).
