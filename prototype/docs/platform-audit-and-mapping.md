# Factory Automation Platform — Audit, Gap Analysis and Functional Mapping

Review of prototype v0.1 (19 Dec 2026) against the Factory Automation Platform BRD. Each gap is listed with the fix implemented in v0.2.

## 1. Gaps found

### Cross-platform

| # | Gap in v0.1 | Fix in v0.2 |
|---|---|---|
| X-1 | No master-data screens: items, vehicles, parties, Sales Orders, Ghats, recipes and specifications existed only as seed data. Outputs (stock, DN, QC checks) depended on inputs nobody could enter. | New **Master Data** module with role-specific edit rights per tab. |
| X-2 | No live production status view. Status was spread over separate pages. | New **Production Status** page for both companies (timelines, pipeline, progress vs plan, silo levels, heat tracker). |
| X-3 | Approvals existed only for QC deviation, weight variance and quality certificates. | Approval chains added for requisitions, stock adjustments, recipe changes, specification changes, daily report submission, day re-opening, gate override and vendor enlistment. |
| X-4 | No notification centre; pending approvals were only visible on the Approvals page. | Header notification bell with role-filtered approvals and QC alerts. |
| X-5 | Inconsistent page structure: no breadcrumbs or icons; table text wrapped unevenly; modal action rows not aligned. | Redesigned shell (icons, breadcrumbs, consistent page header, sticky table headers, modal footers, spacing scale). |

### Logistics

| # | Gap | Fix |
|---|---|---|
| L-1 | **No empty-scale input.** Empty weight could only be captured by the Security Operator through a card button. The entry form had no weight field, and there was no weighbridge screen. | New **Weighbridge** tab: select the vehicle inside the plant, choose *Empty scale* or *Loaded scale* (auto-suggested from the trip), enter the weight, a ticket number and the entry mode. The entry form also accepts the **empty weight at entry**. A weighbridge ticket register keeps every weighment. |
| L-2 | Inbound vehicles (raw material, spares) had no flow: first weighment, unloading, second weighment, receipt link. | Inbound trips run Gross → Unloading → Empty → Net. The net weight can be applied to an LC delivery's weight verification. |
| L-3 | Gate-out without a DN (vehicle returned empty, cancelled trip) was impossible, and there was no controlled exception. | **Gate override** request (Security) → Plant Head approval → gate-out allowed and logged. |
| L-4 | Logistics enlisted vendors themselves, with no approval. | Vendor enlistment → Plant Head approval. |
| L-5 | Sales Orders could not be added or imported. | Sales Order entry and import screen in Master Data, read by Loading Slip. |

### Store & Inventory

| # | Gap | Fix |
|---|---|---|
| S-1 | The platform raised its own requisitions, indents and SCM approvals, although indents are raised and approved in AGI Online Approval. | **v0.3:** requisition / indent / SCM approval screens removed and replaced by the **Indent Tracker**. It tracks AGI indents through Raised → Approved → RFQ → CS → PO/WO → Received (GRN) → Issued → Closed, with age, a stopped-mill link, cancellation and a stage history (manual or automatic). |
| S-2 | Stock Out (SRIN) was not linked to the procurement trail. | SRIN can be issued **against an AGI indent** at Received (GRN), which moves the indent to Issued. A GRN whose quality certificate is approved moves its indent to Received (GRN). |
| S-5 | No view of raw-material yard stock, and LC receipts entered stock wet before any QC result. | **Raw Material Yard** tab: opening (00:00), received dry, used by mills/furnaces, other, book stock, safety level and **on hold (QC)**. LC receipts can be held; the Lab & QC Manager releases them at dry weight (wet × (1 − moisture %)). Out-of-spec material needs Plant Head deviation approval. |
| S-3 | No physical count or stock adjustment, so book stock could never be corrected. | **Physical count** tab: counted qty → variance → reason code → Plant Head approval → adjustment movement. |
| S-4 | Items could not be created and UOMs could not be maintained. | Item master in Master Data (code, name, UOM, category, safety level, Non-Ferrous class for AIL). |

### Production & Plan, CCR (ACL)

| # | Gap | Fix |
|---|---|---|
| P-1 | No shift close; the day close bypassed the CCR Operator. | **Shift close** (CCR) → **submit day for approval** → Plant Head approval locks the day. |
| P-2 | No day re-opening. | Re-open request with reason → Plant Head approval → day unlocked and revision counted. |
| P-3 | Demand lines and plan lines could not be edited or removed. | Edit and delete for demand; delete for plan lines (open days only). |
| P-4 | Sales plan (dashboard input) existed only as seed data. | **Sales plan** input (month, quantity and unit value per product type) on the Production Dashboard. |
| P-5 | Recipes could not be proposed or approved, though runs required "lab-approved recipes". | Recipe proposal (Lab, Σ = 100%) → Plant Head approval → new version active, previous retired. |
| P-6 | Cement specification limits could not be changed. | Spec change request (Lab) → Plant Head approval. |

### Machinery & OEE

| # | Gap | Fix |
|---|---|---|
| M-1 | Machine details could not be edited after registration. | Edit machine (all register fields). |
| M-2 | OEE inputs were typed even when production records existed. | **Auto-fill from production records**: CCR runs and downtime for mills; heats for furnaces. |

## 2. Functional mapping (inputs → processing → outputs → approvals)

| Function | Inputs (who) | Processing / rules | Outputs | Approval |
|---|---|---|---|---|
| Login & company | Landing page, user ID, password | Company mapping check, role per company | Company environment, role home | — |
| SKU demand | Period, SKU, pack, bag, qty (PH) | Bags ÷ 20 = MT; merge same SKU | Demand line | — |
| Plan line | Mill, product, hours (PH) | Hours × std rate; ≤ 24 h/mill/day | Planned MT (DAP) | — |
| Sales plan | Month, qty, unit value per product type (PH) | Amount = qty × value | Dashboard plan series | — |
| Product run | Mill, product, silo (CCR) | One open run per mill; no run on a stopped mill; approved recipe only | Run record | — |
| Feeder readings | Closing totalisers, run hours (CCR) | Σ feeder deltas; mix vs recipe ±1.5 pp; ≤ 8 h | Measured MT, silo receipt, RM consumption | — |
| Downtime | Mill, equipment, category, reason, from, to (CCR) | To > From; detail required for Other; one open stoppage per mill | Downtime log, OEE input | — |
| Shift close | Shift (CCR) | No open run started in the shift | Shift summary | — |
| Daily report | Auto from runs, stock, trips, downtime | Locked after approval | Report, print | Submit (CCR) → Plant Head; re-open → Plant Head |
| Production status | Auto | Timelines, progress vs plan, WIP | Status board | — |
| Heat | Furnace, grade, charge, melter, shift I/C (PH) | Free furnace; charge ≤ capacity +5% | Heat, cycle 1 | — |
| Heat samples & alloys | 50% / 100% / correction samples; Mn, SiMn (PH) | Alloys issued from stock | Cycle lines | — |
| Heat chemistry | C…Sn, Sb, Pb (Lab) | Grade limits, CE, Cu index, tramp → Approved / Correction / HOLD | Test report, heat status | Deviation: Lab → Plant Head |
| Stages | Received qty, outputs, losses (PH / supervisors) | Received ≤ released; balance; yield; billet weight ±5% | Stage records, FG lots | — |
| Mill / packing tests, chemistry | Test values (Lab) | Spec check; shift / 24 h averages; alerts | Reports, SQC charts | Spec change: Lab → PH |
| Recipe | Mix %, product, mills (Lab) | Σ = 100% | Active recipe version | Lab → PH |
| Indent tracking | AGI indent no., raised date, dept, item (optional store item), qty, unit, needed-for breakdown / purpose (Store) | Unique AGI no.; stage dates in order; manual stages marked | Tracker, age, stopped-mill alerts, history | Raised and approved in AGI Online Approval |
| Work order | At the PO/WO stage: WO no., supplier, ordered qty, store item (Store) | Qty ≤ indent qty | WO (enables GRN) | — |
| Raw material yard | Auto from movements; QC release: moisture %, result (Lab) | Dry = wet × (1 − m); spec max moisture | Yard book stock, on-hold list | Out of spec: Plant Head deviation |
| GRN | Challan, received qty (Store) | Over-receipt ≤ 5% | GRN + quality certificate | Lab → Plant Head → Stock In |
| LC shipment | Pre-arrival, deliveries, received qty, weight (Store) | Differences; tolerance 0.5%; weighbridge ticket link | Stock In at verified weight | — |
| Stock Out (SRIN) | AGI indent (optional), items, qty, receiver (Store) | Issued ≤ required ≤ stock | SRIN print, stock reduced, indent → Issued | — |
| Physical count | Item, counted qty, reason (Store) | Variance = count − book | Adjustment | Plant Head |
| Safety stock | Level per item (Store) | Normal / Reached / Below | Status, alerts | — |
| Gate entry | Vehicle, driver, mobile, party, purpose, class, delivery, empty weight (optional) (Security) | Vehicle not already inside | Entry token | — |
| Weighbridge | Trip, scale type, weight, ticket, mode (Security) | Empty before loaded (outbound); gross before empty (inbound); net | Scaling copy, ticket register | — |
| Loading slip | SO, qty, Ghat, vendor (Logistics) | SO valid and balance; enlisted vendor | Loading slip | — |
| DN / documents | — (Logistics) | Weight variance tolerance | DN, VAT Copy, MTC | Variance → Plant Head |
| Gate-out | — (Security) | DN issued, or approved override | Trip closed | Override → Plant Head |
| Vendor | Enlistment fields (Logistics) | — | Vendor profile | Plant Head |
| Machinery & OEE | Register fields; planned, idle, downtime, actual, good (PH, CCR) | A × P × Q; auto-fill from production | OEE, register efficiency | — |
