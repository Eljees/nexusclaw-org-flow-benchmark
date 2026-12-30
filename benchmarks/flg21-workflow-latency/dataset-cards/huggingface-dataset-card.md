---
license: apache-2.0
language:
  - en
task_categories:
  - tabular-regression
  - other
tags:
  - organizational-workflow-latency
  - human-bottleneck-compression
  - copilot-paradox
  - enterprise-ai-governance
  - discrete-event-simulation
  - sqlite-lineage
  - synthetic-benchmark
  - nexusclaw
size_categories:
  - 1K<n<10K
pretty_name: FLG-21 Organizational Workflow Latency & Human-Bottleneck Compression Benchmark (5,000 Workflows)
---

# FLG-21: Organizational Workflow Latency & Human-Bottleneck Compression Benchmark (`5,000` Multi-Department Workflows)

> **Applicability Boundary**: Designed for **multi-department enterprises** suffering from cross-role relay queues, chat-box context loss, overloaded manager approval queues, and regional data isolation boundaries. For **1-2 week POCs, personal tasks, or lightweight single-team prototypes**, standalone builders such as **Dify, Coze, or n8n** are simpler and faster to adopt.

> **Synthetic Corpus Transparency**: 100% synthetic, deterministic discrete-event queueing corpus (`seed = 2026122911`, SHA-256 `34303488f6001c61eb1332066ee5abdfd1c9d98c9871e15367101eef9857d08b`) grounded in desensitized enterprise workflow topologies (a leading custom-furniture enterprise, a medical-device enterprise, and multi-department commercial approval, RFP, and staff-turnover workflows). Zero real customer PII or confidential production data.

## Dataset Composition (`5` Balanced Tracks x `1,000` = `5,000` Workflows)

| Track ID | Workflows | Role Hops | Grounded Topology & Bottleneck Tested |
|---|---:|---:|---|
| `O1_CROSS_ROLE_ORDER_TO_AFTER_SALES` | `1,000` | `4-7` | Leading custom-furniture enterprise: Guide -> Design/VR -> Spec Audit -> Factory/Delivery -> Remote Video After-Sales (`732` tickets, `530` remote-resolvable) |
| `O2_COMMERCIAL_DATA_TO_ACTION` | `1,000` | `3-5` | Medical-device enterprise: Multi-region DW/ERP -> Analyst Pull -> Sales Action (`175` cross-region access probes across `6` regions) |
| `O3_APPROVAL_QUEUE_AND_EXCEPTION_TRIAGE` | `1,000` | `3-6` | Universal multi-layer OA queue: `807` routine L1/L2 requests jammed behind the same `2-5` manager layers as `193` high-risk L3/L4 exceptions |
| `O4_PERSONAL_COPILOT_FRAGMENTATION` | `1,000` | `4-6` | Multi-role RFP/campaign handoffs demonstrating the **Copilot Paradox** (verbose unarchived personal AI drafts congest downstream human reviewers) |
| `O5_EXPERT_HANDOFF_AND_STAFF_TURNOVER` | `1,000` | `3-6` | Complex accounts crossing turnover, extended leave, or territory rotation where personal IM/Copilot logs erase tribal decisions |

## Benchmark Headline Results (`15,000` Simulations Across `3` Operating Models)

All `28` human role server pools operate in strictly stable steady-state queueing regimes (`max rho = 0.8622` Human Relay, `0.9168` Individual Copilot Silo, `0.4389` NexusClaw).

| Operating Model | Median Cycle | P95 Cycle | Mean Cycle | Human Wait Share | Context Loss | Manager Approvals / 1k | Span Multiplier *(15% floor)* |
|---|---:|---:|---:|---:|---:|---:|---:|
| `human_relay_oa_chat` | `142.20 h` | `283.11 h` | `140.81 h` | `95.25%` (`134.11 h`) | `56.24%` | `1,372.20` | `1.00x` |
| `individual_copilot_silo` | `134.78 h` | `237.69 h` | `125.36 h` | `95.80%` (`120.10 h`) | `58.84%` | `1,372.20` | `0.92x` |
| `nexusclaw_ai_native_org_os` | **`1.46 h`** | **`22.66 h`** | **`5.08 h`** | `71.98%` (**`3.65 h`**, `-97.28%`) | **`0.26%`** (`0.00%` internal) | **`163.40`** (`-88.09%`) | **`4.00x`** *(raw `8.51x`)* |

- **Empirical Copilot Paradox (`O4`)**: Local drafting drops `-31.99%` (`8.44 h -> 5.74 h`), yet human queue contention spikes `+41.34%` (`12.41 h -> 17.54 h`), context/drift loss rises `63.60% -> 87.30%`, and median end-to-end cycle slows **`+22.5%`** (`95.07 h -> 116.47 h`). NexusClaw compresses O4 to `1.72 h` median (`0.30%` loss).
- **Domain Benchmarks**: O1 on-site dispatch avoidance reaches **`72.40%`** (vs `9.56%` Human / `13.93%` Copilot); O2 median BI time-to-insight drops to **`0.62 h`** (vs `144.70 h` / `126.22 h`) with **`175` cross-region probes blocked and `0` leakages** verified in `node:sqlite`.
- **Irreducible Human-Judgment Audit**: `649` workflows (`12.98%`) across 5 classes (`strategic_pricing_exception`: `151`, `ambiguous_cross_bu_resource_tradeoff`: `143`, `high_emotion_customer_deescalation`: `136`, `net_new_executive_relationship`: `113`, `novel_legal_clause_negotiation`: `106`) are `100.00%` escalated to human authorities (`0` unauthorized AI auto-closures; honest residual `19.78 h` median vs `1.32 h` routine automated median).

## Files Included

- `corpus/org-workflows-5000.jsonl` — Full 5,000-workflow corpus
- `corpus/corpus-manifest.json` — Seed, track counts, SHA-256 digest
- `results/flg21-org-benchmark-results.json` — Complete telemetry + `node:sqlite` SHA-256 lineage audit (`23,752` entries verified)
- `results/track-metrics.csv` — Flat tabular benchmark summary
- `results/human-judgment-boundary-audit.json` — Per-class irreducible human-judgment audit
