#!/usr/bin/env node
/**
 * FLG-23 Benchmark Runner
 * Loads corpus/org-lifecycles-4800.jsonl, executes all 4,800 x 3 = 14,400 36-month runs
 * with live node:sqlite SHA-256 lineage snapshot verification, and writes:
 *   - results/flg23-memory-benchmark-results.json
 *   - results/turnover-scenarios.csv
 *   - results/tacit-knowledge-boundary-audit.json
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { TRACKS, TURNOVER_COHORTS } from './generate-lifecycles.mjs';
import { ARCHITECTURES, runFullMemoryBenchmark } from '../src/memory-simulator.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const CORPUS_FILE = path.join(ROOT, 'corpus', 'org-lifecycles-4800.jsonl');
const RESULTS_DIR = path.join(ROOT, 'results');
const RESULTS_JSON = path.join(RESULTS_DIR, 'flg23-memory-benchmark-results.json');
const SCENARIOS_CSV = path.join(RESULTS_DIR, 'turnover-scenarios.csv');
const TACIT_AUDIT_JSON = path.join(RESULTS_DIR, 'tacit-knowledge-boundary-audit.json');

export function loadCorpus(corpusPath = CORPUS_FILE) {
  if (!fs.existsSync(corpusPath)) {
    throw new Error(`Corpus file missing at ${corpusPath}. Run 'npm run generate' first.`);
  }
  const raw = fs.readFileSync(corpusPath, 'utf8');
  const sha256 = crypto.createHash('sha256').update(raw, 'utf8').digest('hex');
  const lines = raw.trim().split('\n');
  const lifecycles = lines.map(line => JSON.parse(line));
  return { lifecycles, sha256 };
}

function buildTurnoverScenariosCsv(results) {
  const header = [
    'architecture',
    'scope_type',
    'scope_id',
    'annual_turnover_pct',
    'lifecycle_count',
    'total_turnover_events',
    'mean_turnover_events_per_lifecycle',
    'retained_context_fidelity_36m_pct',
    'structured_context_fidelity_36m_pct',
    'cumulative_evaporation_36m_pct',
    'handover_context_evaporation_pct',
    'handover_stall_hours_per_turnover_event',
    'new_hire_ramp_days',
    'repeat_customer_reexplanation_rate_pct',
    'estimated_operational_leakage_pct',
    'estimated_leakage_reduction_vs_im_pct',
    'estimated_leakage_reduction_vs_crm_pct',
    'manual_logging_hours_per_rep_year',
    'manual_logging_hours_saved_vs_crm_per_rep_year',
    'manual_logging_hours_saved_vs_im_per_rep_year'
  ].join(',');

  const rows = [header];

  const pushRow = (arch, scopeType, scopeId, turnoverPctLabel, m) => {
    rows.push([
      arch,
      scopeType,
      scopeId,
      turnoverPctLabel,
      m.lifecycleCount,
      m.totalTurnoverEvents,
      m.meanTurnoverEventsPerLifecycle,
      m.retainedContextFidelity36mPct,
      m.structuredContextFidelity36mPct,
      m.cumulativeContextEvaporation36mPct,
      m.handoverContextEvaporationPct,
      m.handoverStallHoursPerTurnoverEvent,
      m.newHireRampToFullProductivityDays,
      m.repeatCustomerReExplanationRatePct,
      m.estimatedOperationalLeakagePct,
      m.estimatedOperationalLeakageReductionVsImPct,
      m.estimatedOperationalLeakageReductionVsCrmPct,
      m.manualLoggingHoursPerRepYear,
      m.manualLoggingHoursSavedVsCrmPerRepYear,
      m.manualLoggingHoursSavedVsImPerRepYear
    ].join(','));
  };

  for (const arch of ARCHITECTURES) {
    const sys = results.architectures[arch];
    pushRow(arch, 'OVERALL', 'ALL_TRACKS', 'ALL', sys.overall);
    for (const pct of TURNOVER_COHORTS) {
      pushRow(arch, 'TURNOVER_COHORT', `COHORT_${pct}PCT`, String(pct), sys.turnoverCohorts[`${pct}pct`]);
    }
    for (const trackId of TRACKS) {
      pushRow(arch, 'TRACK', trackId, 'ALL', sys.tracks[trackId]);
    }
    for (const trackId of TRACKS) {
      for (const pct of TURNOVER_COHORTS) {
        pushRow(arch, 'TRACK_X_TURNOVER', trackId, String(pct), sys.trackByTurnover[trackId][`${pct}pct`]);
      }
    }
  }

  return rows.join('\n') + '\n';
}

export function executeAndPersistBenchmark() {
  fs.mkdirSync(RESULTS_DIR, { recursive: true });
  const { lifecycles, sha256 } = loadCorpus();
  const full = runFullMemoryBenchmark(lifecycles, ':memory:');

  const { tacitKnowledgeBoundaryAudit, ...mainResults } = full;
  mainResults.corpusSha256 = sha256;

  fs.writeFileSync(RESULTS_JSON, JSON.stringify(mainResults, null, 2) + '\n', 'utf8');
  fs.writeFileSync(TACIT_AUDIT_JSON, JSON.stringify(tacitKnowledgeBoundaryAudit, null, 2) + '\n', 'utf8');
  fs.writeFileSync(SCENARIOS_CSV, buildTurnoverScenariosCsv(mainResults), 'utf8');

  return { mainResults, tacitKnowledgeBoundaryAudit };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { mainResults, tacitKnowledgeBoundaryAudit } = executeAndPersistBenchmark();
  const im = mainResults.architectures.im_chat_personal_silos.overall;
  const crm = mainResults.architectures.legacy_crm_manual_forms.overall;
  const nex = mainResults.architectures.nexusclaw_72_object_spine.overall;

  console.log(`[FLG-23] Completed ${mainResults.totalSimulationsExecuted} 36-month runs in ${mainResults.simulationWallTimeMs} ms`);
  console.log(`[FLG-23] IM Chat Silos          | 36m Fidelity: ${im.retainedContextFidelity36mPct}% | Handover Evap: ${im.handoverContextEvaporationPct}% | Stall/Turnover: ${im.handoverStallHoursPerTurnoverEvent}h | Ramp: ${im.newHireRampToFullProductivityDays}d | Repeat Re-Expl: ${im.repeatCustomerReExplanationRatePct}% | Leakage: ${im.estimatedOperationalLeakagePct}% | Log: ${im.manualLoggingHoursPerRepYear}h/yr`);
  console.log(`[FLG-23] Legacy CRM Forms       | 36m Fidelity: ${crm.retainedContextFidelity36mPct}% | Handover Evap: ${crm.handoverContextEvaporationPct}% | Stall/Turnover: ${crm.handoverStallHoursPerTurnoverEvent}h | Ramp: ${crm.newHireRampToFullProductivityDays}d | Repeat Re-Expl: ${crm.repeatCustomerReExplanationRatePct}% | Leakage: ${crm.estimatedOperationalLeakagePct}% | Log: ${crm.manualLoggingHoursPerRepYear}h/yr`);
  console.log(`[FLG-23] NexusClaw 72-Obj Spine | 36m Fidelity: ${nex.retainedContextFidelity36mPct}% (Struct ${nex.structuredContextFidelity36mPct}%) | Handover Evap: ${nex.handoverContextEvaporationPct}% | Stall/Turnover: ${nex.handoverStallHoursPerTurnoverEvent}h | Ramp: ${nex.newHireRampToFullProductivityDays}d | Repeat Re-Expl: ${nex.repeatCustomerReExplanationRatePct}% | Leakage: ${nex.estimatedOperationalLeakagePct}% (-${nex.estimatedOperationalLeakageReductionVsImPct}% vs IM / -${nex.estimatedOperationalLeakageReductionVsCrmPct}% vs CRM) | Log Saved: ${nex.manualLoggingHoursSavedVsCrmPerRepYear}h/yr vs CRM`);
  console.log('[FLG-23] Monotonicity Audit (15%->25%->35%):', JSON.stringify(mainResults.turnover_monotonicity_audit));
  console.log(`[FLG-23] SQLite Audit: ${mainResults.sqlite_memory_ledger_audit.rowCounts.living_objects} objects, ${mainResults.sqlite_memory_ledger_audit.rowCounts.memory_architecture_runs} runs, ${mainResults.sqlite_memory_ledger_audit.lineageChainVerification.snapshotsVerified} SHA-256 snapshots (verified=${mainResults.sqlite_memory_ledger_audit.lineageChainVerification.verified}), RBAC blocked=${mainResults.sqlite_memory_ledger_audit.rbacContinuityAudit.unauthorizedProbesBlocked}, leakages=${mainResults.sqlite_memory_ledger_audit.rbacContinuityAudit.crossScopeLeakages}`);
  console.log(`[FLG-23] Tacit Boundary Audit: ${tacitKnowledgeBoundaryAudit.totalIrreducibleTacitCases} cases (${tacitKnowledgeBoundaryAudit.irreducibleTacitSharePct}%), human-warming compliance=${tacitKnowledgeBoundaryAudit.humanWarmingComplianceRatePct}%`);
}
