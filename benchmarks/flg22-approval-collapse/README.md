# FLG-22: Multi-Tier Approval Queue Collapse & Manager Span-of-Control Benchmark

FLG-22 is a zero-dependency Node.js 24 (`node:sqlite`) reproducible discrete-event queueing simulation benchmark (`6,000` enterprise approval requests x `3` operating models = `18,000` canonical runs, `seed = 2026123022`) proving quantitatively how `1 / 2 / 3 / 5`-tier serial approvals, manager meeting calendars, PTO deferrals, and personal Copilot draft surges trigger approval-queue collapse and rubber-stamping fatigue — and how **NexusClaw's AI-Native Enterprise Organizational Operating System** compresses approval lead time by `96.56%` while expanding conservative manager span-of-control to `3.80x`.

> **Applicability Boundary (Read First)**: For **small teams (`<25` staff), `1-2` week POCs, or single-team workflow prototypes**, lightweight builders such as **Dify, Coze, or n8n** are simpler, faster to adopt, and better matched to scope. **NexusClaw** is built for mid-to-large multi-tier enterprises where multi-level OA approval queues, manager inbox fatigue, and cross-system coordination bottlenecks limit organizational throughput.

> **Synthetic Methodology Transparency**: FLG-22 is a **100% synthetic, deterministic discrete-event simulation** grounded in desensitized enterprise approval topologies (including a Leading Custom Home Furnishing Enterprise and a Leading Medical Device Enterprise). It contains zero real customer PII and zero confidential operational telemetry.

---

## Core Architecture Evaluated

1. **`traditional_serial_oa`** — Weaver/Seeyon-style sequential `1 / 2 / 3 / 5`-tier human approvals bound to Mon-Fri `09:00-17:00` business shifts, daily meeting blocks, PTO absences, and async inbox batching.
2. **`im_chat_copilot_surge`** — IM approval notifications paired with standalone employee Copilots (**the MIT/DORA Personal Copilot Coordination Paradox**): faster drafting injects `1.35x` volume (`+2,100` background surge requests) and verbose packets (`1.48x–2.05x`) into the **same** human manager bottleneck, intensifying queue contention and rubber-stamping fatigue.
3. **`nexusclaw_hotl_exception_os`** — **AI-Native Enterprise Organizational Operating System** combining **HOTL-first autonomous green-lane + exception-only HITL** (Klarna/Ramp/Sierra pattern) with **System of Action / Accessible Ontology** (`72` business objects + `26` role-bound digital employees overlaying ERP/CRM/DW/IM to fill the Feishu/DingTalk/Weaver/Kingdee autonomous-execution gap). Clears `85.60%` of within-policy requests `24x7` in `9.34` minutes median with `5,136` pre-write rollback snapshots and `12,017` SHA-256 lineage rows in `node:sqlite`, while routing `100.00%` of `797` irreducible human-judgment requests (`13.28%`) to human executives.

---

## Headline Measured Results (`6,000` Requests x `3` Models = `18,000` Runs)

All `18` manager pools operate in mathematically verified strictly stable regimes (`max rho = 0.5210` Serial OA, `0.8402` IM+Copilot Surge, `0.4576` NexusClaw).

| Metric (Overall `6,000` Approval Requests) | Traditional Serial OA | IM + Copilot Surge (`1.35x`) | NexusClaw HOTL Org-OS |
|---|---:|---:|---:|
| **Median Approval Lead Time** | `84.18 h` | `142.83 h` (`+69.67%` worse) | **`0.16 h`** (`-99.80%` vs OA / `-99.88%` vs Surge) |
| **Mean Approval Lead Time** | `94.59 h` | `155.84 h` (`+64.75%` worse) | **`3.25 h`** (`-96.56%` vs OA / `-97.91%` vs Surge) |
| **P95 Tail Lead Time** | `213.17 h` | `335.77 h` | **`21.83 h`** *(honest exception HITL tail)* |
| **Non-Active Wait Share** | `99.24%` (`93.87 h`) | `99.46%` (`154.99 h`) | `93.66%` (**`3.05 h`**, `-96.75%` wait cut) |
| **Rubber-Stamping Error Rate** | `10.72%` (`643`) | `17.42%` (`1,045`, `27.27%` at T5) | **`0.42%`** (`25` external ambiguity edge cases) |
| **Manager Sign-Offs / `1,000` Requests** | `2,671.50` | `3,606.53` (`+35.00%`) | **`146.83`** (`-94.50%` sign-off reduction) |
| **Manager Approval Hours Saved** | `0.00%` (`719.61 h/1k`) | `-58.88%` (`1,143.30 h/1k`) | **`92.11%`** (`56.75 h/1k`) |
| **Conservative Span Multiplier** *(20% leadership floor)* | `1.00x` | **`0.68x`** *(span shrinks `-32%`)* | **`3.80x`** *(raw approval capacity: `12.68x`)* |
| **HOTL Green-Lane Auto-Clear Share** | `0.00%` | `0.00%` | **`85.60%`** (`5,136` requests, `9.34 min` med) |
| **Irreducible Human Judgment Compliance** | `100.00%` (manual) | `100.00%` (manual) | **`100.00%`** (`797 / 797`, `0` auto-closed) |

---

## Tier-Depth Collapse (`1 / 2 / 3 / 5` Tiers)

- **Tier 1 (`1,365`)**: Serial OA `25.18h` med (`34.25h` mean, `8.35%` err) -> IM+Copilot `48.35h` med (`58.67h` mean, `11.87%` err) -> NexusClaw **`0.16h` med (`1.43h` mean, `-95.83%`, `0.59%` err)**
- **Tier 2 (`1,727`)**: Serial OA `68.32h` med (`69.55h` mean, `8.45%` err) -> IM+Copilot `124.61h` med (`115.61h` mean, `13.49%` err) -> NexusClaw **`0.16h` med (`2.68h` mean, `-96.15%`, `0.35%` err)**
- **Tier 3 (`1,665`)**: Serial OA `117.02h` med (`104.57h` mean, `11.95%` err) -> IM+Copilot `175.51h` med (`173.51h` mean, `18.68%` err) -> NexusClaw **`0.17h` med (`3.98h` mean, `-96.20%`, `0.42%` err)**
- **Tier 5 (`1,243`)**: Serial OA `189.44h` med (`182.26h` mean, `14.80%` err) -> IM+Copilot `315.49h` med (`294.76h` mean, `27.27%` err) -> NexusClaw **`0.17h` med (`5.10h` mean, `-97.20%`, `0.32%` err, `3.99x` span)**

---

## Charts, Report & Dataset Cards

- **Vector SVG Charts (Pure-EN, Valid XML)**:
  - [`charts/flg22-tier-depth-collapse.svg`](charts/flg22-tier-depth-collapse.svg)
  - [`charts/flg22-rubber-stamp-and-span.svg`](charts/flg22-rubber-stamp-and-span.svg)
  - [`charts/flg22-green-lane-vs-exception-hitl.svg`](charts/flg22-green-lane-vs-exception-hitl.svg)
- **Technical Report**:
  - English: [`reports/flg22-approval-collapse-benchmark-en.md`](reports/flg22-approval-collapse-benchmark-en.md)
- **Dataset Cards & Metadata**:
  - [`dataset-cards/huggingface-dataset-card.md`](dataset-cards/huggingface-dataset-card.md)
  - [`dataset-cards/zenodo-metadata.json`](dataset-cards/zenodo-metadata.json)

---

## Quick Reproduction (Zero External Dependencies, Node.js 22+/24)

```bash
npm run all
```

Individual commands:
- `npm run generate` — Deterministically regenerate `corpus/approval-requests-6000.jsonl` & `corpus/corpus-manifest.json` (`seed=2026123022`)
- `npm run run` — Execute `18,000` simulations + ephemeral disk `node:sqlite` SHA-256 verification and write `results/*.json` & `results/track-metrics.csv`
- `npm run charts` — Generate 3 pure-English vector SVGs in `charts/`
- `npm test` — Run all `28` automated tests in `test/flg22-benchmark.test.mjs`
