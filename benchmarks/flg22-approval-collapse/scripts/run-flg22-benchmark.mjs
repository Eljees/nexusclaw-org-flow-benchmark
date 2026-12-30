#!/usr/bin/env node
/**
 * FLG-22 Benchmark Runner
 * Loads corpus/approval-requests-6000.jsonl, executes all 6,000 x 3 = 18,000 approval simulations
 * backed by a real ephemeral node:sqlite database on disk, re-opens and verifies SHA-256 lineage
 * chain integrity, removes the ephemeral .sqlite file cleanly, and writes:
 *   - results/flg22-approval-benchmark-results.json
 *   - results/track-metrics.csv
 *   - results/exception-governance-audit.json
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { TIER_DEPTHS, TRACKS } from './generate-requests.mjs';
import { MODELS, runFullApprovalBenchmark } from '../src/approval-simulator.mjs';
import { SqliteApprovalLedger } from '../src/sqlite-approval-ledger.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const CORPUS_FILE = path.join(ROOT, 'corpus', 'approval-requests-6000.jsonl');
const RESULTS_DIR = path.join(ROOT, 'results');
const RESULTS_JSON = path.join(RESULTS_DIR, 'flg22-approval-benchmark-results.json');
const TRACK_CSV = path.join(RESULTS_DIR, 'track-metrics.csv');
const AUDIT_JSON = path.join(RESULTS_DIR, 'exception-governance-audit.json');
const EPHEMERAL_SQLITE = path.join(RESULTS_DIR, '.flg22-ephemeral-ledger.sqlite');

export function loadCorpus(corpusPath = CORPUS_FILE) {
  if (!fs.existsSync(corpusPath)) {
    throw new Error(`Corpus file missing at ${corpusPath}. Run 'npm run generate' first.`);
  }
  const raw = fs.readFileSync(corpusPath, 'utf8');
  const sha256 = crypto.createHash('sha256').update(raw, 'utf8').digest('hex');
  const lines = raw.trim().split('\n');
  const requests = lines.map(line => JSON.parse(line));
  return { requests, sha256 };
}

function buildTrackCsv(results) {
  const header = [
    'model',
    'scope',
    'request_count',
    'median_lead_hours',
    'p95_lead_hours',
    'mean_lead_hours',
    'mean_compression_vs_serial_oa_pct',
    'median_compression_vs_serial_oa_pct',
    'mean_active_review_hours',
    'mean_queue_contention_hours',
    'mean_meeting_block_wait_hours',
    'mean_pto_deferral_hours',
    'mean_off_hours_wait_hours',
    'mean_total_wait_hours',
    'queue_wait_share_pct',
    'mean_inbox_backlog_at_review',
    'rubber_stamp_fatigue_rate_pct',
    'rubber_stamping_error_rate_pct',
    'manager_approvals_per_1000',
    'manager_hours_saved_pct',
    'effective_span_multiplier',
    'green_lane_auto_clear_pct',
    'exception_hitl_pct',
    'irreducible_human_judgment_count',
    'irreducible_escalation_compliance_pct'
  ].join(',');

  const rows = [header];
  const scopes = [
    { key: 'OVERALL', kind: 'overall' },
    ...TRACKS.map(t => ({ key: t, kind: 'track' })),
    ...TIER_DEPTHS.map(d => ({ key: `TIER_${d}`, tierKey: String(d), kind: 'tier' }))
  ];

  for (const model of MODELS) {
    const sys = results.systems[model];
    for (const sc of scopes) {
      const m = sc.kind === 'overall'
        ? sys.overall
        : (sc.kind === 'track' ? sys.tracks[sc.key] : sys.byTierDepth[sc.tierKey]);
      rows.push([
        model,
        sc.key,
        m.requestCount,
        m.medianLeadHours,
        m.p95LeadHours,
        m.meanLeadHours,
        m.leadTimeCompressionVsSerialOaPct,
        m.medianLeadTimeCompressionVsSerialOaPct,
        m.meanActiveReviewHours,
        m.meanQueueContentionHours,
        m.meanMeetingBlockWaitHours,
        m.meanPtoDeferralHours,
        m.meanOffHoursWaitHours,
        m.meanTotalWaitHours,
        m.queueWaitSharePct,
        m.meanInboxBacklogAtReview,
        m.rubberStampFatigueRatePct,
        m.rubberStampingErrorRatePct,
        m.managerApprovalsPer1000,
        m.managerHoursSavedPct,
        m.effectiveSpanMultiplier,
        m.greenLaneAutoClearPct,
        m.exceptionHitlPct,
        m.irreducibleHumanJudgmentCount,
        m.irreducibleHumanJudgmentEscalationCompliancePct
      ].join(','));
    }
  }

  return rows.join('\n') + '\n';
}

export function executeAndPersistBenchmark() {
  fs.mkdirSync(RESULTS_DIR, { recursive: true });
  if (fs.existsSync(EPHEMERAL_SQLITE)) {
    fs.unlinkSync(EPHEMERAL_SQLITE);
  }

  const { requests, sha256 } = loadCorpus();
  const full = runFullApprovalBenchmark(requests, EPHEMERAL_SQLITE);

  // Re-open the persisted SQLite file from disk to independently verify durability & SHA-256 chain
  const dbStat = fs.statSync(EPHEMERAL_SQLITE);
  const verifier = new SqliteApprovalLedger(EPHEMERAL_SQLITE, { existing: true });
  const diskAudit = verifier.verifyIntegrity();
  verifier.close();

  // Remove ephemeral SQLite artifact so repository stays clean
  fs.unlinkSync(EPHEMERAL_SQLITE);

  const { exceptionGovernanceAudit, ...mainResults } = full;
  mainResults.corpusSha256 = sha256;
  mainResults.sqlite_approval_ledger_audit = {
    ...diskAudit,
    storageMode: 'ephemeral_disk_verified_and_cleaned',
    persistedTempDbBytes: dbStat.size,
    tempDbCleanedUp: !fs.existsSync(EPHEMERAL_SQLITE)
  };

  fs.writeFileSync(RESULTS_JSON, JSON.stringify(mainResults, null, 2) + '\n', 'utf8');
  fs.writeFileSync(AUDIT_JSON, JSON.stringify(exceptionGovernanceAudit, null, 2) + '\n', 'utf8');
  fs.writeFileSync(TRACK_CSV, buildTrackCsv(mainResults), 'utf8');

  return { mainResults, exceptionGovernanceAudit };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { mainResults, exceptionGovernanceAudit } = executeAndPersistBenchmark();
  const s = mainResults.systems.traditional_serial_oa.overall;
  const c = mainResults.systems.im_chat_copilot_surge.overall;
  const n = mainResults.systems.nexusclaw_hotl_exception_os.overall;

  console.log(`[FLG-22] Executed ${mainResults.totalSimulationsExecuted} canonical approval runs (+${mainResults.copilotSurgeBackgroundItems} Copilot surge items) in ${mainResults.simulationWallTimeMs} ms`);
  console.log(`[FLG-22] Traditional Serial OA    | Med: ${s.medianLeadHours}h | P95: ${s.p95LeadHours}h | Mean: ${s.meanLeadHours}h | WaitShare: ${s.queueWaitSharePct}% | RubberErr: ${s.rubberStampingErrorRatePct}% | MgrAppr/1k: ${s.managerApprovalsPer1000}`);
  console.log(`[FLG-22] IM + Copilot Surge 1.35x | Med: ${c.medianLeadHours}h | P95: ${c.p95LeadHours}h | Mean: ${c.meanLeadHours}h | WaitShare: ${c.queueWaitSharePct}% | RubberErr: ${c.rubberStampingErrorRatePct}% | MgrAppr/1k: ${c.managerApprovalsPer1000} | Span: ${c.effectiveSpanMultiplier}x`);
  console.log(`[FLG-22] NexusClaw HOTL Org-OS    | Med: ${n.medianLeadHours}h | P95: ${n.p95LeadHours}h | Mean: ${n.meanLeadHours}h | MeanCut: -${n.leadTimeCompressionVsSerialOaPct}% (-${n.leadTimeCompressionVsCopilotPct}% vs Copilot) | RubberErr: ${n.rubberStampingErrorRatePct}% | MgrAppr/1k: ${n.managerApprovalsPer1000} | HrsSaved: ${n.managerHoursSavedPct}% | Span: ${n.effectiveSpanMultiplier}x`);
  console.log(`[FLG-22] Tier Medians Serial OA:  ${JSON.stringify(mainResults.tier_collapse_diagnostic.serialOaMedianByTier)}`);
  console.log(`[FLG-22] Tier Medians IM+Copilot: ${JSON.stringify(mainResults.tier_collapse_diagnostic.copilotSurgeMedianByTier)}`);
  console.log(`[FLG-22] Tier Medians NexusClaw:  ${JSON.stringify(mainResults.tier_collapse_diagnostic.nexusHotlMedianByTier)}`);
  console.log(`[FLG-22] Tier Means NexusClaw:    ${JSON.stringify(mainResults.tier_collapse_diagnostic.nexusHotlMeanByTier)}`);
  console.log(`[FLG-22] Pool Stability Audit:    ${JSON.stringify(mainResults.manager_pool_stability_audit)}`);
  console.log(`[FLG-22] SQLite Ledger Audit:     entries=${mainResults.sqlite_approval_ledger_audit.ledgerEntries}, chainVerified=${mainResults.sqlite_approval_ledger_audit.chainVerified}, rollbacks=${mainResults.sqlite_approval_ledger_audit.rollbackSnapshotsVerified}, tempDbBytes=${mainResults.sqlite_approval_ledger_audit.persistedTempDbBytes}, cleaned=${mainResults.sqlite_approval_ledger_audit.tempDbCleanedUp}`);
  console.log(`[FLG-22] Exception Audit:         Green-Lane=${exceptionGovernanceAudit.hotlGreenLaneCount} (${exceptionGovernanceAudit.hotlGreenLanePct}%), Irreducible=${exceptionGovernanceAudit.irreducibleHumanJudgmentCount} (${exceptionGovernanceAudit.irreducibleHumanJudgmentPct}%), EscalationCompliance=${exceptionGovernanceAudit.irreducibleEscalationCompliancePct}%`);
}
