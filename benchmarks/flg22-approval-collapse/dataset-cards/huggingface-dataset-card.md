---
license: apache-2.0
language:
  - en
task_categories:
  - tabular-regression
  - other
tags:
  - approval-queue-collapse
  - manager-span-of-control
  - hotl-green-lane
  - exception-only-hitl
  - rubber-stamping-fatigue
  - copilot-coordination-paradox
  - ai-native-organizational-os
  - discrete-event-simulation
  - sqlite-lineage
  - synthetic-benchmark
  - nexusclaw
size_categories:
  - 1K<n<10K
pretty_name: FLG-22 Multi-Tier Approval Queue Collapse & Manager Span-of-Control Benchmark (6,000 Approval Workflows)
---

# FLG-22: Multi-Tier Approval Queue Collapse & Manager Span-of-Control Benchmark (`6,000` Enterprise Approval Workflows)

FLG-22 provides `6,000` deterministic synthetic enterprise approval workflows (`5` tracks x `1,200`, `1 / 2 / 3 / 5`-tier approval chains, `seed = 2026123022`) and a zero-dependency Node.js 24 (`node:sqlite`) discrete-event queueing simulator quantifying multi-tier approval collapse, Copilot draft-surge congestion, rubber-stamping fatigue, and **NexusClaw's HOTL Green-Lane + Exception-Only HITL** organizational operating model.

> **Applicability Boundary**: Designed for **mid-to-large multi-tier enterprises** bottlenecked by `2-5` level OA approvals, manager meeting/PTO calendars, and inbox rubber-stamping fatigue. Small teams (`<25` staff), `1-2` week POCs, or single-team prototypes are better served by lightweight workflow builders such as **Dify, Coze, or n8n**.

> **Synthetic Corpus Transparency**: 100% synthetic, reproducible discrete-event queueing corpus (`seed = 2026123022`, corpus SHA-256 `9a51aca32e6ee4acac8dd7b2beb11c36cf5afbea12f1f02a5527bd55636c2273`) grounded in desensitized enterprise topologies (including a Leading Custom Home Furnishing Enterprise and a Leading Medical Device Enterprise). Zero real customer PII or confidential operational telemetry.

## Dataset Composition (`5` Balanced Tracks x `1,200` = `6,000` Requests)

| Track ID | Requests | Tier Depths | Desensitized Enterprise Topology & Approval Bottleneck |
|---|---:|---:|---|
| `A1_CUSTOM_HOME_DISCOUNT_CHANGE` | `1,200` | `1, 2, 3, 5` | Leading Custom Home Furnishing Enterprise: non-standard showroom discounts, VR/BOM change orders, rush factory overrides (`84.67%` green-lane, `14.17%` irreducible judgment) |
| `A2_MEDICAL_REGIONAL_PROMO_QUOTA` | `1,200` | `1, 2, 3, 5` | Leading Medical Device Enterprise: regional distributor promo quotas, hospital clinical demo loans, tender rebate alignment (`85.42%` green-lane, `13.42%` irreducible judgment) |
| `A3_MFG_ECN_URGENT_PROCUREMENT` | `1,200` | `1, 2, 3, 5` | Multi-plant discrete manufacturing: engineering change notices (ECN), alternate BOM spot buys, urgent expedite POs (`86.75%` green-lane, `12.75%` irreducible judgment) |
| `A4_B2B_Q2C_DEAL_DESK` | `1,200` | `1, 2, 3, 5` | Enterprise B2B Quote-to-Cash deal desk: multi-year MSA discount tiers, Net-90 terms, custom SLA liability redlines (`84.33%` green-lane, `14.17%` irreducible judgment) |
| `A5_CROSSBORDER_OPS_BUDGET` | `1,200` | `1, 2, 3, 5` | Cross-border commerce & retail ops: overseas warehouse reallocations, peak ad-spend shifts, FX hedging top-ups (`86.83%` green-lane, `11.92%` irreducible judgment) |

## Benchmark Headline Results (`18,000` Canonical Runs Across `3` Operating Models)

All `18` human manager pools operate in strictly stable steady-state regimes (`max rho = 0.5210` Serial OA, `0.8402` IM+Copilot Surge, `0.4576` NexusClaw).

| Operating Model | Median Lead | Mean Lead | P95 Lead | Rubber-Stamp Error | Manager Approvals / 1k | Manager Hours Saved | Span Multiplier *(20% floor)* |
|---|---:|---:|---:|---:|---:|---:|---:|
| `traditional_serial_oa` | `84.18 h` | `94.59 h` | `213.17 h` | `10.72%` (`643`) | `2,671.50` | `0.00%` | `1.00x` |
| `im_chat_copilot_surge` (`1.35x`) | `142.83 h` | `155.84 h` | `335.77 h` | `17.42%` (`1,045`) | `3,606.53` | `-58.88%` | `0.68x` |
| `nexusclaw_hotl_exception_os` | **`0.16 h`** | **`3.25 h`** | **`21.83 h`** | **`0.42%`** (`25`) | **`146.83`** (`-94.50%`) | **`92.11%`** | **`3.80x`** *(raw `12.68x`)* |

- **Tier-Depth Collapse (`1 / 2 / 3 / 5` Tiers)**: Serial OA median expands `7.52x` (`25.18h -> 68.32h -> 117.02h -> 189.44h`); IM+Copilot Surge degrades every tier (`48.35h -> 124.61h -> 175.51h -> 315.49h`, Tier-5 rubber-stamping error `27.27%`); NexusClaw keeps median at `0.16h–0.17h` (`-95.83%` to `-97.20%` mean compression vs OA across all 4 depths).
- **HOTL Green-Lane & Irreducible Human-Judgment Audit**: `5,136` requests (`85.60%`) clear via HOTL Green-Lane (`9.34 min` median) with `5,136` pre-write rollback snapshots and `12,017` verified SHA-256 `node:sqlite` lineage entries (`chainVerified: true`, root `21b712f24e44104e2c6d9c9158cd854523af42697b37f1f11b6576d563ce95bf`). All `797` irreducible human-judgment requests (`13.28%` across `5` classes) plus `67` dual-control risk exceptions (`1.12%`) route to Exception-Only HITL with `100.00%` escalation compliance (`0` unauthorized auto-closures; `20.31 h` HITL median vs `102.12 h` Serial OA / `165.80 h` Surge).

## Files Included

- `corpus/approval-requests-6000.jsonl` — Full `6,000`-request corpus
- `corpus/corpus-manifest.json` — Seed, tier/track stratification, SHA-256 digest
- `results/flg22-approval-benchmark-results.json` — Full metrics, diagnostics, and disk-verified `node:sqlite` audit
- `results/track-metrics.csv` — Flat tabular benchmark summary (`31` lines covering overall, tracks, and tier depths)
- `results/exception-governance-audit.json` — Detailed HOTL green-lane & irreducible human-judgment boundary audit
