import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  generateApprovalCorpus,
  IRREDUCIBLE_JUDGMENT_CLASSES,
  REQUESTS_PER_TRACK,
  SEED,
  TIER_DEPTHS,
  TOTAL_REQUESTS,
  TRACKS
} from '../scripts/generate-requests.mjs';
import { loadCorpus } from '../scripts/run-flg22-benchmark.mjs';
import {
  addCalendarBusinessHours,
  addOpenSlotHours,
  decomposeInterval,
  MODELS,
  nextOpenSlotTime,
  runFullApprovalBenchmark
} from '../src/approval-simulator.mjs';
import { SqliteApprovalLedger } from '../src/sqlite-approval-ledger.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

const MANIFEST = JSON.parse(fs.readFileSync(path.join(ROOT, 'corpus', 'corpus-manifest.json'), 'utf8'));
const RESULTS = JSON.parse(fs.readFileSync(path.join(ROOT, 'results', 'flg22-approval-benchmark-results.json'), 'utf8'));
const AUDIT = JSON.parse(fs.readFileSync(path.join(ROOT, 'results', 'exception-governance-audit.json'), 'utf8'));
const { requests: CORPUS, sha256: CORPUS_SHA } = loadCorpus();

function listAllProjectFiles(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === '.git') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      listAllProjectFiles(full, out);
    } else {
      out.push(full);
    }
  }
  return out;
}

const ALL_FILES = listAllProjectFiles(ROOT);
const CJK_RE = /[\u4E00-\u9FFF\u3400-\u4DBF\u3000-\u303F\uFF00-\uFFEF]/;

test('T01: Deterministic corpus regeneration (seed=2026123022) matches manifest SHA-256 identically', () => {
  assert.equal(SEED, 2026123022);
  assert.equal(CORPUS.length, TOTAL_REQUESTS);
  assert.equal(CORPUS_SHA, MANIFEST.corpusSha256);
  assert.equal(RESULTS.corpusSha256, MANIFEST.corpusSha256);

  const regen = generateApprovalCorpus(SEED);
  const regenJsonl = regen.map(r => JSON.stringify(r)).join('\n') + '\n';
  const regenSha = crypto.createHash('sha256').update(regenJsonl, 'utf8').digest('hex');
  assert.equal(regenSha, MANIFEST.corpusSha256);
});

test('T02: Balanced 5-track stratification (5 x 1,200 = 6,000) with distinct requestId and objectId', () => {
  const reqIds = new Set();
  const objIds = new Set();
  const counts = Object.fromEntries(TRACKS.map(t => [t, 0]));

  for (const r of CORPUS) {
    reqIds.add(r.requestId);
    objIds.add(r.objectId);
    counts[r.track]++;
  }

  assert.equal(reqIds.size, 6000);
  assert.equal(objIds.size, 6000);
  for (const t of TRACKS) {
    assert.equal(counts[t], REQUESTS_PER_TRACK);
  }
});

test('T03: Tier depths 1, 2, 3, 5 are realistically populated across every single track A1..A5', () => {
  for (const t of TRACKS) {
    const sub = CORPUS.filter(r => r.track === t);
    for (const d of TIER_DEPTHS) {
      const tierCount = sub.filter(r => r.tierDepth === d).length;
      assert.ok(tierCount >= 200, `Track ${t} tier ${d} count too small: ${tierCount}`);
      assert.ok(sub.filter(r => r.tierDepth === d).every(r => r.approverChain.length === d));
    }
  }
});

test('T04: Irreducible human-judgment share (12%-15%, 5 named classes) and HOTL green-lane share (84%-88%)', () => {
  const ij = CORPUS.filter(r => r.irreducibleHumanJudgment);
  const gl = CORPUS.filter(r => r.withinPolicyGreenLane);
  const ijPct = (ij.length / CORPUS.length) * 100;
  const glPct = (gl.length / CORPUS.length) * 100;

  assert.ok(ijPct >= 12.0 && ijPct <= 15.0, `Irreducible share ${ijPct}% outside 12%-15%`);
  assert.ok(glPct >= 84.0 && glPct <= 88.0, `Green-lane share ${glPct}% outside 84%-88%`);

  for (const cls of IRREDUCIBLE_JUDGMENT_CLASSES) {
    const cnt = ij.filter(r => r.humanJudgmentClass === cls).length;
    assert.ok(cnt >= 100, `Judgment class ${cls} count too small: ${cnt}`);
  }
});

test('T05: Business-hours and meeting-block calendar math satisfies exact additive partition', () => {
  // Friday 15:00 (4*24 + 15 = 111) for l2_regional_ops_mgr (meetings 9.5-11.0, 14.0-15.5)
  const fri15 = 4 * 24 + 15.0;
  const nextSlot = nextOpenSlotTime(fri15, 'l2_regional_ops_mgr');
  assert.equal(nextSlot, 4 * 24 + 15.5); // jumps past 14:00-15:30 meeting to 15:30

  const endT = addOpenSlotHours(nextSlot, 2.0, 'l2_regional_ops_mgr');
  // 1.5h left on Friday (15:30-17:00), then 0.5h Monday morning (09:00-09:30 -> 168 + 9.5 = 177.5)
  assert.ok(Math.abs(endT - (168 + 9.5)) < 1e-6);

  const dec = decomposeInterval(fri15, endT, 'l2_regional_ops_mgr');
  assert.ok(Math.abs(dec.openSlotHours - 2.0) < 1e-6);
  assert.ok(Math.abs(dec.meetingHours - 0.5) < 1e-6);
  assert.ok(Math.abs((dec.openSlotHours + dec.meetingHours + dec.offHours) - (endT - fri15)) < 1e-6);

  // PTO crossing weekend: Friday 13:00 + 8 business hours -> Monday 13:00 (168 + 13 = 181)
  const ptoEnd = addCalendarBusinessHours(4 * 24 + 13.0, 8.0);
  assert.ok(Math.abs(ptoEnd - (168 + 13.0)) < 1e-6);
});

test('T06: Full 18,000-simulation execution reproduces persisted results and SHA-256 root hash deterministically', () => {
  assert.equal(RESULTS.totalRequests, 6000);
  assert.equal(RESULTS.totalSimulationsExecuted, 18000);
  assert.deepEqual(Object.keys(RESULTS.systems).sort(), [...MODELS].sort());

  const live = runFullApprovalBenchmark(CORPUS, ':memory:');
  assert.equal(
    live.systems.nexusclaw_hotl_exception_os.overall.meanLeadHours,
    RESULTS.systems.nexusclaw_hotl_exception_os.overall.meanLeadHours
  );
  assert.equal(
    live.systems.im_chat_copilot_surge.overall.rubberStampingErrorRatePct,
    RESULTS.systems.im_chat_copilot_surge.overall.rubberStampingErrorRatePct
  );
  assert.equal(
    live.sqlite_approval_ledger_audit.lineageChainVerification.finalRootHash,
    RESULTS.sqlite_approval_ledger_audit.lineageChainVerification.finalRootHash
  );
});

test('T07: Strict queueing stability (maxRho < 0.95) verified across all 18 manager pools in all 3 models', () => {
  for (const model of MODELS) {
    const st = RESULTS.manager_pool_stability_audit[model];
    assert.ok(st, `Missing stability audit for ${model}`);
    assert.equal(st.strictlyStable, true, `Model ${model} unstable: maxRho=${st.maxRho}`);
    assert.ok(st.maxRho < 0.95, `Model ${model} maxRho ${st.maxRho} >= 0.95`);
  }
});

test('T08: Exact additive lead-time conservation across all models, tracks, and tier depths', () => {
  for (const model of MODELS) {
    const scopes = [
      RESULTS.systems[model].overall,
      ...Object.values(RESULTS.systems[model].tracks),
      ...Object.values(RESULTS.systems[model].byTierDepth)
    ];
    for (const s of scopes) {
      const reconWait = s.meanQueueContentionHours + s.meanMeetingBlockWaitHours + s.meanPtoDeferralHours + s.meanOffHoursWaitHours;
      assert.ok(Math.abs(reconWait - s.meanTotalWaitHours) <= 0.04, `Wait conservation drift in ${model}`);
      const reconTotal = s.meanActiveReviewHours + s.meanTotalWaitHours;
      assert.ok(Math.abs(reconTotal - s.meanLeadHours) <= 0.04, `Total lead conservation drift in ${model}`);
      assert.ok(Math.abs((s.queueWaitSharePct + s.activeReviewSharePct) - 100) <= 0.05);
    }
  }
});

test('T09: Monotonic tier-depth collapse (1 < 2 < 3 < 5) verified for lead time and rubber-stamping error', () => {
  assert.equal(RESULTS.tier_collapse_diagnostic.monotonicTierCollapseVerified, true);

  for (const model of ['traditional_serial_oa', 'im_chat_copilot_surge']) {
    const bt = RESULTS.systems[model].byTierDepth;
    assert.ok(bt['1'].medianLeadHours < bt['2'].medianLeadHours);
    assert.ok(bt['2'].medianLeadHours < bt['3'].medianLeadHours);
    assert.ok(bt['3'].medianLeadHours < bt['5'].medianLeadHours);

    assert.ok(bt['1'].meanLeadHours < bt['2'].meanLeadHours);
    assert.ok(bt['2'].meanLeadHours < bt['3'].meanLeadHours);
    assert.ok(bt['3'].meanLeadHours < bt['5'].meanLeadHours);

    assert.ok(bt['1'].rubberStampingErrorRatePct < bt['2'].rubberStampingErrorRatePct);
    assert.ok(bt['2'].rubberStampingErrorRatePct < bt['3'].rubberStampingErrorRatePct);
    assert.ok(bt['3'].rubberStampingErrorRatePct < bt['5'].rubberStampingErrorRatePct);
  }
});

test('T10: IM + Personal Copilot 1.35x surge empirically worsens congestion, rubber-stamping error, and manager span', () => {
  const diag = RESULTS.copilot_surge_congestion_diagnostic;
  const serial = RESULTS.systems.traditional_serial_oa;
  const copilot = RESULTS.systems.im_chat_copilot_surge;

  assert.equal(diag.congestionParadoxConfirmed, true);
  assert.equal(diag.backgroundSurgeItemsInjected, 2100);
  assert.ok(copilot.overall.medianLeadHours > serial.overall.medianLeadHours * 1.4);
  assert.ok(copilot.overall.meanLeadHours > serial.overall.meanLeadHours * 1.4);
  assert.ok(copilot.overall.meanInboxBacklogAtReview > serial.overall.meanInboxBacklogAtReview * 1.3);
  assert.ok(copilot.overall.rubberStampingErrorRatePct > serial.overall.rubberStampingErrorRatePct + 4.0);
  assert.ok(copilot.overall.effectiveSpanMultiplier < 0.85);

  for (const d of TIER_DEPTHS) {
    const k = String(d);
    assert.ok(copilot.byTierDepth[k].medianLeadHours > serial.byTierDepth[k].medianLeadHours);
    assert.ok(copilot.byTierDepth[k].rubberStampingErrorRatePct > serial.byTierDepth[k].rubberStampingErrorRatePct);
  }
});

test('T11: NexusClaw HOTL Org-OS compresses approval lead time by >90% overall, per track, and per tier depth', () => {
  const n = RESULTS.systems.nexusclaw_hotl_exception_os;
  assert.ok(n.overall.leadTimeCompressionVsSerialOaPct > 90);
  assert.ok(n.overall.medianLeadTimeCompressionVsSerialOaPct > 99);
  assert.ok(n.overall.leadTimeCompressionVsCopilotPct > 95);

  for (const t of TRACKS) {
    assert.ok(n.tracks[t].leadTimeCompressionVsSerialOaPct > 90, `Track ${t} mean cut <= 90%`);
    assert.ok(n.tracks[t].leadTimeCompressionVsCopilotPct > 95, `Track ${t} cut vs Copilot <= 95%`);
  }
  for (const d of TIER_DEPTHS) {
    const k = String(d);
    assert.ok(n.byTierDepth[k].leadTimeCompressionVsSerialOaPct > 90, `Tier ${k} mean cut <= 90%`);
    assert.ok(n.byTierDepth[k].leadTimeCompressionVsCopilotPct > 95, `Tier ${k} cut vs Copilot <= 95%`);
  }
});

test('T12: NexusClaw HOTL Green-Lane auto-clears 85%-87% of within-policy requests in minutes', () => {
  const n = RESULTS.systems.nexusclaw_hotl_exception_os.overall;
  assert.ok(n.greenLaneAutoClearPct >= 85.0 && n.greenLaneAutoClearPct <= 87.0);
  assert.ok(n.medianLeadHours < 0.25);
  assert.ok(AUDIT.latencyComparison.hotlGreenLaneMedianMinutes < 15.0);
  assert.equal(n.greenLaneAutoClearCount + n.exceptionHitlCount, 6000);
});

test('T13: Rubber-stamping error rate collapses from high human fatigue levels to <1% (honestly non-zero)', () => {
  const s = RESULTS.systems.traditional_serial_oa.overall;
  const c = RESULTS.systems.im_chat_copilot_surge.overall;
  const n = RESULTS.systems.nexusclaw_hotl_exception_os.overall;

  assert.ok(s.rubberStampingErrorRatePct >= 8.0);
  assert.ok(c.rubberStampingErrorRatePct >= 14.0);
  assert.ok(n.rubberStampingErrorRatePct > 0 && n.rubberStampingErrorRatePct < 1.0);
});

test('T14: Manager approvals cut >=90%, manager hours saved >=90%, conservative effective span >=3.0x', () => {
  const n = RESULTS.systems.nexusclaw_hotl_exception_os.overall;
  assert.ok(n.managerApprovalsReductionPct >= 90);
  assert.ok(n.managerHoursSavedPct >= 90);
  assert.ok(n.effectiveSpanMultiplier >= 3.0 && n.effectiveSpanMultiplier <= 5.0);
  assert.ok(n.rawApprovalCapacityMultiplier >= 10.0);
});

test('T15: Disk-verified node:sqlite approval ledger integrity, rollback snapshots, and temp file cleanup', () => {
  const sql = RESULTS.sqlite_approval_ledger_audit;
  assert.deepEqual(sql.schemaTables, [
    'approval_executions',
    'approval_lineage_chain',
    'approval_objects',
    'rollback_snapshots'
  ]);
  assert.equal(sql.rowCounts.approval_objects, 6000);
  assert.equal(sql.rowCounts.approval_executions, 18000);
  assert.equal(sql.ledgerEntries, sql.rowCounts.approval_lineage_chain);
  assert.ok(sql.ledgerEntries > 10000);
  assert.equal(sql.chainVerified, true);
  assert.equal(sql.lineageChainVerification.brokenLinks, 0);
  assert.match(sql.lineageChainVerification.finalRootHash, /^[0-9a-f]{64}$/);
  assert.equal(sql.rollbackSnapshotsVerified, AUDIT.hotlGreenLaneCount);
  assert.equal(sql.rollbackCoverageComplete, true);
  assert.ok(sql.persistedTempDbBytes > 1_000_000);
  assert.equal(sql.tempDbCleanedUp, true);
  assert.equal(fs.existsSync(path.join(ROOT, 'results', '.flg22-ephemeral-ledger.sqlite')), false);
});

test('T16: SQLite SHA-256 approval lineage ledger detects single-row tampering immediately', () => {
  const ledger = new SqliteApprovalLedger(':memory:');
  ledger.appendLineageEvent({
    objectId: 'OBJ-A1-00001',
    requestId: 'A1-0001',
    tierStep: 0,
    actorType: 'digital_employee',
    actorRole: 'ontology_policy_worker',
    action: 'ontology_policy_and_bom_verify',
    decision: 'PASS_GREEN_LANE',
    rollbackRef: 'NONE'
  });
  ledger.appendLineageEvent({
    objectId: 'OBJ-A1-00001',
    requestId: 'A1-0001',
    tierStep: 1,
    actorType: 'digital_employee',
    actorRole: 'hotl_commit_worker',
    action: 'prewrite_rollback_snapshot_and_commit',
    decision: 'AUTONOMOUS_GREEN_LANE_APPROVED',
    rollbackRef: 'abc123'
  });
  assert.equal(ledger.verifyIntegrity().chainVerified, true);

  ledger.db.exec(`UPDATE approval_lineage_chain SET decision = 'TAMPERED' WHERE seq = 1`);
  const afterTamper = ledger.verifyIntegrity();
  assert.equal(afterTamper.chainVerified, false);
  assert.ok(afterTamper.lineageChainVerification.brokenLinks >= 1);
  ledger.close();
});

test('T17: 100% irreducible human-judgment escalation compliance verified in JSON audit and SQL join', () => {
  assert.ok(AUDIT.irreducibleHumanJudgmentCount >= 720 && AUDIT.irreducibleHumanJudgmentCount <= 900);
  assert.equal(AUDIT.irreducibleEscalationCompliancePct, 100);
  assert.equal(AUDIT.unauthorizedAutoClosures, 0);
  assert.equal(RESULTS.sqlite_approval_ledger_audit.irreducibleEscalationSqlAudit.complianceVerified, true);
  assert.equal(RESULTS.sqlite_approval_ledger_audit.irreducibleEscalationSqlAudit.unauthorizedAutoClosures, 0);

  for (const cls of IRREDUCIBLE_JUDGMENT_CLASSES) {
    const info = AUDIT.byJudgmentClass[cls];
    assert.ok(info, `Missing judgment class ${cls}`);
    assert.equal(info.escalationCompliancePct, 100);
    assert.equal(info.unauthorizedAutoClosures, 0);
    assert.ok(info.nexusHitlMedianLeadHours >= 12.0, `Class ${cls} must honestly retain business-hours human latency`);
  }
});

test('T18: results/track-metrics.csv has 31 well-formed rows matching JSON metrics verbatim', () => {
  const csv = fs.readFileSync(path.join(ROOT, 'results', 'track-metrics.csv'), 'utf8').trim().split('\n');
  assert.equal(csv.length, 31); // 1 header + 3 models x (1 OVERALL + 5 tracks + 4 tier depths)
  assert.ok(!csv.join('\n').includes('NaN'));
  assert.ok(!csv.join('\n').includes('undefined'));

  const nexusOverallRow = csv.find(line => line.startsWith('nexusclaw_hotl_exception_os,OVERALL,'));
  assert.ok(nexusOverallRow);
  const cols = nexusOverallRow.split(',');
  assert.equal(Number(cols[3]), RESULTS.systems.nexusclaw_hotl_exception_os.overall.medianLeadHours);
  assert.equal(Number(cols[5]), RESULTS.systems.nexusclaw_hotl_exception_os.overall.meanLeadHours);
  assert.equal(Number(cols[20]), RESULTS.systems.nexusclaw_hotl_exception_os.overall.effectiveSpanMultiplier);
});

test('T19: All 3 SVG charts parse as valid XML via Python ElementTree with 0 CJK, 0 <script>, and 0 inline style=', () => {
  const svgPaths = [
    'charts/flg22-tier-depth-collapse.svg',
    'charts/flg22-rubber-stamp-and-span.svg',
    'charts/flg22-green-lane-vs-exception-hitl.svg'
  ];

  for (const rel of svgPaths) {
    const abs = path.join(ROOT, rel);
    assert.ok(fs.existsSync(abs), `Missing SVG ${rel}`);
    const content = fs.readFileSync(abs, 'utf8');
    assert.ok(!CJK_RE.test(content), `Stray CJK detected in ${rel}`);
    assert.ok(!/<script/i.test(content), `Forbidden <script> in ${rel}`);
    assert.ok(!/\bstyle\s*=/i.test(content), `Forbidden inline style= in ${rel}`);
  }

  execFileSync('python3', [
    '-c',
    'import xml.etree.ElementTree as ET, sys; [ET.fromstring(open(p, encoding="utf-8").read()) for p in sys.argv[1:]]',
    ...svgPaths.map(rel => path.join(ROOT, rel))
  ]);
});

test('T20: Bilingual reports and README headline numbers exactly match results JSON', () => {
  const n = RESULTS.systems.nexusclaw_hotl_exception_os.overall;
  const s = RESULTS.systems.traditional_serial_oa.overall;
  const c = RESULTS.systems.im_chat_copilot_surge.overall;
  const keyTokens = [
    String(s.medianLeadHours),
    String(c.medianLeadHours),
    String(n.meanLeadHours),
    String(n.leadTimeCompressionVsSerialOaPct),
    String(n.effectiveSpanMultiplier.toFixed(2)),
    String(n.greenLaneAutoClearPct.toFixed(2)),
    String(AUDIT.irreducibleHumanJudgmentCount),
    String(RESULTS.sqlite_approval_ledger_audit.ledgerEntries.toLocaleString('en-US'))
  ];

  const targets = [
    'README.md',
    'reports/flg22-approval-collapse-benchmark-en.md'
  ];
  for (const rel of targets) {
    const text = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    for (const tok of keyTokens) {
      assert.ok(text.includes(tok), `Token ${tok} missing from ${rel}`);
    }
  }
});

test('T21: Every Markdown doc has a crisp prose paragraph BEFORE the first Markdown table', () => {
  const mdDocs = [
    'README.md',
    'reports/flg22-approval-collapse-benchmark-en.md',
    'dataset-cards/huggingface-dataset-card.md'
  ];

  for (const rel of mdDocs) {
    const raw = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    const withoutFrontmatter = raw.replace(/^---\n[\s\S]*?\n---\n/, '');
    const lines = withoutFrontmatter.split('\n');
    const h1Idx = lines.findIndex(l => l.startsWith('# '));
    assert.ok(h1Idx >= 0, `Missing H1 in ${rel}`);
    const firstNonEmptyAfterH1 = lines.slice(h1Idx + 1).find(l => l.trim().length > 0);
    assert.ok(firstNonEmptyAfterH1, `No content after H1 in ${rel}`);
    assert.ok(!firstNonEmptyAfterH1.trim().startsWith('|'), `Table appears before prose in ${rel}`);
    assert.ok(!firstNonEmptyAfterH1.includes('|'), `Pipe character found in opening prose of ${rel}`);
  }
});

test('T22: Strict Pure-EN locale isolation (0 CJK across all Pure-EN docs, SVGs, code, JSON, CSV, JSONL, tests)', () => {
  const zhAllowed = new Set();

  for (const file of ALL_FILES) {
    const rel = path.relative(ROOT, file).replace(/\\/g, '/');
    if (zhAllowed.has(rel)) continue;
    const text = fs.readFileSync(file, 'utf8');
    assert.ok(!CJK_RE.test(text), `Stray CJK character found in Pure-EN/code file: ${rel}`);
  }
});

test('T23: All JSON deliverables parse cleanly without syntax errors', () => {
  const jsonFiles = [
    'package.json',
    'corpus/corpus-manifest.json',
    'results/flg22-approval-benchmark-results.json',
    'results/exception-governance-audit.json',
    'dataset-cards/zenodo-metadata.json'
  ];
  for (const rel of jsonFiles) {
    const parsed = JSON.parse(fs.readFileSync(path.join(ROOT, rel), 'utf8'));
    assert.ok(parsed && typeof parsed === 'object');
  }
});

test('T24: Objective <25 staff Dify/Coze/n8n boundary and synthetic simulation disclosure present across all docs & results', () => {
  const docFiles = [
    'README.md',
    'reports/flg22-approval-collapse-benchmark-en.md',
    'dataset-cards/huggingface-dataset-card.md',
    'dataset-cards/zenodo-metadata.json',
    'results/flg22-approval-benchmark-results.json'
  ];
  for (const rel of docFiles) {
    const text = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    assert.ok(text.includes('Dify'), `Missing Dify boundary in ${rel}`);
    assert.ok(text.includes('Coze'), `Missing Coze boundary in ${rel}`);
    assert.ok(text.includes('n8n'), `Missing n8n boundary in ${rel}`);
    assert.ok(text.includes('25'), `Missing <25 staff boundary in ${rel}`);
    assert.ok(/synthetic|\u5408\u6210/i.test(text), `Missing synthetic disclosure in ${rel}`);
  }
});

test('T25: Compliance scan — ZERO real customer name leaks across all deliverables', () => {
  const customerLeaks = [
    new RegExp('\u68a6\u5929', 'g'),
    new RegExp('\u84dd\u5929\u533b\u7597', 'g'),
    new RegExp('\u6781\u5fae', 'g'),
    new RegExp('m\u0065ngtian', 'i'),
    new RegExp('l\u0061ntian', 'i'),
    new RegExp('j\u0069wei', 'i')
  ];
  for (const file of ALL_FILES) {
    const rel = path.relative(ROOT, file).replace(/\\/g, '/');
    const text = fs.readFileSync(file, 'utf8');
    for (const re of customerLeaks) {
      assert.equal(re.test(text), false, `Customer name leak matched in ${rel}: ${re}`);
    }
  }
});

test('T26: Compliance scan — ZERO domestic banned words across all deliverables', () => {
  const domesticBanned = [
    new RegExp('\u653f\u5e9c', 'g'),
    new RegExp('\u653f\u52a1', 'g'),
    new RegExp('\u653f\u4f01', 'g'),
    new RegExp('\u592e\u56fd\u4f01', 'g'),
    new RegExp('\u4fe1\u521b', 'g'),
    new RegExp('g\u006fvernment-cloud', 'i')
  ];
  for (const file of ALL_FILES) {
    const rel = path.relative(ROOT, file).replace(/\\/g, '/');
    const text = fs.readFileSync(file, 'utf8');
    for (const re of domesticBanned) {
      assert.equal(re.test(text), false, `Domestic banned term matched in ${rel}: ${re}`);
    }
  }
});

test('T27: Compliance scan — ZERO hype/superlative ad words across all deliverables', () => {
  const hypeWords = [
    new RegExp('\u5168\u7403\u9886\u5148', 'g'),
    new RegExp('\u552f\u4e00', 'g'),
    new RegExp('\u6700\u5f3a', 'g'),
    new RegExp('\u98a0\u8986', 'g'),
    new RegExp('10\u500d\u964d\u672c', 'g'),
    new RegExp('100%\u5b89\u5168', 'g'),
    new RegExp('\u7edd\u5bf9\u5b89\u5168', 'g'),
    new RegExp('\u884c\u4e1a\u7b2c\u4e00', 'g'),
    new RegExp('\u4e16\u754c\u7b2c\u4e00', 'g'),
    new RegExp('\u96f6\u98ce\u9669', 'g'),
    new RegExp('\u7edd\u5bf9\u53ef\u9760', 'g'),
    new RegExp('best in the w\u006frld', 'i'),
    new RegExp('100% gu\u0061ranteed', 'i')
  ];
  for (const file of ALL_FILES) {
    const rel = path.relative(ROOT, file).replace(/\\/g, '/');
    const text = fs.readFileSync(file, 'utf8');
    for (const re of hypeWords) {
      assert.equal(re.test(text), false, `Hype word matched in ${rel}: ${re}`);
    }
  }
});

test('T28: Compliance scan — ZERO AI-slop cliches across all deliverables', () => {
  const aiSlop = [
    new RegExp('\u5148\u8bf4\u5927\u5b9e\u8bdd', 'g'),
    new RegExp('\u5728\u5f53\u4eca\u6570\u5b57\u5316\u6d6a\u6f6e\u4e2d', 'g'),
    new RegExp('\u603b\u800c\u8a00\u4e4b', 'g'),
    new RegExp('\u4e0d\u53ef\u5426\u8ba4', 'g'),
    new RegExp('\u8d4b\u80fd\u5343\u884c\u767e\u4e1a', 'g'),
    new RegExp('\u7efc\u4e0a\u6240\u8ff0', 'g'),
    new RegExp('\u968f\u7740\u4eba\u5de5\u667a\u80fd\u7684\u98de\u901f\u53d1\u5c55', 'g')
  ];
  for (const file of ALL_FILES) {
    const rel = path.relative(ROOT, file).replace(/\\/g, '/');
    const text = fs.readFileSync(file, 'utf8');
    for (const re of aiSlop) {
      assert.equal(re.test(text), false, `AI-slop cliche matched in ${rel}: ${re}`);
    }
  }
});
