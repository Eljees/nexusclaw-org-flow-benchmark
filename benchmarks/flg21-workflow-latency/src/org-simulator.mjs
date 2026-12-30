/**
 * FLG-21 Deterministic Discrete-Event Organizational Queueing & State-Transition Engine
 *
 * Evaluates 5,000 multi-department workflows across 3 Organizational Operating Models:
 *   1. human_relay_oa_chat         (Baseline 1: Traditional Human OA + IM Chat)
 *   2. individual_copilot_silo     (Baseline 2: Standalone Personal Copilot / Dify / Coze)
 *   3. nexusclaw_ai_native_org_os  (NexusClaw Business-Object Spine + Digital Workforce + Exception-Only Governance)
 *
 * Features:
 *   - Real Mon-Fri 09:00-17:00 business-hours calendar vs 24x7 event-driven digital workers
 *   - Multi-server role resource pools via binary min-heap discrete-event scheduling
 *   - Exact additive cycle-time accounting (active + reworkActive + humanQueueContention + offHoursWait + batchLag = totalCycle)
 *   - Live node:sqlite business-object archive, SHA-256 lineage chain, and O2 regional isolation gate
 *   - 100% strict compliance with irreducible human-judgment boundaries
 */

import { createPrng, HUMAN_JUDGMENT_CLASSES, SEED, TRACKS } from '../scripts/generate-org-workflows.mjs';
import { SqliteObjectLedger } from './sqlite-object-ledger.mjs';

export const MODELS = [
  'human_relay_oa_chat',
  'individual_copilot_silo',
  'nexusclaw_ai_native_org_os'
];

/**
 * Finite human server pool capacities across the 20-business-day horizon (160 business hours/server).
 * Explicitly sized so EVERY role pool remains strictly stable (steady-state utilization rho <= 0.88)
 * under Human Relay OA+Chat, avoiding artificial unstable queue blow-up.
 */
export const ROLE_CAPACITIES = {
  showroom_guide: 10,
  space_designer: 20,
  order_auditor: 11,
  factory_scheduler: 8,
  delivery_coordinator: 5,
  after_sales_engineer: 29,
  service_supervisor: 2,
  regional_sales_rep: 7,
  data_analyst: 16,
  commercial_ops_lead: 10,
  regional_director: 3,
  territory_manager: 3,
  account_exec: 26,
  team_lead: 3,
  dept_manager: 7,
  finance_controller: 4,
  legal_counsel: 3,
  vp_commercial: 2,
  solutions_architect: 36,
  pricing_analyst: 15,
  marketing_ops: 4,
  legal_reviewer: 13,
  deal_desk_manager: 7,
  outgoing_owner: 14,
  incoming_owner: 26,
  customer_director: 3,
  bu_general_manager: 2,
  executive_sponsor: 2
};

// ============================================================================
// Business-Hours Calendar Helpers (Mon-Fri 09:00-17:00, 8h/day, 40h/week)
// ============================================================================

export function nextBusinessTime(t) {
  const weekIdx = Math.floor(t / 168);
  const rem = t - weekIdx * 168;
  const dayOfWeek = Math.floor(rem / 24);
  const hourOfDay = rem - dayOfWeek * 24;

  if (dayOfWeek < 5) {
    if (hourOfDay < 9) {
      return weekIdx * 168 + dayOfWeek * 24 + 9;
    }
    if (hourOfDay < 17) {
      return t;
    }
    if (dayOfWeek < 4) {
      return weekIdx * 168 + (dayOfWeek + 1) * 24 + 9;
    }
    return (weekIdx + 1) * 168 + 9;
  }
  return (weekIdx + 1) * 168 + 9;
}

export function addBusinessHours(startT, durationHours) {
  let cur = nextBusinessTime(startT);
  let offHoursAdded = cur - startT;
  let remaining = Math.max(0, durationHours);

  while (remaining > 1e-9) {
    const dayStart = Math.floor(cur / 24) * 24;
    const dayEnd = dayStart + 17;
    const avail = Math.max(0, dayEnd - cur);
    if (remaining <= avail + 1e-9) {
      cur += remaining;
      remaining = 0;
    } else {
      remaining -= avail;
      const nextStart = nextBusinessTime(dayEnd + 1e-5);
      offHoursAdded += (nextStart - dayEnd);
      cur = nextStart;
    }
  }
  return { finishT: cur, offHoursAdded };
}

export function businessHoursBetween(t1, t2) {
  if (t2 <= t1 + 1e-9) return 0;
  let cur = nextBusinessTime(t1);
  let total = 0;
  while (cur < t2 - 1e-9) {
    const dayStart = Math.floor(cur / 24) * 24;
    const dayEnd = dayStart + 17;
    const segEnd = Math.min(dayEnd, t2);
    if (segEnd > cur) {
      total += (segEnd - cur);
    }
    if (segEnd >= t2 - 1e-9) break;
    cur = nextBusinessTime(dayEnd + 1e-5);
  }
  return total;
}

// ============================================================================
// Binary Min-Heap for Discrete-Event Ordering
// ============================================================================

class MinHeap {
  constructor() {
    this.data = [];
  }
  get size() {
    return this.data.length;
  }
  _less(a, b) {
    if (a.time !== b.time) return a.time < b.time;
    if (a.workflowNumericId !== b.workflowNumericId) return a.workflowNumericId < b.workflowNumericId;
    return a.seq < b.seq;
  }
  push(item) {
    this.data.push(item);
    let idx = this.data.length - 1;
    while (idx > 0) {
      const parent = (idx - 1) >> 1;
      if (this._less(this.data[idx], this.data[parent])) {
        const tmp = this.data[idx];
        this.data[idx] = this.data[parent];
        this.data[parent] = tmp;
        idx = parent;
      } else {
        break;
      }
    }
  }
  pop() {
    if (this.data.length === 0) return null;
    const top = this.data[0];
    const last = this.data.pop();
    if (this.data.length > 0) {
      this.data[0] = last;
      let idx = 0;
      const n = this.data.length;
      while (true) {
        let smallest = idx;
        const left = (idx << 1) + 1;
        const right = left + 1;
        if (left < n && this._less(this.data[left], this.data[smallest])) smallest = left;
        if (right < n && this._less(this.data[right], this.data[smallest])) smallest = right;
        if (smallest !== idx) {
          const tmp = this.data[idx];
          this.data[idx] = this.data[smallest];
          this.data[smallest] = tmp;
          idx = smallest;
        } else {
          break;
        }
      }
    }
    return top;
  }
}

// ============================================================================
// Role Pool Manager & Deterministic Hash Helper
// ============================================================================

function fnv1a32(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

class RolePoolCluster {
  constructor() {
    this.pools = new Map();
    this.busyHours = new Map();
    for (const [role, cap] of Object.entries(ROLE_CAPACITIES)) {
      this.pools.set(role, new Float64Array(cap));
      this.busyHours.set(role, 0);
    }
  }

  /**
   * Reserves the earliest-available human server in `role` starting no earlier than `readyT`.
   * Returns exact additive time decomposition:
   *   finishT - readyT === serviceHours + queueContentionBusinessHours + offHoursWait
   */
  scheduleHumanWork(role, readyT, serviceHours) {
    let servers = this.pools.get(role);
    if (!servers) {
      servers = new Float64Array(3);
      this.pools.set(role, servers);
      this.busyHours.set(role, 0);
    }
    let bestIdx = 0;
    let bestFreeAt = servers[0];
    for (let i = 1; i < servers.length; i++) {
      if (servers[i] < bestFreeAt) {
        bestFreeAt = servers[i];
        bestIdx = i;
      }
    }

    const earliestEligible = Math.max(readyT, bestFreeAt);
    const serviceStartT = nextBusinessTime(earliestEligible);
    const preStartElapsed = serviceStartT - readyT;
    const queueContentionBusinessHours = businessHoursBetween(readyT, serviceStartT);
    const preStartOffHours = Math.max(0, preStartElapsed - queueContentionBusinessHours);

    const { finishT, offHoursAdded: duringServiceOffHours } = addBusinessHours(serviceStartT, serviceHours);
    servers[bestIdx] = finishT;
    this.busyHours.set(role, (this.busyHours.get(role) || 0) + serviceHours);

    return {
      serviceStartT,
      finishT,
      queueContentionBusinessHours,
      offHoursWait: preStartOffHours + duringServiceOffHours
    };
  }

  getUtilizationSummary(horizonBusinessHours = 160) {
    const byRole = {};
    let maxRho = 0;
    let maxRole = null;
    for (const [role, servers] of this.pools.entries()) {
      const capHours = servers.length * horizonBusinessHours;
      const busy = this.busyHours.get(role) || 0;
      const rho = round4(busy / capHours);
      byRole[role] = { servers: servers.length, busyHours: round2(busy), capacityHours: capHours, rho };
      if (rho > maxRho) {
        maxRho = rho;
        maxRole = role;
      }
    }
    return { maxRho, maxRole, strictlyStable: maxRho < 0.95, byRole };
  }
}

// ============================================================================
// Discrete-Event Simulation for a Single Operating Model
// ============================================================================

function buildExecutionPlan(workflow, model, rng) {
  const planSteps = [];
  let contextLossOccurred = false;
  let reworkLoops = 0;
  let managerApprovalsCount = 0;
  let escalatedToHuman = false;
  let autoResolvedByAi = false;
  let onsiteDispatchRequired = false;
  let onsiteDispatchAvoided = false;
  let biInsightStepIdx = null;
  let o2ProbeEvent = null;

  const isHumanRelay = model === 'human_relay_oa_chat';
  const isCopilot = model === 'individual_copilot_silo';
  const isNexus = model === 'nexusclaw_ai_native_org_os';

  if (isHumanRelay || isCopilot) {
    escalatedToHuman = true;
    autoResolvedByAi = false;

    for (const step of workflow.steps) {
      let activeHrs = step.baseActiveHours;
      let pickupDelayBizHrs = 0.8 + rng() * 2.4; // async IM/OA inbox pickup lag

      if (isCopilot) {
        if (step.isDraftingHeavy) {
          // Standalone Copilot cuts personal drafting time by ~45%-55%
          activeHrs = step.baseActiveHours * (1 - step.copilotDraftSpeedup);
        } else {
          activeHrs = step.baseActiveHours * (1 - step.copilotDraftSpeedup * 0.45);
        }

        // O4 Copilot Paradox: verbose unarchived drafts increase review/reconciliation load
        if (workflow.track === 'O4_PERSONAL_COPILOT_FRAGMENTATION') {
          if (step.role === 'legal_reviewer' || step.role === 'deal_desk_manager') {
            const expansion = workflow.domainContext.copilotVerboseExpansionFactor;
            activeHrs = step.baseActiveHours * (1.18 + (expansion - 1.75) * 0.24);
            pickupDelayBizHrs += 0.9 + rng() * 1.4; // denser review packets increase triage friction
          }
        }

        // O3 Copilot verbose justification adds slight manager reading overhead
        if (workflow.track === 'O3_APPROVAL_QUEUE_AND_EXCEPTION_TRIAGE' && step.requiresManagerApproval) {
          activeHrs = step.baseActiveHours * 1.07;
        }
      }

      // Track-specific pre-step lag (weekly BI batch lag on O2, turnover ramp on O5)
      let batchLagHrs = 0;
      if (workflow.track === 'O2_COMMERCIAL_DATA_TO_ACTION' && step.role === 'data_analyst') {
        batchLagHrs = isHumanRelay
          ? workflow.domainContext.weeklyBatchLagHours
          : workflow.domainContext.weeklyBatchLagHours * 0.92;
      }
      if (workflow.track === 'O5_EXPERT_HANDOFF_AND_STAFF_TURNOVER' && step.role === 'incoming_owner') {
        batchLagHrs = isHumanRelay
          ? workflow.domainContext.rampDelayHours
          : workflow.domainContext.rampDelayHours * 0.82;
      }

      if (step.requiresManagerApproval) {
        managerApprovalsCount++;
      }

      const stepEntryIdx = planSteps.length;
      planSteps.push({
        stepIndex: step.stepIndex,
        role: step.role,
        mode: 'human',
        action: step.stepType,
        activeHours: activeHrs,
        pickupDelayBizHours: step.stepIndex === 0 ? 0.15 : pickupDelayBizHrs,
        batchLagHours: batchLagHrs,
        isRework: false,
        isManagerStep: step.requiresManagerApproval
      });

      if (workflow.track === 'O2_COMMERCIAL_DATA_TO_ACTION' && step.role === 'commercial_ops_lead') {
        biInsightStepIdx = stepEntryIdx;
      }

      // Chat-box context loss & rework dynamics
      let lossProb = step.chatContextLossProb;
      if (isCopilot) {
        if (workflow.track === 'O4_PERSONAL_COPILOT_FRAGMENTATION') {
          // Unarchived personal Copilot silos increase cross-role reconciliation drift
          lossProb = Math.min(0.68, step.chatContextLossProb + workflow.domainContext.unarchivedDraftDivergenceScore * 0.28);
        } else if (workflow.track === 'O5_EXPERT_HANDOFF_AND_STAFF_TURNOVER') {
          // Personal Copilot history leaves with departing staff
          lossProb = step.chatContextLossProb * 0.90;
        } else {
          lossProb = step.chatContextLossProb * 0.92;
        }
      }

      if (step.stepIndex > 0 && rng() < lossProb) {
        contextLossOccurred = true;
        reworkLoops++;
        const reworkTargetRole = workflow.steps[Math.max(0, step.stepIndex - 1)].role;
        const reworkActive = (0.45 + rng() * 0.75) * step.baseActiveHours;
        planSteps.push({
          stepIndex: step.stepIndex,
          role: reworkTargetRole,
          mode: 'human',
          action: `${step.stepType}_context_rework`,
          activeHours: reworkActive,
          pickupDelayBizHours: 1.4 + rng() * 2.6,
          batchLagHours: 0,
          isRework: true,
          isManagerStep: false
        });
      }
    }

    // O1 After-Sales on-site technician dispatch lead time in baselines
    if (workflow.track === 'O1_CROSS_ROLE_ORDER_TO_AFTER_SALES' && workflow.domainContext.hasAfterSalesTicket) {
      const phoneAvoidProb = isHumanRelay ? 0.14 : 0.19;
      if (workflow.domainContext.remoteVideoResolvable && rng() < phoneAvoidProb) {
        onsiteDispatchAvoided = true;
        onsiteDispatchRequired = false;
      } else {
        onsiteDispatchRequired = true;
        onsiteDispatchAvoided = false;
        planSteps.push({
          stepIndex: workflow.steps.length,
          role: 'after_sales_engineer',
          mode: 'human',
          action: 'onsite_technician_dispatch_and_visit',
          activeHours: 1.2 + rng() * 1.1,
          pickupDelayBizHours: 1.0,
          batchLagHours: workflow.domainContext.onSiteDispatchLeadHours,
          isRework: false,
          isManagerStep: false
        });
      }
    }

    // Ensure O2 biInsightStepIdx fallback
    if (workflow.track === 'O2_COMMERCIAL_DATA_TO_ACTION' && biInsightStepIdx === null) {
      biInsightStepIdx = Math.min(2, planSteps.length - 1);
    }

    return {
      planSteps,
      contextLossOccurred,
      reworkLoops,
      managerApprovalsCount,
      escalatedToHuman,
      autoResolvedByAi,
      onsiteDispatchRequired,
      onsiteDispatchAvoided,
      biInsightStepIdx,
      o2ProbeEvent
    };
  }

  // ==========================================================================
  // Model 3: nexusclaw_ai_native_org_os
  // Shared Business-Object Spine + 24x7 Digital Workforce + Exception-Only Governance
  // ==========================================================================
  if (isNexus) {
    // Track O2 role-scoped regional DW check (always executed by digital analyst)
    if (workflow.track === 'O2_COMMERCIAL_DATA_TO_ACTION') {
      o2ProbeEvent = {
        crossRegionProbeAttempt: workflow.domainContext.crossRegionProbeAttempt,
        probeTargetRegion: workflow.domainContext.probeTargetRegion,
        probeType: workflow.domainContext.probeType
      };
    }

    // Rare external off-channel ambiguity (handwritten/verbal external customer update outside object spine)
    if (workflow.externalOffChannelAmbiguity) {
      contextLossOccurred = true;
      reworkLoops = 1;
    }

    const isO3HighRisk = workflow.track === 'O3_APPROVAL_QUEUE_AND_EXCEPTION_TRIAGE' && !workflow.domainContext.isRoutineWithinPolicy;
    const mustEscalateToHuman = workflow.humanJudgmentRequired || isO3HighRisk;

    // 1. Automated 24x7 business-object orchestration & digital-worker execution steps
    for (const step of workflow.steps) {
      // Skip human-only approval steps unless escalated later with a consolidated dossier
      if (step.requiresManagerApproval && !mustEscalateToHuman) {
        // Automated deterministic policy verification inside object rules
        planSteps.push({
          stepIndex: step.stepIndex,
          role: 'policy_engine',
          actorType: 'policy_engine',
          mode: 'digital',
          action: `${step.stepType}_policy_auto_verify`,
          activeHours: 0.02 + rng() * 0.04,
          pickupDelayBizHours: 0,
          batchLagHours: 0,
          isRework: false,
          isManagerStep: false
        });
        continue;
      }

      if (step.requiresManagerApproval && mustEscalateToHuman) {
        // Consolidated human escalation handled below with pre-assembled object dossier
        continue;
      }

      // Digital worker automates cross-role handoff, spec validation, DW pull, BOM checks, dossier prep
      let digitalActive = 0.14 + rng() * 0.22;
      if (workflow.track === 'O1_CROSS_ROLE_ORDER_TO_AFTER_SALES' && step.stepType === 'floorplan_vr_design') {
        digitalActive = 0.55 + rng() * 0.75; // AI-assisted VR/CAD rendering & structured BOM extraction
      } else if (workflow.track === 'O2_COMMERCIAL_DATA_TO_ACTION' && step.role === 'data_analyst') {
        digitalActive = 0.06 + rng() * 0.12; // Live role-scoped DW query
      } else if (workflow.track === 'O3_APPROVAL_QUEUE_AND_EXCEPTION_TRIAGE') {
        digitalActive = 0.10 + rng() * 0.16; // Automated packet validation & object-policy check
      } else if (workflow.track === 'O4_PERSONAL_COPILOT_FRAGMENTATION') {
        digitalActive = 0.28 + rng() * 0.42; // Structured multi-role object assembly on shared schema
      } else if (workflow.track === 'O5_EXPERT_HANDOFF_AND_STAFF_TURNOVER' && step.role === 'incoming_owner') {
        digitalActive = 0.35 + rng() * 0.55; // Structured lineage dossier ingestion from object archive
      }

      const idx = planSteps.length;
      planSteps.push({
        stepIndex: step.stepIndex,
        role: step.role,
        actorType: 'digital_worker',
        mode: 'digital',
        action: `${step.stepType}_object_sync`,
        activeHours: digitalActive,
        pickupDelayBizHours: 0,
        batchLagHours: 0,
        isRework: false,
        isManagerStep: false
      });

      if (workflow.track === 'O2_COMMERCIAL_DATA_TO_ACTION' && step.role === 'commercial_ops_lead') {
        biInsightStepIdx = idx;
      }
    }

    if (workflow.track === 'O2_COMMERCIAL_DATA_TO_ACTION' && biInsightStepIdx === null) {
      biInsightStepIdx = Math.min(1, planSteps.length - 1);
    }

    // Rare external off-channel clarification step
    if (workflow.externalOffChannelAmbiguity) {
      planSteps.push({
        stepIndex: workflow.steps.length,
        role: workflow.steps[0].role,
        actorType: 'human_exception_approver',
        mode: 'human',
        action: 'external_offchannel_input_clarification',
        activeHours: 0.45 + rng() * 0.55,
        pickupDelayBizHours: 0.8 + rng() * 1.2,
        batchLagHours: 0,
        isRework: true,
        isManagerStep: false
      });
    }

    // 2. O1 After-Sales AI Remote Video Triage backed by archived CAD/VR/BOM object
    if (workflow.track === 'O1_CROSS_ROLE_ORDER_TO_AFTER_SALES' && workflow.domainContext.hasAfterSalesTicket) {
      if (workflow.domainContext.remoteVideoResolvable) {
        onsiteDispatchAvoided = true;
        onsiteDispatchRequired = false;
        planSteps.push({
          stepIndex: workflow.steps.length + 1,
          role: 'after_sales_engineer',
          actorType: 'remote_video_triage_ai',
          mode: 'digital',
          action: 'ai_remote_video_object_triage_resolved',
          activeHours: 0.25 + rng() * 0.45,
          pickupDelayBizHours: 0,
          batchLagHours: 0,
          isRework: false,
          isManagerStep: false
        });
      } else {
        // Genuine physical hardware/panel repair still requires physical field visit
        onsiteDispatchRequired = true;
        onsiteDispatchAvoided = false;
        planSteps.push({
          stepIndex: workflow.steps.length + 1,
          role: 'after_sales_engineer',
          actorType: 'human_exception_approver',
          mode: 'human',
          action: 'physical_field_repair_dispatch_pre_scoped',
          activeHours: 0.85 + rng() * 0.75,
          pickupDelayBizHours: 0.5,
          batchLagHours: workflow.domainContext.onSiteDispatchLeadHours * 0.35, // exact BOM & measurements pre-loaded
          isRework: false,
          isManagerStep: false
        });
      }
    }

    // 3. Exception-Only Human Governance & Strict Irreducible Human-Judgment Boundary Escalation
    if (mustEscalateToHuman) {
      escalatedToHuman = true;
      autoResolvedByAi = false;

      if (workflow.humanJudgmentRequired) {
        // Always escalate to the designated human decision authority with a pre-assembled object dossier
        managerApprovalsCount++;
        planSteps.push({
          stepIndex: workflow.steps.length + 2,
          role: workflow.escalationAuthorityRole,
          actorType: 'human_exception_approver',
          mode: 'human',
          action: `human_judgment_${workflow.humanJudgmentClass}`,
          activeHours: 0.45 + rng() * 0.65, // structured dossier trims prep/clarification time
          pickupDelayBizHours: 1.0 + rng() * 2.2,
          batchLagHours: 0,
          isRework: false,
          isManagerStep: true
        });
      }

      if (isO3HighRisk) {
        // High-risk L3/L4 workflows receive targeted senior risk sign-off (1-2 layers, never L1/L2 rubber-stamps)
        const seniorRole = workflow.domainContext.approvalTier === 'L4' ? 'vp_commercial' : 'finance_controller';
        if (!workflow.humanJudgmentRequired || seniorRole !== workflow.escalationAuthorityRole) {
          managerApprovalsCount++;
          planSteps.push({
            stepIndex: workflow.steps.length + 3,
            role: seniorRole,
            actorType: 'human_exception_approver',
            mode: 'human',
            action: `exception_${workflow.domainContext.approvalTier.toLowerCase()}_dossier_signoff`,
            activeHours: 0.28 + rng() * 0.38,
            pickupDelayBizHours: 0.8 + rng() * 1.6,
            batchLagHours: 0,
            isRework: false,
            isManagerStep: true
          });
        }
      }
    } else {
      escalatedToHuman = false;
      autoResolvedByAi = true;
    }

    return {
      planSteps,
      contextLossOccurred,
      reworkLoops,
      managerApprovalsCount,
      escalatedToHuman,
      autoResolvedByAi,
      onsiteDispatchRequired,
      onsiteDispatchAvoided,
      biInsightStepIdx,
      o2ProbeEvent
    };
  }

  throw new Error(`Unknown model: ${model}`);
}

/**
 * Runs a full discrete-event simulation for all 5,000 workflows under one operating model.
 */
export function simulateModel(workflows, model, ledger = null) {
  const pools = new RolePoolCluster();
  const heap = new MinHeap();
  const states = new Map();

  // Pre-build deterministic execution plans and enqueue workflow arrivals
  for (const w of workflows) {
    const wfSeed = (SEED ^ fnv1a32(`${w.workflowId}:${model}`)) >>> 0;
    const rng = createPrng(wfSeed);
    const plan = buildExecutionPlan(w, model, rng);

    const state = {
      workflow: w,
      model,
      plan,
      nextStepCursor: 0,
      startTime: w.arrivalHour,
      currentTime: w.arrivalHour,
      activeWorkHours: 0,
      reworkActiveHours: 0,
      humanQueueContentionHours: 0,
      offHoursWaitHours: 0,
      batchLagWaitHours: 0,
      managerActiveHours: 0,
      biInsightHours: null,
      completedTime: w.arrivalHour
    };
    states.set(w.workflowId, state);

    heap.push({
      time: w.arrivalHour,
      workflowNumericId: w.numericId,
      seq: 0,
      workflowId: w.workflowId
    });
  }

  // Discrete-event loop in strict chronological order
  while (heap.size > 0) {
    const ev = heap.pop();
    const state = states.get(ev.workflowId);
    const step = state.plan.planSteps[state.nextStepCursor];
    if (!step) continue;

    let readyT = ev.time;

    // Account for batch/ramp/dispatch calendar lag before the step becomes eligible
    if (step.batchLagHours > 0) {
      state.batchLagWaitHours += step.batchLagHours;
      readyT += step.batchLagHours;
    }

    let finishT = readyT;

    if (step.mode === 'digital') {
      // 24x7 event-driven execution by NexusClaw digital worker / policy engine
      finishT = readyT + step.activeHours;
      state.activeWorkHours += step.activeHours;
    } else {
      // Human role execution with async inbox pickup lag + finite multi-server business-hours queue
      if (step.pickupDelayBizHours > 0) {
        const pickupRes = addBusinessHours(readyT, step.pickupDelayBizHours);
        const pickupBiz = step.pickupDelayBizHours;
        const pickupOff = pickupRes.offHoursAdded;
        state.humanQueueContentionHours += pickupBiz;
        state.offHoursWaitHours += pickupOff;
        readyT = pickupRes.finishT;
      }

      const sched = pools.scheduleHumanWork(step.role, readyT, step.activeHours);
      state.humanQueueContentionHours += sched.queueContentionBusinessHours;
      state.offHoursWaitHours += sched.offHoursWait;
      if (step.isRework) {
        state.reworkActiveHours += step.activeHours;
      } else {
        state.activeWorkHours += step.activeHours;
      }
      if (step.isManagerStep) {
        state.managerActiveHours += step.activeHours;
      }
      finishT = sched.finishT;
    }

    // Track O2 BI time-to-insight milestone
    if (state.plan.biInsightStepIdx === state.nextStepCursor) {
      state.biInsightHours = Math.max(0.01, finishT - state.startTime);
    }

    // Persist NexusClaw lineage events into live SQLite ledger
    if (ledger && model === 'nexusclaw_ai_native_org_os') {
      ledger.appendLineageEvent({
        objectId: state.workflow.objectId,
        workflowId: state.workflow.workflowId,
        stepIndex: step.stepIndex,
        actorType: step.actorType || 'digital_worker',
        actorRole: step.role,
        action: step.action,
        region: state.workflow.region
      });
    }

    state.currentTime = finishT;
    state.nextStepCursor++;

    if (state.nextStepCursor < state.plan.planSteps.length) {
      heap.push({
        time: finishT,
        workflowNumericId: state.workflow.numericId,
        seq: state.nextStepCursor,
        workflowId: state.workflow.workflowId
      });
    } else {
      state.completedTime = finishT;
    }
  }

  // Finalize per-workflow records and write to SQLite ledger
  const records = [];
  for (const w of workflows) {
    const s = states.get(w.workflowId);
    const humanWaitTotalHours = s.humanQueueContentionHours + s.offHoursWaitHours + s.batchLagWaitHours;
    const totalCycleHours = s.activeWorkHours + s.reworkActiveHours + humanWaitTotalHours;

    // For O2 under NexusClaw, execute & audit role-scoped regional DW access policy gate
    if (ledger && model === 'nexusclaw_ai_native_org_os' && w.track === 'O2_COMMERCIAL_DATA_TO_ACTION') {
      if (s.plan.o2ProbeEvent && s.plan.o2ProbeEvent.crossRegionProbeAttempt) {
        ledger.checkRegionalAccess({
          workflowId: w.workflowId,
          objectId: w.objectId,
          actorRole: w.roleScope,
          requestedRegion: s.plan.o2ProbeEvent.probeTargetRegion,
          authorizedRegion: w.authorizedRegion,
          probeType: s.plan.o2ProbeEvent.probeType
        });
      }
      ledger.checkRegionalAccess({
        workflowId: w.workflowId,
        objectId: w.objectId,
        actorRole: w.roleScope,
        requestedRegion: w.region,
        authorizedRegion: w.authorizedRegion,
        probeType: 'authorized_scoped_query'
      });
    }

    const rec = {
      workflowId: w.workflowId,
      model,
      track: w.track,
      activeWorkHours: round4(s.activeWorkHours),
      reworkActiveHours: round4(s.reworkActiveHours),
      humanQueueContentionHours: round4(s.humanQueueContentionHours),
      offHoursWaitHours: round4(s.offHoursWaitHours),
      batchLagWaitHours: round4(s.batchLagWaitHours),
      humanWaitTotalHours: round4(humanWaitTotalHours),
      totalCycleHours: round4(totalCycleHours),
      contextLossOccurred: s.plan.contextLossOccurred,
      reworkLoops: s.plan.reworkLoops,
      managerApprovalsCount: s.plan.managerApprovalsCount,
      managerActiveHours: round4(s.managerActiveHours),
      escalatedToHuman: s.plan.escalatedToHuman,
      autoResolvedByAi: s.plan.autoResolvedByAi,
      onsiteDispatchRequired: s.plan.onsiteDispatchRequired,
      onsiteDispatchAvoided: s.plan.onsiteDispatchAvoided,
      biInsightHours: s.biInsightHours !== null ? round4(s.biInsightHours) : null,
      humanJudgmentRequired: w.humanJudgmentRequired,
      humanJudgmentClass: w.humanJudgmentClass,
      escalationAuthorityRole: w.escalationAuthorityRole
    };

    if (ledger) {
      ledger.recordExecution(rec);
      if (model === 'nexusclaw_ai_native_org_os') {
        ledger.recordBusinessObject({
          objectId: w.objectId,
          workflowId: w.workflowId,
          track: w.track,
          enterpriseArchetype: w.enterpriseArchetype,
          region: w.region,
          authorizedRegion: w.authorizedRegion,
          roleScope: w.roleScope,
          version: s.plan.planSteps.length,
          policyTier: w.domainContext.approvalTier || (w.humanJudgmentRequired ? 'L3' : 'L1'),
          humanJudgmentRequired: w.humanJudgmentRequired,
          humanJudgmentClass: w.humanJudgmentClass,
          status: rec.escalatedToHuman ? 'CLOSED_WITH_HUMAN_DECISION' : 'CLOSED_POLICY_AUTOMATED',
          createdAtHour: w.arrivalHour,
          completedAtHour: s.completedTime
        });
      }
    }

    records.push(rec);
  }

  return {
    records,
    utilization: pools.getUtilizationSummary(160)
  };
}

// ============================================================================
// Statistical Aggregation & Benchmark Runner
// ============================================================================

function round2(n) {
  return Math.round(n * 100) / 100;
}

function round4(n) {
  return Math.round(n * 10000) / 10000;
}

function quantile(sorted, q) {
  if (sorted.length === 0) return 0;
  const pos = (sorted.length - 1) * q;
  const base = Math.floor(pos);
  const rest = pos - base;
  if (sorted[base + 1] !== undefined) {
    return sorted[base] + rest * (sorted[base + 1] - sorted[base]);
  }
  return sorted[base];
}

function summarizeSlice(records, baselineHumanSlice = null, baselineCopilotSlice = null) {
  const n = records.length;
  const cycles = records.map(r => r.totalCycleHours).sort((a, b) => a - b);
  const meanCycle = records.reduce((s, r) => s + r.totalCycleHours, 0) / n;
  const medianCycle = quantile(cycles, 0.50);
  const p95Cycle = quantile(cycles, 0.95);

  const sumActive = records.reduce((s, r) => s + r.activeWorkHours, 0);
  const sumReworkActive = records.reduce((s, r) => s + r.reworkActiveHours, 0);
  const sumQueueContention = records.reduce((s, r) => s + r.humanQueueContentionHours, 0);
  const sumOffHours = records.reduce((s, r) => s + r.offHoursWaitHours, 0);
  const sumBatchLag = records.reduce((s, r) => s + r.batchLagWaitHours, 0);
  const sumHumanWait = records.reduce((s, r) => s + r.humanWaitTotalHours, 0);
  const sumCycle = records.reduce((s, r) => s + r.totalCycleHours, 0);

  const humanWaitSharePct = sumCycle > 0 ? (sumHumanWait / sumCycle) * 100 : 0;
  const activeWorkSharePct = sumCycle > 0 ? ((sumActive + sumReworkActive) / sumCycle) * 100 : 0;

  const contextLossCount = records.filter(r => r.contextLossOccurred).length;
  const handoffContextLossPct = (contextLossCount / n) * 100;

  const totalApprovals = records.reduce((s, r) => s + r.managerApprovalsCount, 0);
  const managerApprovalsPer1000 = (totalApprovals / n) * 1000;
  const totalManagerActiveHours = records.reduce((s, r) => s + r.managerActiveHours, 0);
  const managerActiveHoursPer1000 = (totalManagerActiveHours / n) * 1000;

  const escalatedCount = records.filter(r => r.escalatedToHuman).length;
  const autoResolvedCount = records.filter(r => r.autoResolvedByAi).length;
  const exceptionOnlyHumanPct = (escalatedCount / n) * 100;

  // O1 on-site dispatch avoidance
  const o1Tickets = records.filter(r => r.onsiteDispatchRequired || r.onsiteDispatchAvoided);
  const o1Avoided = records.filter(r => r.onsiteDispatchAvoided).length;
  const onSiteDispatchAvoidancePct = o1Tickets.length > 0 ? (o1Avoided / o1Tickets.length) * 100 : null;

  // O2 BI time-to-insight
  const biVals = records.filter(r => r.biInsightHours !== null).map(r => r.biInsightHours).sort((a, b) => a - b);
  const biTimeToInsightHours = biVals.length > 0 ? quantile(biVals, 0.50) : null;
  const biTimeToInsightP95Hours = biVals.length > 0 ? quantile(biVals, 0.95) : null;

  const result = {
    workflowCount: n,
    medianCycleHours: round2(medianCycle),
    p95CycleHours: round2(p95Cycle),
    meanCycleHours: round2(meanCycle),
    meanActiveWorkHours: round2(sumActive / n),
    meanReworkActiveHours: round2(sumReworkActive / n),
    meanHumanQueueContentionHours: round2(sumQueueContention / n),
    meanOffHoursWaitHours: round2(sumOffHours / n),
    meanBatchLagWaitHours: round2(sumBatchLag / n),
    meanHumanWaitTotalHours: round2(sumHumanWait / n),
    humanWaitSharePct: round2(humanWaitSharePct),
    activeWorkSharePct: round2(activeWorkSharePct),
    handoffContextLossCount: contextLossCount,
    handoffContextLossPct: round2(handoffContextLossPct),
    managerApprovalsPer1000: round2(managerApprovalsPer1000),
    managerActiveHoursPer1000: round2(managerActiveHoursPer1000),
    escalatedToHumanCount: escalatedCount,
    autoResolvedByAiCount: autoResolvedCount,
    exceptionOnlyHumanPct: round2(exceptionOnlyHumanPct),
    onSiteDispatchAvoidancePct: onSiteDispatchAvoidancePct !== null ? round2(onSiteDispatchAvoidancePct) : null,
    biTimeToInsightHours: biTimeToInsightHours !== null ? round2(biTimeToInsightHours) : null,
    biTimeToInsightP95Hours: biTimeToInsightP95Hours !== null ? round2(biTimeToInsightP95Hours) : null
  };

  if (baselineHumanSlice) {
    result.cycleCompressionVsHumanRelayX = medianCycle > 0
      ? round2(baselineHumanSlice.medianCycleHours / medianCycle)
      : 0;
    result.meanCycleCompressionVsHumanRelayX = meanCycle > 0
      ? round2(baselineHumanSlice.meanCycleHours / meanCycle)
      : 0;
    result.managerLoadReductionPct = baselineHumanSlice.managerApprovalsPer1000 > 0
      ? round2((1 - managerApprovalsPer1000 / baselineHumanSlice.managerApprovalsPer1000) * 100)
      : 0;
    result.managerHoursReductionPct = baselineHumanSlice.managerActiveHoursPer1000 > 0
      ? round2((1 - managerActiveHoursPer1000 / baselineHumanSlice.managerActiveHoursPer1000) * 100)
      : 0;
    // Conservative effective manager span multiplier reserving 15% irreducible human people-leadership floor
    const fixedLeadershipFloor = 0.15;
    const relativeManagerWorkflowLoad = baselineHumanSlice.managerActiveHoursPer1000 > 0
      ? managerActiveHoursPer1000 / baselineHumanSlice.managerActiveHoursPer1000
      : 1;
    result.effectiveSpanMultiplier = round2(1 / (fixedLeadershipFloor + (1 - fixedLeadershipFloor) * relativeManagerWorkflowLoad));
    result.rawApprovalCapacityMultiplier = managerActiveHoursPer1000 > 0
      ? round2(baselineHumanSlice.managerActiveHoursPer1000 / managerActiveHoursPer1000)
      : 1;
  } else {
    result.cycleCompressionVsHumanRelayX = 1.0;
    result.meanCycleCompressionVsHumanRelayX = 1.0;
    result.managerLoadReductionPct = 0.0;
    result.managerHoursReductionPct = 0.0;
    result.effectiveSpanMultiplier = 1.0;
    result.rawApprovalCapacityMultiplier = 1.0;
  }

  if (baselineCopilotSlice) {
    result.cycleCompressionVsCopilotX = medianCycle > 0
      ? round2(baselineCopilotSlice.medianCycleHours / medianCycle)
      : 0;
    result.meanCycleCompressionVsCopilotX = meanCycle > 0
      ? round2(baselineCopilotSlice.meanCycleHours / meanCycle)
      : 0;
  } else {
    result.cycleCompressionVsCopilotX = 1.0;
    result.meanCycleCompressionVsCopilotX = 1.0;
  }

  return result;
}

export function runFullOrganizationalBenchmark(workflows, dbPath = ':memory:') {
  const startWallMs = performance.now();
  const ledger = new SqliteObjectLedger(dbPath);
  ledger.beginTransaction();

  const rawByModel = {};
  const utilizationByModel = {};
  for (const model of MODELS) {
    const simOut = simulateModel(workflows, model, ledger);
    rawByModel[model] = simOut.records;
    utilizationByModel[model] = {
      maxRho: simOut.utilization.maxRho,
      maxRole: simOut.utilization.maxRole,
      strictlyStable: simOut.utilization.strictlyStable
    };
  }

  ledger.commitTransaction();
  const sqliteAudit = ledger.verifyIntegrity();
  ledger.close();

  const elapsedMs = round2(performance.now() - startWallMs);

  // Summarize overall and per-track metrics
  const humanOverall = summarizeSlice(rawByModel.human_relay_oa_chat);
  const copilotOverall = summarizeSlice(rawByModel.individual_copilot_silo, humanOverall);
  const nexusOverall = summarizeSlice(rawByModel.nexusclaw_ai_native_org_os, humanOverall, copilotOverall);

  const buildModelReport = (modelKey, overallMetrics, baseHumanTracks = null, baseCopilotTracks = null) => {
    const tracks = {};
    for (const trackId of TRACKS) {
      const slice = rawByModel[modelKey].filter(r => r.track === trackId);
      const bHuman = baseHumanTracks ? baseHumanTracks[trackId] : null;
      const bCopilot = baseCopilotTracks ? baseCopilotTracks[trackId] : null;
      tracks[trackId] = summarizeSlice(slice, bHuman, bCopilot);
    }
    return {
      overall: overallMetrics,
      tracks
    };
  };

  const humanReport = buildModelReport('human_relay_oa_chat', humanOverall);
  const copilotReport = buildModelReport('individual_copilot_silo', copilotOverall, humanReport.tracks);
  const nexusReport = buildModelReport('nexusclaw_ai_native_org_os', nexusOverall, humanReport.tracks, copilotReport.tracks);

  // Honest Human-Judgment Boundary Audit
  const judgmentWorkflows = workflows.filter(w => w.humanJudgmentRequired);
  const nexusById = new Map(rawByModel.nexusclaw_ai_native_org_os.map(r => [r.workflowId, r]));
  const humanById = new Map(rawByModel.human_relay_oa_chat.map(r => [r.workflowId, r]));

  const byBoundaryClass = {};
  for (const cls of HUMAN_JUDGMENT_CLASSES) {
    const subset = judgmentWorkflows.filter(w => w.humanJudgmentClass === cls);
    const nexusSubset = subset.map(w => nexusById.get(w.workflowId));
    const humanSubset = subset.map(w => humanById.get(w.workflowId));
    const nexusCycles = nexusSubset.map(r => r.totalCycleHours).sort((a, b) => a - b);
    const humanCycles = humanSubset.map(r => r.totalCycleHours).sort((a, b) => a - b);
    const compliantEscalations = nexusSubset.filter(r => r.escalatedToHuman && !r.autoResolvedByAi).length;

    byBoundaryClass[cls] = {
      count: subset.length,
      shareOfAllWorkflowsPct: round2((subset.length / workflows.length) * 100),
      authorityRole: subset[0]?.escalationAuthorityRole || null,
      rationale: subset[0]?.humanJudgmentRationale || null,
      nexusEscalatedCount: compliantEscalations,
      unauthorizedAutoClosures: subset.length - compliantEscalations,
      escalationCompliancePct: round2((compliantEscalations / Math.max(1, subset.length)) * 100),
      humanRelayMedianCycleHours: round2(quantile(humanCycles, 0.50)),
      nexusMedianCycleHours: round2(quantile(nexusCycles, 0.50)),
      nexusP95CycleHours: round2(quantile(nexusCycles, 0.95)),
      nexusMeanResidualHumanWaitHours: round2(
        nexusSubset.reduce((s, r) => s + r.humanWaitTotalHours, 0) / Math.max(1, nexusSubset.length)
      ),
      sampleWorkflowIds: subset.slice(0, 5).map(w => w.workflowId)
    };
  }

  const allJudgmentNexus = judgmentWorkflows.map(w => nexusById.get(w.workflowId));
  const allJudgmentHuman = judgmentWorkflows.map(w => humanById.get(w.workflowId));
  const allNonJudgmentNexus = rawByModel.nexusclaw_ai_native_org_os.filter(r => !r.humanJudgmentRequired);
  const allJudgmentCycles = allJudgmentNexus.map(r => r.totalCycleHours).sort((a, b) => a - b);
  const allHumanJudgmentCycles = allJudgmentHuman.map(r => r.totalCycleHours).sort((a, b) => a - b);
  const nonJudgmentCycles = allNonJudgmentNexus.map(r => r.totalCycleHours).sort((a, b) => a - b);

  const humanJudgmentBoundaryAudit = {
    benchmarkId: 'FLG-21',
    totalWorkflowsEvaluated: workflows.length,
    totalIrreducibleHumanJudgmentCases: judgmentWorkflows.length,
    irreducibleHumanJudgmentSharePct: round2((judgmentWorkflows.length / workflows.length) * 100),
    additionalPolicyDualControlEscalations: nexusOverall.escalatedToHumanCount - judgmentWorkflows.length,
    totalNexusHumanEscalations: nexusOverall.escalatedToHumanCount,
    totalNexusHumanEscalationSharePct: nexusOverall.exceptionOnlyHumanPct,
    escalationComplianceRatePct: round2(
      (allJudgmentNexus.filter(r => r.escalatedToHuman && !r.autoResolvedByAi).length / judgmentWorkflows.length) * 100
    ),
    unauthorizedAutoClosures: allJudgmentNexus.filter(r => !r.escalatedToHuman || r.autoResolvedByAi).length,
    latencyComparison: {
      automatedRoutineWorkflowsMedianHours: round2(quantile(nonJudgmentCycles, 0.50)),
      irreducibleHumanJudgmentHumanRelayMedianHours: round2(quantile(allHumanJudgmentCycles, 0.50)),
      irreducibleHumanJudgmentNexusMedianHours: round2(quantile(allJudgmentCycles, 0.50)),
      irreducibleHumanJudgmentNexusP95Hours: round2(quantile(allJudgmentCycles, 0.95)),
      honestTakeaway: 'NexusClaw never auto-closes irreducible human-judgment workflows. It compresses surrounding data assembly and handoff latency, while honestly retaining business-hours human decision latency on all escalated boundary cases.'
    },
    boundaryClasses: byBoundaryClass
  };

  // Explicit Copilot Paradox Diagnostic on O4
  const o4Human = humanReport.tracks.O4_PERSONAL_COPILOT_FRAGMENTATION;
  const o4Copilot = copilotReport.tracks.O4_PERSONAL_COPILOT_FRAGMENTATION;
  const o4Nexus = nexusReport.tracks.O4_PERSONAL_COPILOT_FRAGMENTATION;

  const copilotParadoxProof = {
    track: 'O4_PERSONAL_COPILOT_FRAGMENTATION',
    humanRelayMeanActiveHours: o4Human.meanActiveWorkHours,
    copilotMeanActiveHours: o4Copilot.meanActiveWorkHours,
    localDraftingActiveReductionPct: round2((1 - o4Copilot.meanActiveWorkHours / o4Human.meanActiveWorkHours) * 100),
    humanRelayQueueContentionHours: o4Human.meanHumanQueueContentionHours,
    copilotQueueContentionHours: o4Copilot.meanHumanQueueContentionHours,
    copilotQueueContentionIncreasePct: round2((o4Copilot.meanHumanQueueContentionHours / o4Human.meanHumanQueueContentionHours - 1) * 100),
    humanRelayHumanWaitSharePct: o4Human.humanWaitSharePct,
    copilotHumanWaitSharePct: o4Copilot.humanWaitSharePct,
    humanRelayMedianCycleHours: o4Human.medianCycleHours,
    copilotMedianCycleHours: o4Copilot.medianCycleHours,
    copilotP95CycleHours: o4Copilot.p95CycleHours,
    humanRelayP95CycleHours: o4Human.p95CycleHours,
    nexusMedianCycleHours: o4Nexus.medianCycleHours,
    nexusP95CycleHours: o4Nexus.p95CycleHours,
    paradoxEmpiricallyConfirmed:
      o4Copilot.meanActiveWorkHours < o4Human.meanActiveWorkHours &&
      o4Copilot.meanHumanQueueContentionHours > o4Human.meanHumanQueueContentionHours &&
      o4Copilot.humanWaitSharePct > 75 &&
      o4Copilot.medianCycleHours >= o4Human.medianCycleHours
  };

  return {
    benchmarkId: 'FLG-21',
    name: 'Organizational Workflow Latency & Human-Bottleneck Compression Benchmark',
    seed: SEED,
    totalWorkflows: workflows.length,
    totalSimulationsExecuted: workflows.length * MODELS.length,
    simulationWallTimeMs: elapsedMs,
    methodologyNote: 'Synthetic discrete-event multi-server queueing simulation grounded in desensitized enterprise topologies (leading custom-furniture enterprise, medical-device enterprise, and multi-department approval/RFP/turnover workflows). Measures cross-department information coordination, review, and triage latency; excludes physical factory manufacturing transit.',
    applicabilityBoundary: 'Designed for multi-department enterprises facing structural handoff latency, chat-box context loss, overloaded approval queues, and regional data isolation boundaries. For 1-2 week POCs, single-user tasks, or lightweight team prototypes, tools such as Dify, Coze, or n8n are simpler and faster to adopt.',
    systems: {
      human_relay_oa_chat: humanReport,
      individual_copilot_silo: copilotReport,
      nexusclaw_ai_native_org_os: nexusReport
    },
    copilot_paradox_diagnostic: copilotParadoxProof,
    role_pool_stability_audit: utilizationByModel,
    sqlite_object_ledger_audit: sqliteAudit,
    human_judgment_boundary_summary: {
      totalIrreducibleCases: humanJudgmentBoundaryAudit.totalIrreducibleHumanJudgmentCases,
      sharePct: humanJudgmentBoundaryAudit.irreducibleHumanJudgmentSharePct,
      escalationComplianceRatePct: humanJudgmentBoundaryAudit.escalationComplianceRatePct,
      unauthorizedAutoClosures: humanJudgmentBoundaryAudit.unauthorizedAutoClosures,
      byClassCounts: Object.fromEntries(
        Object.entries(byBoundaryClass).map(([k, v]) => [k, v.count])
      )
    },
    humanJudgmentBoundaryAudit
  };
}
