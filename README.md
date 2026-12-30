# NexusClaw Organizational Flow Benchmark Suite (`FLG-21` + `FLG-22` + `FLG-23`)

[![CI](https://github.com/NexusClawHQ/nexusclaw-org-flow-benchmark/actions/workflows/ci.yml/badge.svg)](https://github.com/NexusClawHQ/nexusclaw-org-flow-benchmark/actions/workflows/ci.yml)
[![License: Apache-2.0](https://img.shields.io/badge/License-Apache_2.0-blue.svg)](LICENSE)

**NexusClaw** is an **AI-Native Enterprise Organizational Operating System** engineered to remove the organizational coordination bottlenecks where human-relay queues, IM chat context evaporation, multi-tier approval collapse, cold data warehouses, and staff-turnover memory decay throttle end-to-end enterprise speed. This unified Apache-2.0 repository packages three zero-dependency, reproducible discrete-event and longitudinal simulation benchmarks — **FLG-21**, **FLG-22**, and **FLG-23** (`15,800` enterprise scenarios x `3` operating models = **`47,400` deterministic simulations** + `2,100` Copilot surge packets) — backed by live `node:sqlite` SHA-256 lineage verification and `9` Pure-EN vector SVG charts.

> **Applicability Boundary (Read First)**: If your organization has **fewer than `25` staff**, operates a flat single-team workflow, or needs a **`1-2` week proof-of-concept (POC)**, standalone workflow builders such as **Dify, Coze, or n8n** are simpler, faster, and more economical to adopt. NexusClaw is built specifically for multi-department enterprises (`>25` staff) overlaying existing ERP, CRM, MES, DW, and IM systems where cross-role coordination queues — not individual typing speed — dominate end-to-end cycle time.

> **Synthetic Simulation Transparency**: All three suites (`FLG-21`, `FLG-22`, `FLG-23`) are **100% synthetic, deterministic, seeded discrete-event and longitudinal simulations** grounded in desensitized enterprise operational topologies (including a **Leading Custom Home Furnishing Enterprise** and a **Leading Medical Device Enterprise**). They contain zero real customer PII, zero confidential client telemetry, and zero fabricated client ROI claims.

---

## Why This Suite Exists: Four Architectural Pillars Tested

Enterprise AI studies (including MIT organizational studies and DORA delivery analyses) highlight the **Personal Copilot Coordination Paradox**: standalone employee assistants speed up personal drafting by `45%-55%`, yet end-to-end quote, order, approval, and reporting lead times stall or worsen because verbose drafts flood the same human approval and handoff queues. Across `47,400` reproducible runs, this repository quantifies four structural shifts:

1. **HOTL Autonomous Green-Lane + Exception-Only HITL** (Klarna / Ramp / Sierra operating pattern): clearing `85.60%`–`86.08%` of within-policy workflows 24x7 while routing `100.00%` of irreducible human-judgment decisions to executives with pre-assembled dossiers.
2. **System of Action (SoA) and Accessible Enterprise Ontology** (Palantir-inspired overlay): replacing chat-box relays with `72` structured Business Objects (nouns) and `26` role-bound Digital Workforce contracts (verbs) — see sibling repository [`NexusClawHQ/nexusclaw-enterprise-ontology`](https://github.com/NexusClawHQ/nexusclaw-enterprise-ontology).
3. **Empirically Breaking the Personal Copilot Coordination Paradox**: proving on `FLG-21` Track O4 (`+22.5%` slower median under standalone Copilot) and `FLG-22` (`+69.67%` worse median lead time and `17.42%` rubber-stamping error under `1.35x` Copilot submission surge) why object-centric orchestration is required.
4. **Bridging the Domestic Collaboration and ERP Execution Whitespace**: overlaying existing IM tools (Feishu, DingTalk) and Systems of Record (Weaver, Kingdee, SAP, Cloud DW) without rip-and-replace migrations, backed by a lightweight controllable trust foundation (regional RBAC isolation, pre-write rollback snapshots, and SHA-256 lineage ledgers in `node:sqlite`).

---

## Unified Headline Results (`47,400` Deterministic Synthetic Simulations)

All human role and manager pools across all three benchmarks are verified mathematically in strictly stable queueing regimes (`max rho < 0.95`), and all `1,945` tagged irreducible human-judgment / tacit-relationship cases across the three suites achieve `100.00%` human escalation compliance (`0` unauthorized auto-closures).

| Benchmark Suite | Scale & Seed | Traditional Baseline | Standalone Copilot / Legacy CRM | NexusClaw AI-Native Org-OS | Irreducible Human Boundary Audit |
| --- | --- | --- | --- | --- | --- |
| **[FLG-21: Workflow Latency & Human Bottleneck](benchmarks/flg21-workflow-latency/)** | `5,000` workflows x `3` models = `15,000` runs (`seed=2026122911`) | `142.20 h` med / `140.81 h` mean; `56.24%` context loss; `1,372.2` mgr appr/1k | `134.78 h` med (`+22.5%` slower on O4); `58.84%` context loss; `0.92x` span | **`1.46 h` med (`97.41x`)** / **`5.08 h` mean (`27.74x`)**; `0.26%` loss; **`4.00x` span** (`-88.09%` mgr appr) | `649 / 649` (`12.98%`, `100%` escalated, honest `19.78 h` med) |
| **[FLG-22: Multi-Tier Approval Collapse & Span](benchmarks/flg22-approval-collapse/)** | `6,000` requests x `3` models = `18,000` runs + `2,100` surge (`seed=2026123022`) | `84.18 h` med / `94.59 h` mean; `10.72%` rubber-stamp err; `2,671.5` appr/1k | `142.83 h` med (`+69.67%` worse); `17.42%` err (`27.27%` T5); `0.68x` span | **`0.16 h` med (`9.34 min` GL)** / **`3.25 h` mean (`-96.56%`)**; `0.42%` err; **`3.80x` span** (`92.11%` hrs saved) | `797 / 797` (`13.28%`, `100%` escalated, `5,136` rollback snapshots) |
| **[FLG-23: Org Memory Decay & Turnover Continuity](benchmarks/flg23-memory-decay/)** | `4,800` 36m lifecycles x `3` arch = `14,400` runs, `9,589` exits (`seed=2026123023`) | IM Silos: `21.69%` 36m fidelity; `46.11 h` stall/exit; `61.70 d` ramp | Legacy CRM: `46.61%` 36m fidelity; `28.78 h` stall; `42.46 d` ramp; `240.95 h/yr` logging | **`95.17%` 36m fidelity** (`96.02%` struct); **`3.18 h` stall (`-93.11%`)**; **`7.89 d` ramp (`7.82x`)**; **`217.48 h/yr` saved** | `499 / 499` (`10.40%` tacit accounts, `100%` human-warmed, `0` cold AI takeovers) |

---

## Controllable Trust Foundation Verified in Live `node:sqlite`

Trust controls represent the supporting foundation (`<= 15%` architectural scope) giving CEOs and CIOs confidence to lift manual rubber-stamp approval bottlenecks safely:

- **FLG-21 Lineage & Regional Isolation**: `23,752` verified SHA-256 chain rows (`0` broken links, root `be1db26dd1e5f9d7...`), `175` cross-region DW probes deterministically blocked with `0` leakages.
- **FLG-22 Disk-Verified Rollback & Approval Ledger**: `12,017` verified SHA-256 chain rows (`0` broken links, root `21b712f24e44104e...`) paired with `5,136 / 5,136` pre-write rollback snapshots covering `100%` of HOTL green-lane executions.
- **FLG-23 Longitudinal Snapshot & Handover RBAC**: `34,789` verified SHA-256 snapshot rows (`0` broken links, root `10b3e41a595c20d8...`) and `722` unauthorized cross-region/PII handover probes blocked with `0` leakages.

---

## Quick Start (Zero External Dependencies, Node.js 22+/24)

To keep Git clones and release tarballs fast (`< 1 MB`), raw multi-megabyte `.jsonl` corpora are excluded from version control and deterministically regenerated in ~1 second against committed SHA-256 manifests (`benchmarks/*/corpus/corpus-manifest.json`).

```bash
# Run all 3 suites end-to-end: regenerate deterministic corpora, execute 47,400 simulations,
# rebuild all 9 Pure-EN SVG charts, verify exact headline metrics, and run all 94 tests:
npm run all

# Run individual benchmark suites:
npm run flg21
npm run flg22
npm run flg23

# Validate all 9 vector SVG charts as well-formed Pure-EN XML via Python 3 stdlib:
npm run verify-svgs

# Run all automated tests (auto-generates corpora if absent):
npm test
```

---

## Repository Structure

```text
nexusclaw-org-flow-benchmark/
├── package.json
├── README.md
├── LICENSE                                         # Apache-2.0
├── SECURITY.md / CONTRIBUTING.md / CODE_OF_CONDUCT.md / CHANGELOG.md
├── .github/workflows/ci.yml                        # ubuntu-latest + macos-latest (Node 24 + Python XML check)
├── scripts/
│   └── run-all-benchmarks.mjs                      # Unified deterministic runner & metric verifier
├── test/
│   └── unified-benchmarks.test.mjs                 # Cross-suite headline, XML, 0-CJK & dependency checks
└── benchmarks/
    ├── flg21-workflow-latency/                     # FLG-21: 5,000 workflows (seed=2026122911) + 3 SVGs + 28 tests
    ├── flg22-approval-collapse/                    # FLG-22: 6,000 approvals (seed=2026123022) + 3 SVGs + 28 tests
    └── flg23-memory-decay/                         # FLG-23: 4,800 36m lifecycles (seed=2026123023) + 3 SVGs + 28 tests
```

## Honest Irreducible Human-Judgment Boundaries

NexusClaw never claims 100% autonomous closure of all enterprise decisions. Across `FLG-21`, `FLG-22`, and `FLG-23`, five decision categories remain permanently human-owned: **strategic pricing/margin exceptions**, **novel legal/regulatory clauses**, **high-emotion VIP de-escalation**, **cross-BU resource allocation trade-offs**, and **tacit executive relationship trust**. Digital employees assemble verified one-page object dossiers so executives decide faster without context chasing, while retaining realistic business-hours decision latency.

## Ecosystem Links

- **Live Pure Org-OS Portal**: [https://nexusclawhq.github.io/](https://nexusclawhq.github.io/)
- **Interactive CEO/COO Efficiency Studio**: [https://nexusclawhq.github.io/tools-v10/](https://nexusclawhq.github.io/tools-v10/)
- **Accessible Enterprise Ontology (`72 x 26 x 161`)**: [https://github.com/NexusClawHQ/nexusclaw-enterprise-ontology](https://github.com/NexusClawHQ/nexusclaw-enterprise-ontology)
- **Official Product Site**: [https://nexusclaw.cn](https://nexusclaw.cn)

## License

Apache License 2.0 (`Apache-2.0`).
