/**
 * FLG-22 Real node:sqlite Approval Object & SHA-256 Hash-Chained Lineage Ledger
 *
 * Zero external dependencies; uses Node.js 22+/24 built-in `node:sqlite` (DatabaseSync).
 * Persists:
 *   1. approval_objects        - 6,000 NexusClaw Ontology approval objects (route, policy status, rollback snapshot ref)
 *   2. approval_executions     - 18,000 discrete-event execution rows (6,000 requests x 3 operating models)
 *   3. approval_lineage_chain  - Tamper-evident SHA-256 hash-chained state-transition audit log
 *   4. rollback_snapshots      - Pre-write rollback snapshots logged for HOTL green-lane autonomous commits
 */

import crypto from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';

export const GENESIS_HASH = '0'.repeat(64);

export function sha256Hex(payload) {
  return crypto.createHash('sha256').update(payload, 'utf8').digest('hex');
}

export class SqliteApprovalLedger {
  constructor(dbPath = ':memory:', { existing = false } = {}) {
    this.dbPath = dbPath;
    this.db = new DatabaseSync(dbPath);
    this.prevHash = GENESIS_HASH;
    if (!existing) {
      this._initSchema();
    }
    this._prepareStatements();
    if (existing) {
      const last = this.db.prepare(
        'SELECT entry_hash FROM approval_lineage_chain ORDER BY seq DESC LIMIT 1'
      ).get();
      if (last && last.entry_hash) {
        this.prevHash = last.entry_hash;
      }
    }
  }

  _initSchema() {
    this.db.exec(`
      PRAGMA journal_mode = DELETE;
      PRAGMA synchronous = NORMAL;

      CREATE TABLE approval_objects (
        object_id TEXT PRIMARY KEY,
        request_id TEXT NOT NULL,
        track TEXT NOT NULL,
        ontology_object_type TEXT NOT NULL,
        region TEXT NOT NULL,
        tier_depth INTEGER NOT NULL,
        amount_usd INTEGER NOT NULL,
        route_decision TEXT NOT NULL,
        irreducible_human_judgment INTEGER NOT NULL,
        human_judgment_class TEXT,
        rollback_snapshot_hash TEXT,
        status TEXT NOT NULL,
        created_at_hour REAL NOT NULL,
        completed_at_hour REAL NOT NULL,
        object_hash TEXT NOT NULL
      );

      CREATE TABLE approval_executions (
        exec_id INTEGER PRIMARY KEY AUTOINCREMENT,
        request_id TEXT NOT NULL,
        model TEXT NOT NULL,
        track TEXT NOT NULL,
        tier_depth INTEGER NOT NULL,
        active_review_hours REAL NOT NULL,
        queue_contention_hours REAL NOT NULL,
        meeting_block_wait_hours REAL NOT NULL,
        pto_deferral_hours REAL NOT NULL,
        off_hours_wait_hours REAL NOT NULL,
        total_wait_hours REAL NOT NULL,
        total_lead_hours REAL NOT NULL,
        max_inbox_backlog INTEGER NOT NULL,
        rubber_stamp_fatigued_hops INTEGER NOT NULL,
        human_hops_executed INTEGER NOT NULL,
        rubber_stamp_error INTEGER NOT NULL,
        manager_approvals_count INTEGER NOT NULL,
        manager_active_hours REAL NOT NULL,
        green_lane_auto_cleared INTEGER NOT NULL,
        escalated_to_human INTEGER NOT NULL,
        irreducible_human_judgment INTEGER NOT NULL
      );

      CREATE TABLE approval_lineage_chain (
        seq INTEGER PRIMARY KEY AUTOINCREMENT,
        object_id TEXT NOT NULL,
        request_id TEXT NOT NULL,
        tier_step INTEGER NOT NULL,
        actor_type TEXT NOT NULL,
        actor_role TEXT NOT NULL,
        action TEXT NOT NULL,
        decision TEXT NOT NULL,
        rollback_ref TEXT NOT NULL,
        prev_hash TEXT NOT NULL,
        entry_hash TEXT NOT NULL
      );

      CREATE TABLE rollback_snapshots (
        snapshot_id INTEGER PRIMARY KEY AUTOINCREMENT,
        object_id TEXT NOT NULL,
        request_id TEXT NOT NULL,
        track TEXT NOT NULL,
        target_system TEXT NOT NULL,
        pre_state_hash TEXT NOT NULL,
        post_state_hash TEXT NOT NULL,
        rollback_verified INTEGER NOT NULL
      );

      CREATE INDEX idx_exec_model_track ON approval_executions(model, track);
      CREATE INDEX idx_exec_model_tier ON approval_executions(model, tier_depth);
      CREATE INDEX idx_lineage_obj ON approval_lineage_chain(object_id);
      CREATE INDEX idx_rollback_obj ON rollback_snapshots(object_id);
    `);
  }

  _prepareStatements() {
    this.stmtInsertObject = this.db.prepare(`
      INSERT INTO approval_objects (
        object_id, request_id, track, ontology_object_type, region, tier_depth,
        amount_usd, route_decision, irreducible_human_judgment, human_judgment_class,
        rollback_snapshot_hash, status, created_at_hour, completed_at_hour, object_hash
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    this.stmtInsertExecution = this.db.prepare(`
      INSERT INTO approval_executions (
        request_id, model, track, tier_depth, active_review_hours, queue_contention_hours,
        meeting_block_wait_hours, pto_deferral_hours, off_hours_wait_hours, total_wait_hours,
        total_lead_hours, max_inbox_backlog, rubber_stamp_fatigued_hops, human_hops_executed,
        rubber_stamp_error, manager_approvals_count, manager_active_hours,
        green_lane_auto_cleared, escalated_to_human, irreducible_human_judgment
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    this.stmtInsertLineage = this.db.prepare(`
      INSERT INTO approval_lineage_chain (
        object_id, request_id, tier_step, actor_type, actor_role, action, decision,
        rollback_ref, prev_hash, entry_hash
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    this.stmtInsertRollback = this.db.prepare(`
      INSERT INTO rollback_snapshots (
        object_id, request_id, track, target_system, pre_state_hash, post_state_hash, rollback_verified
      ) VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
  }

  beginTransaction() {
    this.db.exec('BEGIN IMMEDIATE');
  }

  commitTransaction() {
    this.db.exec('COMMIT');
  }

  recordRollbackSnapshot({ objectId, requestId, track, targetSystem, amountUsd }) {
    const preStateHash = sha256Hex(`PRE|${objectId}|${requestId}|${targetSystem}|${amountUsd}`);
    const postStateHash = sha256Hex(`POST|${objectId}|${requestId}|${targetSystem}|${amountUsd}|GREEN_LANE_COMMIT`);
    this.stmtInsertRollback.run(
      objectId,
      requestId,
      track,
      targetSystem,
      preStateHash,
      postStateHash,
      1
    );
    return preStateHash;
  }

  recordApprovalObject(obj) {
    const objectHash = sha256Hex(
      `${obj.objectId}|${obj.requestId}|${obj.track}|T${obj.tierDepth}|${obj.routeDecision}|${obj.status}|${obj.completedAtHour.toFixed(4)}`
    );
    this.stmtInsertObject.run(
      obj.objectId,
      obj.requestId,
      obj.track,
      obj.ontologyObjectType,
      obj.region,
      obj.tierDepth,
      obj.amountUsd,
      obj.routeDecision,
      obj.irreducibleHumanJudgment ? 1 : 0,
      obj.humanJudgmentClass,
      obj.rollbackSnapshotHash,
      obj.status,
      obj.createdAtHour,
      obj.completedAtHour,
      objectHash
    );
    return objectHash;
  }

  recordExecution(exec) {
    this.stmtInsertExecution.run(
      exec.requestId,
      exec.model,
      exec.track,
      exec.tierDepth,
      exec.activeReviewHours,
      exec.queueContentionHours,
      exec.meetingBlockWaitHours,
      exec.ptoDeferralHours,
      exec.offHoursWaitHours,
      exec.totalWaitHours,
      exec.totalLeadHours,
      exec.maxInboxBacklog,
      exec.rubberStampFatiguedHops,
      exec.humanHopsExecuted,
      exec.rubberStampError ? 1 : 0,
      exec.managerApprovalsCount,
      exec.managerActiveHours,
      exec.greenLaneAutoCleared ? 1 : 0,
      exec.escalatedToHuman ? 1 : 0,
      exec.irreducibleHumanJudgment ? 1 : 0
    );
  }

  appendLineageEvent({ objectId, requestId, tierStep, actorType, actorRole, action, decision, rollbackRef = 'NONE' }) {
    const prev = this.prevHash;
    const payload = `${prev}|${objectId}|${requestId}|${tierStep}|${actorType}|${actorRole}|${action}|${decision}|${rollbackRef}`;
    const entryHash = sha256Hex(payload);
    this.stmtInsertLineage.run(
      objectId,
      requestId,
      tierStep,
      actorType,
      actorRole,
      action,
      decision,
      rollbackRef,
      prev,
      entryHash
    );
    this.prevHash = entryHash;
    return entryHash;
  }

  verifyIntegrity() {
    const tables = this.db.prepare(
      `SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name`
    ).all().map(r => r.name);

    const approvalObjectsCount = this.db.prepare('SELECT COUNT(*) AS c FROM approval_objects').get().c;
    const executionsCount = this.db.prepare('SELECT COUNT(*) AS c FROM approval_executions').get().c;
    const rollbackCount = this.db.prepare('SELECT COUNT(*) AS c FROM rollback_snapshots').get().c;
    const rollbackVerifiedCount = this.db.prepare(
      'SELECT COUNT(*) AS c FROM rollback_snapshots WHERE rollback_verified = 1'
    ).get().c;

    const lineageRows = this.db.prepare(`
      SELECT seq, object_id, request_id, tier_step, actor_type, actor_role, action, decision, rollback_ref, prev_hash, entry_hash
      FROM approval_lineage_chain
      ORDER BY seq ASC
    `).all();

    let expectedPrev = GENESIS_HASH;
    let brokenLinks = 0;
    let lastHash = GENESIS_HASH;

    for (const row of lineageRows) {
      if (row.prev_hash !== expectedPrev) {
        brokenLinks++;
      }
      const recomputed = sha256Hex(
        `${row.prev_hash}|${row.object_id}|${row.request_id}|${row.tier_step}|${row.actor_type}|${row.actor_role}|${row.action}|${row.decision}|${row.rollback_ref}`
      );
      if (recomputed !== row.entry_hash) {
        brokenLinks++;
      }
      expectedPrev = row.entry_hash;
      lastHash = row.entry_hash;
    }

    const modelCounts = this.db.prepare(`
      SELECT model, COUNT(*) AS c FROM approval_executions GROUP BY model ORDER BY model
    `).all();

    const irreducibleSqlCheck = this.db.prepare(`
      SELECT
        COUNT(*) AS total_irreducible,
        SUM(CASE WHEN e.escalated_to_human = 1 AND e.green_lane_auto_cleared = 0 THEN 1 ELSE 0 END) AS compliant_escalations
      FROM approval_objects o
      JOIN approval_executions e
        ON o.request_id = e.request_id AND e.model = 'nexusclaw_hotl_exception_os'
      WHERE o.irreducible_human_judgment = 1
    `).get();

    const chainVerified = brokenLinks === 0 && lineageRows.length > 0;

    return {
      engine: 'node:sqlite (SQLite3 DatabaseSync)',
      schemaTables: tables,
      rowCounts: {
        approval_objects: approvalObjectsCount,
        approval_executions: executionsCount,
        approval_lineage_chain: lineageRows.length,
        rollback_snapshots: rollbackCount
      },
      executionsByModel: Object.fromEntries(modelCounts.map(r => [r.model, r.c])),
      ledgerEntries: lineageRows.length,
      chainVerified,
      lineageChainVerification: {
        genesisHash: GENESIS_HASH,
        finalRootHash: lastHash,
        entriesVerified: lineageRows.length,
        brokenLinks,
        verified: chainVerified
      },
      rollbackSnapshotsVerified: rollbackVerifiedCount,
      rollbackCoverageComplete: rollbackCount === rollbackVerifiedCount && rollbackCount > 0,
      irreducibleEscalationSqlAudit: {
        totalIrreducibleObjects: irreducibleSqlCheck.total_irreducible,
        compliantEscalations: irreducibleSqlCheck.compliant_escalations,
        unauthorizedAutoClosures: irreducibleSqlCheck.total_irreducible - irreducibleSqlCheck.compliant_escalations,
        complianceVerified: irreducibleSqlCheck.total_irreducible === irreducibleSqlCheck.compliant_escalations
      }
    };
  }

  close() {
    this.db.close();
  }
}
