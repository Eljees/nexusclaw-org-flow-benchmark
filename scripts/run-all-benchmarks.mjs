#!/usr/bin/env node
/**
 * Unified Runner for NexusClaw Organizational Flow Benchmark Suite
 * Runs FLG-21, FLG-22, and FLG-23 deterministically end-to-end with zero external dependencies.
 */

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

const SUITES = [
  {
    id: 'flg21',
    label: 'FLG-21',
    name: 'FLG-21 Workflow Latency & Human Bottleneck',
    dir: path.join(ROOT, 'benchmarks', 'flg21-workflow-latency'),
    genScript: 'scripts/generate-org-workflows.mjs',
    runScript: 'scripts/run-org-benchmark.mjs',
    chartScript: 'scripts/generate-charts.mjs',
    testFile: 'test/org-benchmark.test.mjs',
    corpusFile: 'corpus/org-workflows-5000.jsonl',
    resultsFile: 'results/flg21-org-benchmark-results.json',
    expectedCorpusSha256: '34303488f6001c61eb1332066ee5abdfd1c9d98c9871e15367101eef9857d08b',
    verifyHeadline(res) {
      const n = res.systems.nexusclaw_ai_native_org_os.overall;
      assert.equal(res.totalSimulationsExecuted, 15000);
      assert.equal(n.medianCycleHours, 1.46);
      assert.equal(n.cycleCompressionVsHumanRelayX, 97.41);
      assert.equal(n.meanCycleHours, 5.08);
      assert.equal(n.effectiveSpanMultiplier, 4);
      assert.equal(res.copilot_paradox_diagnostic.paradoxEmpiricallyConfirmed, true);
      assert.equal(res.sqlite_object_ledger_audit.lineageChainVerification.verified, true);
      assert.equal(
        res.sqlite_object_ledger_audit.lineageChainVerification.finalRootHash,
        'be1db26dd1e5f9d7c48ce22d793b6ec9b62bdf0bcb95fe3bfb2c594d6c8a1b77'
      );
    }
  },
  {
    id: 'flg22',
    label: 'FLG-22',
    name: 'FLG-22 Multi-Tier Approval Collapse & Manager Span',
    dir: path.join(ROOT, 'benchmarks', 'flg22-approval-collapse'),
    genScript: 'scripts/generate-requests.mjs',
    runScript: 'scripts/run-flg22-benchmark.mjs',
    chartScript: 'scripts/generate-charts.mjs',
    testFile: 'test/flg22-benchmark.test.mjs',
    corpusFile: 'corpus/approval-requests-6000.jsonl',
    resultsFile: 'results/flg22-approval-benchmark-results.json',
    expectedCorpusSha256: '9a51aca32e6ee4acac8dd7b2beb11c36cf5afbea12f1f02a5527bd55636c2273',
    verifyHeadline(res) {
      const n = res.systems.nexusclaw_hotl_exception_os.overall;
      assert.equal(res.totalSimulationsExecuted, 18000);
      assert.equal(n.medianLeadHours, 0.16);
      assert.equal(n.meanLeadHours, 3.25);
      assert.equal(n.leadTimeCompressionVsSerialOaPct, 96.56);
      assert.equal(n.effectiveSpanMultiplier, 3.8);
      assert.equal(n.greenLaneAutoClearPct, 85.6);
      assert.equal(res.copilot_surge_congestion_diagnostic.congestionParadoxConfirmed, true);
      assert.equal(res.sqlite_approval_ledger_audit.chainVerified, true);
      assert.equal(
        res.sqlite_approval_ledger_audit.lineageChainVerification.finalRootHash,
        '21b712f24e44104e2c6d9c9158cd854523af42697b37f1f11b6576d563ce95bf'
      );
    }
  },
  {
    id: 'flg23',
    label: 'FLG-23',
    name: 'FLG-23 Organizational Memory Decay & Turnover Continuity',
    dir: path.join(ROOT, 'benchmarks', 'flg23-memory-decay'),
    genScript: 'scripts/generate-lifecycles.mjs',
    runScript: 'scripts/run-flg23-benchmark.mjs',
    chartScript: 'scripts/generate-charts.mjs',
    testFile: 'test/flg23-benchmark.test.mjs',
    corpusFile: 'corpus/org-lifecycles-4800.jsonl',
    resultsFile: 'results/flg23-memory-benchmark-results.json',
    expectedCorpusSha256: 'f005deedcc16650ea21e36d5b21e1e4d77ad6913012279417b472e4813207dd9',
    verifyHeadline(res) {
      const n = res.architectures.nexusclaw_72_object_spine.overall;
      assert.equal(res.totalSimulationsExecuted, 14400);
      assert.equal(n.retainedContextFidelity36mPct, 95.17);
      assert.equal(n.handoverStallHoursPerTurnoverEvent, 3.18);
      assert.equal(n.newHireRampToFullProductivityDays, 7.89);
      assert.equal(n.manualLoggingHoursSavedVsCrmPerRepYear, 217.48);
      assert.equal(res.sqlite_memory_ledger_audit.lineageChainVerification.verified, true);
      assert.equal(
        res.sqlite_memory_ledger_audit.lineageChainVerification.finalRootHash,
        '10b3e41a595c20d84e933e44e00f1cc2039dbfab65f26e5851f4ef4fde3a7378'
      );
    }
  }
];

function runNode(cwd, args) {
  execFileSync(process.execPath, args, { cwd, stdio: 'inherit' });
}

function parseArgs(argv) {
  const opts = { generateOnly: false, testOnly: false, only: null };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--generate-only') opts.generateOnly = true;
    else if (a === '--test-only') opts.testOnly = true;
    else if (a === '--only' && argv[i + 1]) {
      opts.only = argv[++i].toLowerCase();
    }
  }
  return opts;
}

function main() {
  const opts = parseArgs(process.argv.slice(2));
  const selected = opts.only ? SUITES.filter((s) => s.id === opts.only) : SUITES;
  if (selected.length === 0) {
    throw new Error(`Unknown benchmark selector '${opts.only}'. Use flg21, flg22, or flg23.`);
  }

  for (const suite of selected) {
    const corpusAbs = path.join(suite.dir, suite.corpusFile);
    if (opts.testOnly) {
      if (!fs.existsSync(corpusAbs)) {
        console.log(`[${suite.label}] Materializing deterministic corpus before tests...`);
        runNode(suite.dir, [suite.genScript]);
      }
      runNode(suite.dir, ['--test', suite.testFile]);
      continue;
    }

    console.log(`\n=== Running ${suite.name} ===`);
    runNode(suite.dir, [suite.genScript]);
    const manifest = JSON.parse(fs.readFileSync(path.join(suite.dir, 'corpus', 'corpus-manifest.json'), 'utf8'));
    assert.equal(manifest.corpusSha256, suite.expectedCorpusSha256, `${suite.id} corpus SHA-256 drift detected`);

    if (opts.generateOnly) continue;

    runNode(suite.dir, [suite.runScript]);
    runNode(suite.dir, [suite.chartScript]);

    const results = JSON.parse(fs.readFileSync(path.join(suite.dir, suite.resultsFile), 'utf8'));
    suite.verifyHeadline(results);
    console.log(`[${suite.label}] Verified exact deterministic headline metrics and SHA-256 lineage root.`);

    runNode(suite.dir, ['--test', suite.testFile]);
  }

  if (!opts.generateOnly && !opts.only) {
    console.log('\n=== Running Root Unified Verification Suite ===');
    runNode(ROOT, ['--test', 'test/unified-benchmarks.test.mjs']);
  }

  console.log('\n[OK] NexusClaw Organizational Flow Benchmark Suite completed cleanly.');
}

main();
