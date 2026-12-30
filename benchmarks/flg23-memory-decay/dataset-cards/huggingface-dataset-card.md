---
license: apache-2.0
language:
  - en
task_categories:
  - tabular-regression
  - other
tags:
  - organizational-memory-decay
  - employee-turnover-continuity
  - ai-native-organizational-os
  - system-of-action
  - 72-object-living-spine
  - longitudinal-simulation
  - sqlite-lineage
  - synthetic-benchmark
  - nexusclaw
size_categories:
  - 1K<n<10K
pretty_name: FLG-23 Organizational Memory Decay & Employee Turnover Knowledge Continuity Benchmark (4,800 Lifecycles)
---

# FLG-23: Organizational Memory Decay & Employee Turnover Knowledge Continuity Benchmark (`4,800` 36-Month Lifecycles)

> **Applicability Boundary**: Designed for **multi-department enterprises (`>25` staff)** operating multi-year customer and asset lifecycles where employee turnover, IM chat context evaporation, and manual CRM form taxes stall continuity. For **small teams (`<25` staff), 1-2 week POCs, or lightweight single-team prototypes**, tools such as **Dify, Coze, or n8n** are simpler and faster to adopt.

> **Synthetic Corpus Transparency**: 100% synthetic, deterministic 36-month longitudinal simulation corpus (`seed = 2026123023`, SHA-256 `f005deedcc16650ea21e36d5b21e1e4d77ad6913012279417b472e4813207dd9`) grounded in desensitized enterprise topologies (a Leading Custom Home Furnishing Enterprise, a Leading Medical Device Enterprise, industrial equipment field service, and B2B enterprise renewal). Contains zero real customer PII and zero unverified confidential client ROI claims.

## Dataset Composition (`4` Balanced Tracks x `1,200` = `4,800` Lifecycles)

Every track is evenly stratified across three annual employee turnover cohorts (`15%`, `25%`, and `35%` -> `400` lifecycles per track-cohort cell, `1,600` per cohort overall), generating `9,589` simulated turnover events over `36` months and tagging `499` (`10.40%`) irreducible tacit human-relationship boundary accounts across five named classes.

| Track ID | Lifecycles | Turnover Cohorts | Grounded Topology & Continuity Challenge |
|---|---:|---:|---|
| `M1_CUSTOM_HOME_LIFECYCLE` | `1,200` | `15% / 25% / 35%` | Leading Custom Home Furnishing Enterprise: Store Guide -> Measure -> VR Design -> Production -> Install -> 36m Remote Video After-Sales |
| `M2_MEDICAL_REGIONAL_ACCOUNT` | `1,200` | `15% / 25% / 35%` | Leading Medical Device Enterprise: Regional Hospital/Distributor Tender, Quota, Compliance Docs & Commercial Diagnosis |
| `M3_INDUSTRIAL_EQUIPMENT_SERVICE` | `1,200` | `15% / 25% / 35%` | Industrial Equipment: 36-Month BOM Revisions, Calibration Certs, Failure-Mode History & Field-Service SLA |
| `M4_B2B_ENTERPRISE_RENEWAL` | `1,200` | `15% / 25% / 35%` | B2B Enterprise: Sales Discovery -> Solutions Architecture -> Implementation -> QBR -> CS Renewal & Expansion |

## Headline Longitudinal Benchmark Results (`14,400` Simulations Across `3` Architectures)

Strict monotonic stress degradation (`15% -> 25% -> 35%` turnover) is verified across all six primary operational metrics in every architecture.

| Memory Architecture | 36m Retained Fidelity (Total / Struct) | Per-Exit Evap. | Stall / Turnover | New-Hire Ramp | Repeat Re-Explain | Est. Op. Leakage | Manual Logging / Rep / Yr |
|---|---:|---:|---:|---:|---:|---:|---:|
| `im_chat_personal_silos` | `21.69%` / `21.80%` | `47.70%` | `46.11 h` | `61.70 d` | `73.44%` | `14.82%` | `144.06 h/yr` |
| `legacy_crm_manual_forms` | `46.61%` / `47.00%` | `37.07%` | `28.78 h` | `42.46 d` | `47.77%` | `9.52%` | `240.95 h/yr` |
| `nexusclaw_72_object_spine` | **`95.17%`** / **`96.02%`** | **`1.45%`** | **`3.18 h`** | **`7.89 d`** | **`4.88%`** | **`1.73%`** (`-88.31%` vs IM / `-81.80%` vs CRM) | **`23.47 h/yr`** (`217.48 h` saved vs CRM) |

- **Turnover Stress Resilience (`15% -> 25% -> 35%`)**: `im_chat_personal_silos` fidelity drops `27.64% -> 21.44% -> 16.00%` (`53.81 d -> 69.71 d` ramp); `legacy_crm_manual_forms` drops `53.57% -> 46.69% -> 39.56%` (`35.96 d -> 49.08 d` ramp); `nexusclaw_72_object_spine` holds `96.46% -> 95.29% -> 93.76%` (`7.18 d -> 8.58 d` ramp).
- **Honest Tacit Human-Relationship Boundary Audit**: `499` lifecycles (`10.40%`) across 5 classes (`executive_sponsor_trust_bond`: `132`, `post_escalation_emotional_goodwill`: `128`, `stakeholder_committee_dynamics`: `117`, `family_aesthetic_and_lifestyle_nuance`: `62`, `channel_partner_informal_loyalty`: `60`) enforce `100.00%` mandatory human warm-handoff compliance (`0` cold AI takeovers), honestly retaining `12.22 h` warm handover coordination and `13.84 d` full-trust ramp vs `2.10 h` / `7.20 d` on the `4,301` purely structured accounts.
- **Live `node:sqlite` Verification**: `34,789` SHA-256 object-lineage snapshots verified (`0` broken links, root hash `10b3e41a595c20d84e933e44e00f1cc2039dbfab65f26e5851f4ef4fde3a7378`); `722` unauthorized cross-region/PII handover probes blocked with `0` leakages.

## Files Included

- `corpus/org-lifecycles-4800.jsonl` — Full 4,800-lifecycle deterministic 36-month corpus
- `corpus/corpus-manifest.json` — Seed, cohort counts, tacit counts, and SHA-256 digest
- `results/flg23-memory-benchmark-results.json` — Complete telemetry + live `node:sqlite` lineage audit
- `results/turnover-scenarios.csv` — Flat tabular benchmark summary across overall, tracks, and `15%/25%/35%` cohorts
- `results/tacit-knowledge-boundary-audit.json` — Detailed audit of all `499` irreducible tacit-relationship accounts
