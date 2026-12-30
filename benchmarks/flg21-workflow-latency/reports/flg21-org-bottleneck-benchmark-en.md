# FLG-21 Technical Report: Organizational Workflow Latency & Human-Bottleneck Compression Benchmark

**Benchmark ID**: `FLG-21` | **Corpus Size**: `5,000` Multi-Department Workflows (`5 x 1,000`) | **Total Simulations**: `15,000` (`3` Operating Models) | **Deterministic Seed**: `2026122911` | **Corpus SHA-256**: `34303488f6001c61eb1332066ee5abdfd1c9d98c9871e15367101eef9857d08b`

---

## 1. Executive Summary & Objective Applicability Boundary

### Applicability Boundary (When NOT to Use NexusClaw)
Before evaluating organizational benchmarks, engineering and executive leaders should establish tool fit objectively:
- **1-2 week POCs, personal productivity scripts, or single-team workflow prototypes**: Lightweight workflow builders and standalone assistants (**Dify, Coze, n8n**, or single-user chat copilots) have dramatically lower onboarding friction and are the right engineering choice.
- **Multi-department production organizations**: Once a business workflow spans 3-7 distinct roles across retail/sales, design/engineering, finance/legal, analytics, and after-sales service — where state drops between IM chats, approvals bottleneck in shared manager OA queues, regional data boundaries must be enforced, and staff turnover erases tribal context — individual AI tools cease to move end-to-end organizational cycle time.

### Transparent Synthetic Methodology
FLG-21 is a **100% synthetic, deterministic discrete-event multi-server queueing benchmark** grounded in desensitized enterprise workflow topologies (a leading custom-furniture enterprise, a medical-device enterprise, and universal multi-department commercial approval, RFP, and handover flows). It contains zero real customer PII and zero confidential production telemetry. End-to-end cycle hours measure cross-department information coordination, verification, approval, and triage latency (excluding physical factory curing or freight transit).

### Core Empirical Findings
1. **Human Wait Dominates Organizational Latency (`95.25%`)**: Under Traditional Human Relay (`OA + IM Chat`), mean active+rework work across 5,000 workflows is only `6.69 h` (`5.81 h` active + `0.88 h` rework), while **`134.11 h` (`95.25%`)** is spent waiting in human inbox queues (`19.91 h`), off-hours business-shift gaps (`88.46 h`), and weekly/dispatch/ramp batch lags (`25.74 h`).
2. **Standalone Copilots Trigger the "Copilot Paradox"**: Deploying `individual_copilot_silo` trims mean active work by `27.2%` (`5.81 h -> 4.23 h`), yet overall median cycle time improves by only **`1.06x`** (`142.20 h -> 134.78 h`), human wait share actually **rises to `95.80%`**, handoff context loss worsens (`56.24% -> 58.84%`), and manager approvals per 1,000 workflows remain completely unchanged (`1,372.20`). On **`O4_PERSONAL_COPILOT_FRAGMENTATION`** (multi-role RFP/campaign handoffs), faster local drafting (`8.44 h -> 5.74 h`, `-31.99%`) generates verbose, unarchived drafts that spike downstream `legal_reviewer` utilization to `rho = 0.9168`, pushing human queue contention up **`+41.34%`** (`12.41 h -> 17.54 h`), raising context/drift loss from `63.60%` to `87.30%`, and making end-to-end median cycle time **`+22.5%` slower** (`95.07 h -> 116.47 h`, P95 `141.24 h -> 163.26 h`).
3. **AI-Native Organizational OS Compresses the Human Bottleneck**: Replacing chat-box relays with NexusClaw's shared versioned SQLite business-object spine, 24x7 event-driven digital workers, and exception-only human governance compresses overall median cycle time from `142.20 h` (`134.78 h` Copilot) to **`1.46 h`** (**`97.41x`** vs Human Relay, **`92.32x`** vs Copilot; mean **`5.08 h`**, **`27.74x`** vs Human / **`24.69x`** vs Copilot), cuts absolute mean human wait by **`97.28%`** (`134.11 h -> 3.65 h`), lowers cross-role context loss to **`0.26%`** (`0.00%` internal chat-box loss; `13` external off-channel ambiguity edge cases), and reduces manager approvals per 1,000 workflows by **`88.09%`** (`1,372.20 -> 163.40`, raising conservative effective manager span-of-control to **`4.00x`** with a 15% non-automatable leadership floor).
4. **Honest Irreducible Human-Judgment Boundaries (`12.98%`)**: Across all 5,000 workflows, **`649` workflows (`12.98%`)** span 5 irreducible human-judgment classes (plus `47` O3 dual-control risk controls = `696` total human escalations, `13.92%`). NexusClaw enforces **`100.00%` escalation compliance (`0` unauthorized AI auto-closures)**, honestly retaining **`19.78 h` median (`68.88 h` P95)** business-hours executive decision latency on those cases compared to `1.32 h` median on routine policy-automated workflows.

---

## 2. Queueing Architecture & Strict Stability Verification

Every simulation runs through a zero-dependency Node.js v24 binary min-heap discrete-event scheduler across a 20-business-day (`672` calendar hours, `160` business hours per worker) enterprise horizon with Mon-Fri `09:00-17:00` human shifts versus `24x7` event-driven digital workers.

To eliminate any possibility of baseline inflation via unstable queues (`rho >= 1`), all `28` human role pools are explicitly sized for strictly stable steady-state operation:

| Operating Model | Highest-Utilization Role Pool | Measured Max Utilization (`rho`) | Queue Stability (`rho < 0.95`) |
|---|---|---:|---|
| `human_relay_oa_chat` | `delivery_coordinator` | `0.8622` | **Strictly Stable (`true`)** |
| `individual_copilot_silo` | `legal_reviewer` *(shifted bottleneck on O4)* | `0.9168` | **Strictly Stable (`true`)** |
| `nexusclaw_ai_native_org_os` | `vp_commercial` *(exception-only escalations)* | `0.4389` | **Strictly Stable (`true`)** |

Exact additive cycle-time conservation holds on every single workflow execution:
`totalCycleHours = activeWorkHours + reworkActiveHours + humanQueueContentionHours + offHoursWaitHours + batchLagWaitHours`.

---

## 3. End-to-End Cycle Time Compression Across Tracks O1-O5

![FLG-21 Cycle Time Compression](../charts/flg21-cycle-time-compression.svg)

| Track / Scope (`n`) | Human Relay Med / P95 / Mean | Copilot Silo Med / P95 / Mean | NexusClaw Med / P95 / Mean | Compression vs Human (Med / Mean) | Compression vs Copilot (Med / Mean) |
|---|---:|---:|---:|---:|---:|
| **O1: Cross-Role Order-to-After-Sales** (`1,000`) | `190.25h` / `269.90h` / `180.37h` | `168.14h` / `247.20h` / `158.81h` | **`2.61h` / `66.07h` / `10.94h`** | `72.93x` / `16.48x` | `64.46x` / `14.51x` |
| **O2: Commercial Data-to-Action** (`1,000`) | `166.52h` / `286.08h` / `172.78h` | `145.07h` / `240.01h` / `150.73h` | **`0.73h` / `19.08h` / `2.51h`** | `227.50x` / `68.85x` | `198.20x` / `60.06x` |
| **O3: Approval Queue & Exception Triage** (`1,000`) | `46.84h` / `112.68h` / `55.73h` | `45.56h` / `97.42h` / `52.43h` | **`0.32h` / `21.60h` / `3.85h`** | `145.35x` / `14.49x` | `141.38x` / `13.63x` |
| **O4: Personal Copilot Fragmentation** (`1,000`) | `95.07h` / `141.24h` / `91.63h` | **`116.47h` / `163.26h` / `106.75h`** | **`1.72h` / `20.80h` / `4.00h`** | `55.38x` / `22.91x` | `67.85x` / `26.69x` |
| **O5: Expert Handoff & Staff Turnover** (`1,000`) | `194.54h` / `310.61h` / `203.52h` | `164.52h` / `244.47h` / `158.10h` | **`1.39h` / `20.44h` / `4.08h`** | `139.54x` / `49.83x` | `118.01x` / `38.71x` |
| **OVERALL (`5,000` Workflows)** | **`142.20h` / `283.11h` / `140.81h`** | **`134.78h` / `237.69h` / `125.36h`** | **`1.46h` / `22.66h` / `5.08h`** | **`97.41x` / `27.74x`** | **`92.32x` / `24.69x`** |

### Why NexusClaw P95 Remains Multi-Hour (`22.66 h` Overall; `66.07 h` on O1)
Notice that NexusClaw's P95 is deliberately **not** sub-minute:
- On **`O1`**, `27.60%` of after-sales tickets (`202` of `732`) require physical hardware or panel replacement that remote video triage cannot resolve; pre-loaded BOM objects compress scheduling coordination, yet physical field visits still add real dispatch lead time (driving `O1` P95 to `66.07 h`).
- Across **`O1`-`O5`**, `696` workflows (`13.92%`) escalate to human directors, legal counsel, finance controllers, or executives during Mon-Fri business hours, naturally incurring overnight and weekend calendar wait (`19.08 h`–`21.60 h` P95 on `O2`-`O5`).

---

## 4. Active Work vs. Human Queue Wait & Empirical Proof of the Copilot Paradox

![FLG-21 Copilot Paradox and Queue Breakdown](../charts/flg21-copilot-paradox-queue.svg)

### Why Personal AI Tools Fail to Compress Organizational Latency
Queueing physics (Amdahl's Law combined with Kingman's Law, where queue wait scales with $\rho / (1 - \rho)$) explains why individual AI adoption often yields single-digit enterprise throughput gains — or net regressions:

1. **Overall 5,000-Workflow Wait Decomposition**:
   - **Human Relay OA + Chat (`140.81 h` mean)**: `5.81 h` active + `0.88 h` rework (`4.75%`) vs `134.11 h` wait (`95.25%`: `19.91 h` queue contention, `88.46 h` off-hours calendar wait, `25.74 h` batch/ramp/dispatch lag).
   - **Individual Copilot Silo (`125.36 h` mean)**: `4.23 h` active + `1.03 h` rework (`4.20%`) vs `120.10 h` wait (**`95.80%`**). Even though individual active work falls `27.2%`, **rework active time increases** (`0.88 h -> 1.03 h`) and **>95% of cycle time remains trapped in human wait queues**.
   - **NexusClaw AI-Native Org OS (`5.08 h` mean)**: `1.42 h` automated+human active (`28.02%`) vs `3.65 h` residual wait (`71.98%` share of a `27.74x` smaller total — an absolute human wait reduction of **`-97.28%`** from `134.11 h` down to `3.65 h`).

2. **Track O4 Empirical Copilot Paradox (`1,000` Multi-Role RFP/Campaign Workflows)**:
   - Local active work drops **`-31.99%`** (`8.44 h -> 5.74 h`; `47%–55%` reduction on drafting roles).
   - Because each role writes verbose, schema-inconsistent text (`1.75x–2.45x` expansion factor) inside isolated personal chats, downstream `legal_reviewer` utilization climbs from `rho = 0.70` to **`rho = 0.9168`** and `deal_desk_manager` climbs from `rho = 0.66` to `0.83`.
   - Rework active hours jump **`+85.0%`** (`1.20 h -> 2.22 h`), human queue contention jumps **`+41.34%`** (`12.41 h -> 17.54 h`), handoff context/drift loss rises from **`63.60%` to `87.30%`**, and end-to-end median cycle time degrades **`+22.5%`** (`95.07 h -> 116.47 h`, P95 `141.24 h -> 163.26 h`).
   - NexusClaw eliminates cross-silo drift by anchoring all 4-6 departments on a single versioned business object (`OBJ-O4-*`), cutting O4 median cycle time to **`1.72 h`** (`0.27 h` queue contention, `0.30%` loss).

---

## 5. Production-Grounded Track Deep Dives & Governance Telemetry

![FLG-21 Context Loss, Manager Span, and Human-Judgment Boundary](../charts/flg21-handoff-loss-and-span.svg)

### Track O1 (`a leading custom-furniture enterprise`): Guide -> VR/Design -> Object Archive -> Remote Video After-Sales
- **Bottleneck Solved**: In traditional showroom-to-factory relays, floorplan revisions and VR annotations get buried in IM chats (`65.40%` context loss in Human Relay; `61.90%` in Copilot), forcing on-site technician visits for routine hinge/clearance/finish adjustments (`9.56%` Human / `13.93%` Copilot dispatch avoidance).
- **NexusClaw Outcome**: Persisting floorplan, VR revision, and hardware BOM inside `OBJ-O1-*` drops context loss to **`0.70%`** (7 external handwritten/verbal site changes) and allows AI remote video triage to resolve **`72.40%`** of after-sales tickets (`530` of `732`) without rolling a truck, while honestly dispatching technicians for the remaining `27.60%` physical hardware replacements.

### Track O2 (`a medical-device enterprise`): Multi-Region DW/ERP -> Role-Scoped Commercial Diagnosis
- **Bottleneck Solved**: Sales reps wait `144.70 h` median (`126.22 h` with Copilot) for weekly analyst Excel extractions because standalone Copilots cannot directly query role-scoped Alibaba Cloud DW marts.
- **NexusClaw Outcome**: Event-driven role-scoped digital analysts reduce median BI time-to-insight to **`0.62 h`** (`37` minutes, P95 `0.78 h`). Across `1,175` SQLite-audited regional DW access evaluations, all **`175` simulated cross-region probes** (attempting peer-region distributor rebates or adjacent-province pipeline lookups) were deterministically denied (`DENY_CROSS_REGION`) with **`0` cross-region leakages**.

### Track O3 (Universal Commercial Approval Queue): L1/L2 Policy Automation vs. L3/L4 Exception Escalation
- **Bottleneck Solved**: `807` routine L1/L2 requests (`80.7%`) sit behind the same `2`–`5` manager OA layers as `193` high-risk L3/L4 exceptions (`19.3%`), generating **`3,188` manager approvals per 1,000 workflows** in both Human Relay and Individual Copilot modes (`0.00%` manager relief).
- **NexusClaw Outcome**: Deterministic object-policy verification auto-completes all `807` routine L1/L2 requests (`0.32 h` track median) and escalates only the `193` L3/L4 exceptions to senior controllers/legal/VP with pre-verified dossiers, slashing manager approvals per 1,000 workflows to **`314`** (**`-90.15%`**).

### Track O5 (Expert Handoff & Staff Turnover): Eliminating Tribal Context Erasure
- **Bottleneck Solved**: Staff turnover, leave, or territory rotation traps `6`–`32` undocumented IM threads and `2`–`9` prior commitments inside personal accounts (`73.00%` Human / `68.50%` Copilot context loss; `194.54 h` / `164.52 h` median cycle).
- **NexusClaw Outcome**: Storing every quote revision, commitment, and open ticket in `OBJ-O5-*` cuts context loss to **`0.20%`** and median handover cycle to **`1.39 h`** (`139.54x` vs Human), while escalating `137` executive-relationship and customer-deescalation cases to human owners (`20.44 h` P95).

### Manager Governance Load & Conservative Span-of-Control Multiplier
Across all 5,000 workflows, manager approvals per 1,000 workflows drop from `1,372.20` (Human Relay & Copilot) to **`163.40`** (**`-88.09%`**), and manager active review hours per 1,000 workflows drop from `997.93 h` (`1,104.19 h` under Copilot verbose drag!) to **`117.24 h`** (**`-88.25%`**). Reserving a conservative **`15%` irreducible non-automatable floor** for human coaching, 1-on-1 leadership, and strategy yields an **`effectiveSpanMultiplier = 4.00x`** (vs `8.51x` raw approval-capacity ratio).

---

## 6. Live `node:sqlite` Cryptographic & Relational Integrity Audit

Every execution writes directly into a live zero-dependency `node:sqlite` (`DatabaseSync`) archive and re-verifies every row post-commit:
- **Tables**: `business_objects` (`5,000` rows), `workflow_executions` (`15,000` rows: `5,000` per model), `object_lineage_chain` (`23,752` rows), `regional_access_audit` (`1,175` rows).
- **Tamper-Evident SHA-256 Chain**: Verified end-to-end from genesis `0000...0000` to final root digest `be1db26dd1e5f9d7c48ce22d793b6ec9b62bdf0bcb95fe3bfb2c594d6c8a1b77` with **`0` broken links (`verified = true`)**.
- **O2 Regional Isolation SQL Audit**: `1,000` `ALLOW_SCOPED`, `175` `DENY_CROSS_REGION`, **`0` cross-region leakages**.
- **SQL Human-Judgment Escalation Join**: `649 / 649` objects with `human_judgment_required = 1` joined against `workflow_executions` confirm `escalated_to_human = 1 AND auto_resolved_by_ai = 0` (`0` unauthorized auto-closures).

---

## 7. Honest Audit of Irreducible Human-Judgment Boundaries (`649` / `5,000` = `12.98%`)

Enterprise AI governance fails when vendors imply that every organizational boundary can be automated away. FLG-21 explicitly audits all `649` workflows (`12.98%`) where NexusClaw **must** yield final authority to a named human role (plus `47` O3 dual-control policy escalations = `696` total human escalations, `13.92%`):

| Boundary Class | Authority Role | Cases (`%`) | Compliance | Human Relay Med | NexusClaw Med / P95 | Mean Residual Human Wait |
|---|---|---:|---:|---:|---:|---:|
| `strategic_pricing_exception` | `vp_commercial` | `151` (`3.02%`) | `100%` (`0` auto) | `98.04 h` | `18.74 h` / `68.11 h` | `14.74 h` |
| `ambiguous_cross_bu_resource_tradeoff` | `bu_general_manager` | `143` (`2.86%`) | `100%` (`0` auto) | `147.26 h` | `20.22 h` / `69.26 h` | `18.43 h` |
| `high_emotion_customer_deescalation` | `customer_director` | `136` (`2.72%`) | `100%` (`0` auto) | `193.01 h` | `20.75 h` / `69.61 h` | `22.35 h` |
| `net_new_executive_relationship` | `executive_sponsor` | `113` (`2.26%`) | `100%` (`0` auto) | `167.72 h` | `18.72 h` / `68.11 h` | `17.98 h` |
| `novel_legal_clause_negotiation` | `legal_counsel` | `106` (`2.12%`) | `100%` (`0` auto) | `71.56 h` | `20.89 h` / `69.62 h` | `21.67 h` |
| **All Irreducible Human-Judgment Cases** | *5 Executive/Specialist Roles* | **`649` (`12.98%`)** | **`100%` (`0` auto)** | **`141.11 h`** | **`19.78 h` / `68.88 h`** | *Business-hours human review* |

---

## 8. Reproducibility & Verification

All metrics, CSV tables, SQLite cryptographic hashes, and SVG figures are 100% deterministically reproducible from `seed = 2026122911` using Node.js 22+ with zero external npm dependencies:

```bash
npm run all
```
