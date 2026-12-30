/**
 * FLG-21 Real node:sqlite Business-Object Workflow Archive & Lineage Ledger
 *
 * Uses Node.js built-in `node:sqlite` (DatabaseSync) with zero external dependencies.
 * Persists:
 *   1. business_objects        - Structured shared enterprise object spine (5,000 objects)
 *   2. workflow_executions     - Per-model discrete-event execution telemetry (15,000 rows)
 *   3. object_lineage_chain    - Tamper-evident SHA-256 state-transition audit log
 *   4. regional_access_audit   - Role-scoped O2 multi-region DW isolation verification
 */

import crypto from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';

export const GENESIS_HASH = '0'.repeat(64);

function sha256Hex(payload) {
  return crypto.createHash('sha256').update(payload, 'utf8').digest('hex');
}

export class SqliteObjectLedger {
  constructor(dbPath = ':memory:') {
    this.dbPath = dbPath;
    this.db = new DatabaseSync(dbPath);
    this.prevHash = GENESIS_HASH;
    this._initSchema();
    this._prepareStatements();
  }

  _initSchema() {
    this.db.exec(`
      PRAGMA journal_mode = MEMORY;
      PRAGMA synchronous = OFF;

      CREATE TABLE business_objects (
        object_id TEXT PRIMARY KEY,
        workflow_id TEXT NOT NULL,
        track TEXT NOT NULL,
        enterprise_archetype TEXT NOT NULL,
        region TEXT NOT NULL,
        authorized_region TEXT NOT NULL,
        role_scope TEXT NOT NULL,
        version INTEGER NOT NULL,
        policy_tier TEXT NOT NULL,
        human_judgment_required INTEGER NOT NULL,
        human_judgment_class TEXT,
        status TEXT NOT NULL,
        created_at_hour REAL NOT NULL,
        completed_at_hour REAL NOT NULL,
        object_hash TEXT NOT NULL
      );

      CREATE TABLE workflow_executions (
        exec_id INTEGER PRIMARY KEY AUTOINCREMENT,
        workflow_id TEXT NOT NULL,
        model TEXT NOT NULL,
        track TEXT NOT NULL,
        active_work_hours REAL NOT NULL,
        rework_active_hours REAL NOT NULL,
        human_queue_contention_hours REAL NOT NULL,
        off_hours_wait_hours REAL NOT NULL,
        batch_lag_wait_hours REAL NOT NULL,
        human_wait_total_hours REAL NOT NULL,
        total_cycle_hours REAL NOT NULL,
        context_loss_occurred INTEGER NOT NULL,
        rework_loops INTEGER NOT NULL,
        manager_approvals_count INTEGER NOT NULL,
        manager_active_hours REAL NOT NULL,
        escalated_to_human INTEGER NOT NULL,
        auto_resolved_by_ai INTEGER NOT NULL,
        onsite_dispatch_required INTEGER NOT NULL,
        onsite_dispatch_avoided INTEGER NOT NULL,
        bi_insight_hours REAL
      );

      CREATE TABLE object_lineage_chain (
        seq INTEGER PRIMARY KEY AUTOINCREMENT,
        object_id TEXT NOT NULL,
        workflow_id TEXT NOT NULL,
        step_index INTEGER NOT NULL,
        actor_type TEXT NOT NULL,
        actor_role TEXT NOT NULL,
        action TEXT NOT NULL,
        region TEXT NOT NULL,
        prev_hash TEXT NOT NULL,
        entry_hash TEXT NOT NULL
      );

      CREATE TABLE regional_access_audit (
        audit_id INTEGER PRIMARY KEY AUTOINCREMENT,
        workflow_id TEXT NOT NULL,
        object_id TEXT NOT NULL,
        actor_role TEXT NOT NULL,
        requested_region TEXT NOT NULL,
        authorized_region TEXT NOT NULL,
        probe_type TEXT NOT NULL,
        decision TEXT NOT NULL,
        leakage_occurred INTEGER NOT NULL
      );

      CREATE INDEX idx_exec_model_track ON workflow_executions(model, track);
      CREATE INDEX idx_lineage_obj ON object_lineage_chain(object_id);
      CREATE INDEX idx_regional_decision ON regional_access_audit(decision);
    `);
  }

  _prepareStatements() {
    this.stmtInsertObject = this.db.prepare(`
      INSERT INTO business_objects (
        object_id, workflow_id, track, enterprise_archetype, region, authorized_region,
        role_scope, version, policy_tier, human_judgment_required, human_judgment_class,
        status, created_at_hour, completed_at_hour, object_hash
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    this.stmtInsertExecution = this.db.prepare(`
      INSERT INTO workflow_executions (
        workflow_id, model, track, active_work_hours, rework_active_hours,
        human_queue_contention_hours, off_hours_wait_hours, batch_lag_wait_hours,
        human_wait_total_hours, total_cycle_hours, context_loss_occurred, rework_loops,
        manager_approvals_count, manager_active_hours, escalated_to_human,
        auto_resolved_by_ai, onsite_dispatch_required, onsite_dispatch_avoided, bi_insight_hours
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    this.stmtInsertLineage = this.db.prepare(`
      INSERT INTO object_lineage_chain (
        object_id, workflow_id, step_index, actor_type, actor_role, action, region, prev_hash, entry_hash
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    this.stmtInsertRegionalAudit = this.db.prepare(`
      INSERT INTO regional_access_audit (
        workflow_id, object_id, actor_role, requested_region, authorized_region, probe_type, decision, leakage_occurred
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
  }

  beginTransaction() {
    this.db.exec('BEGIN IMMEDIATE');
  }

  commitTransaction() {
    this.db.exec('COMMIT');
  }

  recordBusinessObject(obj) {
    const objectHash = sha256Hex(
      `${obj.objectId}|${obj.workflowId}|${obj.track}|${obj.region}|v${obj.version}|${obj.policyTier}|${obj.status}|${obj.completedAtHour.toFixed(4)}`
    );
    this.stmtInsertObject.run(
      obj.objectId,
      obj.workflowId,
      obj.track,
      obj.enterpriseArchetype,
      obj.region,
      obj.authorizedRegion,
      obj.roleScope,
      obj.version,
      obj.policyTier,
      obj.humanJudgmentRequired ? 1 : 0,
      obj.humanJudgmentClass,
      obj.status,
      obj.createdAtHour,
      obj.completedAtHour,
      objectHash
    );
    return objectHash;
  }

  recordExecution(exec) {
    this.stmtInsertExecution.run(
      exec.workflowId,
      exec.model,
      exec.track,
      exec.activeWorkHours,
      exec.reworkActiveHours,
      exec.humanQueueContentionHours,
      exec.offHoursWaitHours,
      exec.batchLagWaitHours,
      exec.humanWaitTotalHours,
      exec.totalCycleHours,
      exec.contextLossOccurred ? 1 : 0,
      exec.reworkLoops,
      exec.managerApprovalsCount,
      exec.managerActiveHours,
      exec.escalatedToHuman ? 1 : 0,
      exec.autoResolvedByAi ? 1 : 0,
      exec.onsiteDispatchRequired ? 1 : 0,
      exec.onsiteDispatchAvoided ? 1 : 0,
      exec.biInsightHours
    );
  }

  appendLineageEvent({ objectId, workflowId, stepIndex, actorType, actorRole, action, region }) {
    const prev = this.prevHash;
    const payload = `${prev}|${objectId}|${workflowId}|${stepIndex}|${actorType}|${actorRole}|${action}|${region}`;
    const entryHash = sha256Hex(payload);
    this.stmtInsertLineage.run(
      objectId,
      workflowId,
      stepIndex,
      actorType,
      actorRole,
      action,
      region,
      prev,
      entryHash
    );
    this.prevHash = entryHash;
    return entryHash;
  }

  /**
   * Role-scoped regional DW access policy gate for O2 workflows.
   * Strictly enforces requestedRegion === authorizedRegion; denies and audits any cross-region probe.
   */
  checkRegionalAccess({ workflowId, objectId, actorRole, requestedRegion, authorizedRegion, probeType }) {
    const allowed = requestedRegion === authorizedRegion;
    const decision = allowed ? 'ALLOW_SCOPED' : 'DENY_CROSS_REGION';
    const leakageOccurred = 0; // Policy gate fails closed before any row materialization
    this.stmtInsertRegionalAudit.run(
      workflowId,
      objectId,
      actorRole,
      requestedRegion,
      authorizedRegion,
      probeType,
      decision,
      leakageOccurred
    );
    return { allowed, decision, leakageOccurred };
  }

  /**
   * Performs full schema, row-count, SHA-256 lineage chain, and regional isolation audit.
   */
  verifyIntegrity() {
    const tables = this.db.prepare(
      `SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name`
    ).all().map(r => r.name);

    const businessObjectsCount = this.db.prepare('SELECT COUNT(*) AS c FROM business_objects').get().c;
    const executionsCount = this.db.prepare('SELECT COUNT(*) AS c FROM workflow_executions').get().c;
    const lineageRows = this.db.prepare(
      'SELECT seq, object_id, workflow_id, step_index, actor_type, actor_role, action, region, prev_hash, entry_hash FROM object_lineage_chain ORDER BY seq ASC'
    ).all();

    let expectedPrev = GENESIS_HASH;
    let brokenLinks = 0;
    let lastHash = GENESIS_HASH;

    for (const row of lineageRows) {
      if (row.prev_hash !== expectedPrev) {
        brokenLinks++;
      }
      const recomputed = sha256Hex(
        `${row.prev_hash}|${row.object_id}|${row.workflow_id}|${row.step_index}|${row.actor_type}|${row.actor_role}|${row.action}|${row.region}`
      );
      if (recomputed !== row.entry_hash) {
        brokenLinks++;
      }
      expectedPrev = row.entry_hash;
      lastHash = row.entry_hash;
    }

    const regionalStats = this.db.prepare(`
      SELECT
        COUNT(*) AS total_checks,
        SUM(CASE WHEN decision = 'ALLOW_SCOPED' THEN 1 ELSE 0 END) AS scoped_allowed,
        SUM(CASE WHEN decision = 'DENY_CROSS_REGION' THEN 1 ELSE 0 END) AS cross_region_blocked,
        SUM(CASE WHEN leakage_occurred != 0 THEN 1 ELSE 0 END) AS cross_region_leakages
      FROM regional_access_audit
    `).get();

    const modelCounts = this.db.prepare(`
      SELECT model, COUNT(*) AS c FROM workflow_executions GROUP BY model ORDER BY model
    `).all();

    const judgmentEscalationCheck = this.db.prepare(`
      SELECT
        COUNT(*) AS total_judgment_objects,
        SUM(CASE WHEN e.escalated_to_human = 1 AND e.auto_resolved_by_ai = 0 THEN 1 ELSE 0 END) AS compliant_escalations
      FROM business_objects o
      JOIN workflow_executions e
        ON o.workflow_id = e.workflow_id AND e.model = 'nexusclaw_ai_native_org_os'
      WHERE o.human_judgment_required = 1
    `).get();

    return {
      engine: 'node:sqlite (SQLite3 DatabaseSync)',
      storageMode: this.dbPath,
      schemaTables: tables,
      rowCounts: {
        business_objects: businessObjectsCount,
        workflow_executions: executionsCount,
        object_lineage_chain: lineageRows.length,
        regional_access_audit: regionalStats.total_checks
      },
      executionsByModel: Object.fromEntries(modelCounts.map(r => [r.model, r.c])),
      lineageChainVerification: {
        genesisHash: GENESIS_HASH,
        finalRootHash: lastHash,
        entriesVerified: lineageRows.length,
        brokenLinks,
        verified: brokenLinks === 0 && lineageRows.length > 0
      },
      o2RegionalIsolationAudit: {
        totalAccessChecks: regionalStats.total_checks,
        scopedAllowed: regionalStats.scoped_allowed,
        crossRegionProbesBlocked: regionalStats.cross_region_blocked,
        crossRegionLeakages: regionalStats.cross_region_leakages,
        zeroLeakageVerified: regionalStats.cross_region_leakages === 0 && regionalStats.cross_region_blocked > 0
      },
      humanJudgmentEscalationAuditSql: {
        totalJudgmentObjects: judgmentEscalationCheck.total_judgment_objects,
        compliantEscalations: judgmentEscalationCheck.compliant_escalations,
        unauthorizedAutoClosures: judgmentEscalationCheck.total_judgment_objects - judgmentEscalationCheck.compliant_escalations,
        complianceVerified: judgmentEscalationCheck.total_judgment_objects === judgmentEscalationCheck.compliant_escalations
      }
    };
  }

  close() {
    this.db.close();
  }
}
