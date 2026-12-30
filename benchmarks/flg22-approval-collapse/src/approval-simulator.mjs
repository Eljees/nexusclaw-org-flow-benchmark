/**
 * FLG-22 Multi-Tier Approval Queue Collapse & Manager Span-of-Control Simulator
 *
 * Evaluates 6,000 enterprise approval workflows across 3 Operating Models (18,000 canonical runs):
 *   1. traditional_serial_oa         - Multi-tier sequential OA sign-off (Weaver/Seeyon-style)
 *   2. im_chat_copilot_surge         - IM notification + personal Copilot drafting (+35% surge load + verbose packets into same human pools)
 *   3. nexusclaw_hotl_exception_os   - NexusClaw Org-OS HOTL Green-Lane (ontology rules + pre-write rollback + SHA-256 lineage) + Exception-Only HITL
 *
 * Key physics:
 *   - Real Mon-Fri 09:00-17:00 business calendar with per-role daily meeting blocks
 *   - Exact additive lead-time conservation:
 *       totalLeadHours = activeReviewHours + queueContentionHours + meetingBlockWaitHours + ptoDeferralHours + offHoursWaitHours
 *   - Stochastic-deterministic approver PTO / travel deferrals
 *   - Live instantaneous inbox backlog tracking driving cognitive-fatigue rubber-stamping error rates
 *   - 2,100 deterministic background Copilot surge requests (1.35x volume) competing for the exact same manager pools in Model 2
 *   - 100% strict compliance on irreducible human-judgment boundaries
 */

import {
  createPrng,
  IRREDUCIBLE_JUDGMENT_CLASSES,
  SEED,
  TIER_DEPTHS,
  TRACKS
} from '../scripts/generate-requests.mjs';
import { SqliteApprovalLedger } from './sqlite-approval-ledger.mjs';

export const MODELS = [
  'traditional_serial_oa',
  'im_chat_copilot_surge',
  'nexusclaw_hotl_exception_os'
];

export const COPILOT_SURGE_MULTIPLIER = 1.35;
export const LEADERSHIP_FLOOR = 0.20; // Conservative 20% irreducible human people-leadership, coaching, and strategy floor

/**
 * Daily meeting windows inside Mon-Fri 09:00-17:00 (hours from midnight) and pool capacities.
 * Every human role pool is explicitly sized so steady-state utilization remains strictly stable (rho < 0.95)
 * across all 3 models, preventing artificial unstable queue explosion while demonstrating real Kingman congestion.
 */
export const MANAGER_PROFILES = {
  l1_showroom_lead: { servers: 4, openHoursPerDay: 6.0, meetings: [[10.0, 11.0], [14.5, 15.5]], fatigueThreshold: 3 },
  l1_territory_lead: { servers: 4, openHoursPerDay: 6.0, meetings: [[10.0, 11.0], [14.5, 15.5]], fatigueThreshold: 3 },
  l1_plant_planner_lead: { servers: 4, openHoursPerDay: 6.0, meetings: [[10.0, 11.0], [14.5, 15.5]], fatigueThreshold: 3 },
  l1_deal_desk_lead: { servers: 4, openHoursPerDay: 6.0, meetings: [[10.0, 11.0], [14.5, 15.5]], fatigueThreshold: 3 },
  l1_channel_ops_lead: { servers: 4, openHoursPerDay: 6.0, meetings: [[10.0, 11.0], [14.5, 15.5]], fatigueThreshold: 3 },

  l2_regional_ops_mgr: { servers: 5, openHoursPerDay: 5.0, meetings: [[9.5, 11.0], [14.0, 15.5]], fatigueThreshold: 3 },
  l2_clinical_commercial_mgr: { servers: 5, openHoursPerDay: 5.0, meetings: [[9.5, 11.0], [14.0, 15.5]], fatigueThreshold: 3 },
  l2_mfg_engineering_mgr: { servers: 5, openHoursPerDay: 5.0, meetings: [[9.5, 11.0], [14.0, 15.5]], fatigueThreshold: 3 },
  l2_commercial_finance_mgr: { servers: 5, openHoursPerDay: 5.0, meetings: [[9.5, 11.0], [14.0, 15.5]], fatigueThreshold: 3 },
  l2_retail_budget_mgr: { servers: 5, openHoursPerDay: 5.0, meetings: [[9.5, 11.0], [14.0, 15.5]], fatigueThreshold: 3 },

  l3_finance_controller: { servers: 18, openHoursPerDay: 5.0, meetings: [[10.0, 11.5], [14.0, 15.5]], fatigueThreshold: 4 },
  l4_legal_risk_reviewer: { servers: 9, openHoursPerDay: 5.5, meetings: [[10.0, 11.5], [14.0, 15.0]], fatigueThreshold: 3 },
  l5_vp_commercial: { servers: 8, openHoursPerDay: 4.0, meetings: [[9.5, 12.0], [14.0, 15.5]], fatigueThreshold: 2 },

  // Executive irreducible human-judgment authority pools
  vp_commercial: { servers: 2, openHoursPerDay: 4.0, meetings: [[9.5, 12.0], [14.0, 15.5]], fatigueThreshold: 2 },
  legal_counsel: { servers: 2, openHoursPerDay: 4.5, meetings: [[10.0, 12.0], [14.0, 15.5]], fatigueThreshold: 2 },
  bu_general_manager: { servers: 2, openHoursPerDay: 4.0, meetings: [[9.5, 12.0], [14.0, 15.5]], fatigueThreshold: 2 },
  customer_director: { servers: 2, openHoursPerDay: 4.5, meetings: [[10.0, 12.0], [14.0, 15.5]], fatigueThreshold: 2 },
  cfo_office: { servers: 2, openHoursPerDay: 4.0, meetings: [[9.5, 12.0], [14.0, 15.5]], fatigueThreshold: 2 }
};

const TARGET_SYSTEM_BY_TRACK = {
  A1_CUSTOM_HOME_DISCOUNT_CHANGE: 'ERP_Order_Pricing_Overlay',
  A2_MEDICAL_REGIONAL_PROMO_QUOTA: 'CRM_Regional_Quota_Overlay',
  A3_MFG_ECN_URGENT_PROCUREMENT: 'MES_ERP_BOM_PO_Overlay',
  A4_B2B_Q2C_DEAL_DESK: 'CPQ_Contract_Ledger_Overlay',
  A5_CROSSBORDER_OPS_BUDGET: 'ERP_Treasury_Budget_Overlay'
};

// ============================================================================
// Exact Business-Hours + Meeting-Block Calendar Engine
// ============================================================================

function getDailyOpenSegments(role) {
  const profile = MANAGER_PROFILES[role] || { meetings: [[10.0, 11.0], [14.5, 15.5]] };
  const meetings = profile.meetings;
  const open = [];
  let cursor = 9.0;
  for (const [ms, me] of meetings) {
    if (ms > cursor) open.push([cursor, ms]);
    cursor = Math.max(cursor, me);
  }
  if (cursor < 17.0) open.push([cursor, 17.0]);
  return open;
}

const DAILY_SEGMENTS_CACHE = new Map();
function dailyOpenSegments(role) {
  let segs = DAILY_SEGMENTS_CACHE.get(role);
  if (!segs) {
    segs = getDailyOpenSegments(role);
    DAILY_SEGMENTS_CACHE.set(role, segs);
  }
  return segs;
}

/**
 * Returns the earliest timestamp >= t that lies inside an open non-meeting business slot for `role`.
 */
export function nextOpenSlotTime(t, role) {
  const openSegs = dailyOpenSegments(role);
  let weekIdx = Math.floor(t / 168);
  let rem = t - weekIdx * 168;
  let dayOfWeek = Math.floor(rem / 24);
  let hourOfDay = rem - dayOfWeek * 24;

  if (dayOfWeek >= 5) {
    return (weekIdx + 1) * 168 + openSegs[0][0];
  }

  for (const [s, e] of openSegs) {
    if (hourOfDay < s) {
      return weekIdx * 168 + dayOfWeek * 24 + s;
    }
    if (hourOfDay < e - 1e-9) {
      return t;
    }
  }

  // After final open slot today -> move to next business day
  if (dayOfWeek < 4) {
    return weekIdx * 168 + (dayOfWeek + 1) * 24 + openSegs[0][0];
  }
  return (weekIdx + 1) * 168 + openSegs[0][0];
}

/**
 * Advances `startT` by `openHoursNeeded` of open non-meeting business time for `role`.
 */
export function addOpenSlotHours(startT, openHoursNeeded, role) {
  const openSegs = dailyOpenSegments(role);
  let cur = nextOpenSlotTime(startT, role);
  let remaining = Math.max(0, openHoursNeeded);

  while (remaining > 1e-9) {
    const weekIdx = Math.floor(cur / 168);
    const rem = cur - weekIdx * 168;
    const dayOfWeek = Math.floor(rem / 24);
    const hourOfDay = rem - dayOfWeek * 24;

    let progressed = false;
    for (const [s, e] of openSegs) {
      if (hourOfDay >= s - 1e-9 && hourOfDay < e - 1e-9) {
        const avail = e - hourOfDay;
        if (remaining <= avail + 1e-9) {
          cur += remaining;
          remaining = 0;
        } else {
          remaining -= avail;
          cur = nextOpenSlotTime(weekIdx * 168 + dayOfWeek * 24 + e + 1e-7, role);
        }
        progressed = true;
        break;
      }
    }
    if (!progressed) {
      cur = nextOpenSlotTime(cur + 1e-7, role);
    }
  }
  return cur;
}

/**
 * Advances `startT` by `businessHoursNeeded` across Mon-Fri 09:00-17:00 (ignoring meetings, used for PTO days).
 */
export function addCalendarBusinessHours(startT, businessHoursNeeded) {
  let cur = startT;
  let remaining = Math.max(0, businessHoursNeeded);

  const snapBiz = (t) => {
    const w = Math.floor(t / 168);
    const r = t - w * 168;
    const d = Math.floor(r / 24);
    const h = r - d * 24;
    if (d < 5) {
      if (h < 9) return w * 168 + d * 24 + 9;
      if (h < 17 - 1e-9) return t;
      if (d < 4) return w * 168 + (d + 1) * 24 + 9;
      return (w + 1) * 168 + 9;
    }
    return (w + 1) * 168 + 9;
  };

  cur = snapBiz(cur);
  while (remaining > 1e-9) {
    const dayStart = Math.floor(cur / 24) * 24;
    const dayEnd = dayStart + 17;
    const avail = Math.max(0, dayEnd - cur);
    if (remaining <= avail + 1e-9) {
      cur += remaining;
      remaining = 0;
    } else {
      remaining -= avail;
      cur = snapBiz(dayEnd + 1e-6);
    }
  }
  return cur;
}

/**
 * Exact piecewise partition of [tStart, tEnd] into (openSlotHours, meetingHours, offHours) for `role`.
 * Guaranteed identity: openSlotHours + meetingHours + offHours === (tEnd - tStart).
 */
export function decomposeInterval(tStart, tEnd, role) {
  if (tEnd <= tStart + 1e-12) {
    return { openSlotHours: 0, meetingHours: 0, offHours: 0 };
  }
  const openSegs = dailyOpenSegments(role);
  const meetings = (MANAGER_PROFILES[role] || { meetings: [[10.0, 11.0], [14.5, 15.5]] }).meetings;

  let openSlotHours = 0;
  let meetingHours = 0;
  let offHours = 0;

  let dayIndex = Math.floor(tStart / 24);
  const endDayIndex = Math.floor((tEnd - 1e-12) / 24);

  for (; dayIndex <= endDayIndex; dayIndex++) {
    const dayBase = dayIndex * 24;
    const segA = Math.max(tStart, dayBase) - dayBase;
    const segB = Math.min(tEnd, dayBase + 24) - dayBase;
    const daySpan = segB - segA;
    if (daySpan <= 1e-12) continue;

    const dayOfWeek = ((dayIndex % 7) + 7) % 7;
    if (dayOfWeek >= 5) {
      offHours += daySpan;
      continue;
    }

    let dayOpen = 0;
    for (const [s, e] of openSegs) {
      const ov = Math.min(segB, e) - Math.max(segA, s);
      if (ov > 0) dayOpen += ov;
    }

    let dayMeeting = 0;
    for (const [s, e] of meetings) {
      const ov = Math.min(segB, e) - Math.max(segA, s);
      if (ov > 0) dayMeeting += ov;
    }

    const dayOff = Math.max(0, daySpan - dayOpen - dayMeeting);
    openSlotHours += dayOpen;
    meetingHours += dayMeeting;
    offHours += dayOff;
  }

  return { openSlotHours, meetingHours, offHours };
}

// ============================================================================
// Binary Min-Heap & Deterministic Hashing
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
    if (a.numericId !== b.numericId) return a.numericId < b.numericId;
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

function fnv1a32(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

// ============================================================================
// Multi-Server Manager Pool Cluster with Live Backlog Tracking
// ============================================================================

class ManagerPoolCluster {
  constructor() {
    this.pools = new Map();
    this.busyHours = new Map();
    this.pendingEndTimes = new Map(); // tracks concurrent items ahead in each role pool for realistic inbox backlog
    for (const [role, prof] of Object.entries(MANAGER_PROFILES)) {
      this.pools.set(role, new Float64Array(prof.servers));
      this.busyHours.set(role, 0);
      this.pendingEndTimes.set(role, []);
    }
  }

  /**
   * Schedules a human approval hop in `role` starting no earlier than `readyT`.
   * Computes live inbox backlog depth at arrival, exact additive time partition, and updates utilization.
   */
  scheduleApproval(role, readyT, serviceHours, ptoBizHours = 0, inboxPickupOpenHours = 0) {
    let servers = this.pools.get(role);
    if (!servers) {
      servers = new Float64Array(2);
      this.pools.set(role, servers);
      this.busyHours.set(role, 0);
      this.pendingEndTimes.set(role, []);
    }

    let ptoDeferralHours = 0;
    let offHoursWaitHours = 0;
    let meetingBlockWaitHours = 0;
    let queueContentionHours = 0;

    let curT = readyT;

    // 1. Optional approver PTO / travel deferral
    if (ptoBizHours > 0) {
      const afterPto = addCalendarBusinessHours(curT, ptoBizHours);
      const decPto = decomposeInterval(curT, afterPto, role);
      ptoDeferralHours += decPto.openSlotHours + decPto.meetingHours;
      offHoursWaitHours += decPto.offHours;
      curT = afterPto;
    }

    // 2. Async inbox batching / triage pickup lag before entering server queue
    if (inboxPickupOpenHours > 0) {
      const afterPickup = addOpenSlotHours(curT, inboxPickupOpenHours, role);
      const decPick = decomposeInterval(curT, afterPickup, role);
      queueContentionHours += decPick.openSlotHours;
      meetingBlockWaitHours += decPick.meetingHours;
      offHoursWaitHours += decPick.offHours;
      curT = afterPickup;
    }

    // 3. Measure instantaneous inbox backlog depth per server in this manager role pool
    const pendingList = this.pendingEndTimes.get(role);
    const activePending = pendingList.filter(endT => endT > curT);
    const backlogPerServer = Math.round(activePending.length / servers.length);

    // 4. Pick earliest-available manager server in the pool
    let bestIdx = 0;
    let bestFreeAt = servers[0];
    for (let i = 1; i < servers.length; i++) {
      if (servers[i] < bestFreeAt) {
        bestFreeAt = servers[i];
        bestIdx = i;
      }
    }

    const earliestEligible = Math.max(curT, bestFreeAt);
    const serviceStartT = nextOpenSlotTime(earliestEligible, role);

    const decQueue = decomposeInterval(curT, serviceStartT, role);
    queueContentionHours += decQueue.openSlotHours;
    meetingBlockWaitHours += decQueue.meetingHours;
    offHoursWaitHours += decQueue.offHours;

    // 5. Execute active approval review across open non-meeting business slots
    const finishT = addOpenSlotHours(serviceStartT, serviceHours, role);
    const decSvc = decomposeInterval(serviceStartT, finishT, role);
    // decSvc.openSlotHours === serviceHours to floating-point precision
    meetingBlockWaitHours += decSvc.meetingHours;
    offHoursWaitHours += decSvc.offHours;

    servers[bestIdx] = finishT;
    this.busyHours.set(role, (this.busyHours.get(role) || 0) + serviceHours);

    activePending.push(finishT);
    this.pendingEndTimes.set(role, activePending);

    return {
      finishT,
      backlogPerServer,
      activeReviewHours: serviceHours,
      queueContentionHours,
      meetingBlockWaitHours,
      ptoDeferralHours,
      offHoursWaitHours
    };
  }

  getUtilizationSummary(horizonBusinessDays = 20) {
    const byRole = {};
    let maxRho = 0;
    let maxRole = null;
    for (const [role, servers] of this.pools.entries()) {
      const prof = MANAGER_PROFILES[role] || { openHoursPerDay: 5.0 };
      const capOpenHours = servers.length * prof.openHoursPerDay * horizonBusinessDays;
      const busy = this.busyHours.get(role) || 0;
      const rho = round4(busy / capOpenHours);
      byRole[role] = {
        servers: servers.length,
        openHoursPerDay: prof.openHoursPerDay,
        busyHours: round2(busy),
        capacityOpenHours: round2(capOpenHours),
        rho
      };
      if (rho > maxRho) {
        maxRho = rho;
        maxRole = role;
      }
    }
    return {
      maxRho,
      maxRole,
      strictlyStable: maxRho < 0.95,
      byRole
    };
  }
}

// ============================================================================
// Deterministic Background Copilot Surge Generator (+35% Arrival Volume)
// ============================================================================

/**
 * Generates 2,100 (0.35 * 6,000) deterministic background Copilot-drafted approval requests
 * that compete for the exact same manager approval pools in `im_chat_copilot_surge`.
 */
export function generateCopilotSurgeBackgroundItems(canonicalRequests) {
  const surgeCount = Math.round(canonicalRequests.length * (COPILOT_SURGE_MULTIPLIER - 1));
  const rng = createPrng((SEED ^ 0x51C0DE22) >>> 0);
  const items = [];

  for (let i = 0; i < surgeCount; i++) {
    const tpl = canonicalRequests[Math.floor(rng() * canonicalRequests.length)];
    // Slight deterministic time jitter within the same 4-week horizon
    const jitter = (rng() - 0.5) * 6.0;
    const arrivalHour = Math.max(0.05, Math.min(671.9, tpl.arrivalHour + jitter));
    items.push({
      requestId: `SURGE-${String(i + 1).padStart(4, '0')}`,
      numericId: 100000 + i,
      isBackgroundSurge: true,
      track: tpl.track,
      tierDepth: tpl.tierDepth,
      copilotVerboseMultiplier: tpl.copilotVerboseMultiplier,
      arrivalHour: Number(arrivalHour.toFixed(3)),
      approverChain: tpl.approverChain
    });
  }
  return items;
}

// ============================================================================
// Execution Plan & Per-Model Discrete-Event Runner
// ============================================================================

function buildExecutionSteps(req, model, rng) {
  if (model === 'traditional_serial_oa' || model === 'im_chat_copilot_surge') {
    const isCopilot = model === 'im_chat_copilot_surge';
    const steps = [];

    for (let idx = 0; idx < req.approverChain.length; idx++) {
      const hop = req.approverChain[idx];
      // Verbose AI-drafted justifications add manager reading & verification overhead under IM+Copilot
      const verboseFactor = isCopilot
        ? 1.12 + (req.copilotVerboseMultiplier - 1.48) * 0.20
        : 1.0;
      const activeHours = hop.baseReviewHours * verboseFactor;

      // PTO / travel trigger (realistic 1-2 business-day absence when un-delegated in serial OA)
      const ptoTriggered = rng() < hop.ptoProb;
      const ptoBizHours = ptoTriggered ? (6.0 + rng() * 10.0) : 0;

      // Async inbox batching / triage lag between meetings
      // Deeper tiers have higher inbox triage friction; IM+Copilot notification overload adds context-switch friction
      const basePickup = 0.50 + hop.tier * 0.28 + rng() * 1.15;
      const inboxPickupOpenHours = isCopilot ? basePickup * 1.32 + 0.42 : basePickup;

      steps.push({
        tierStep: hop.tier,
        role: hop.role,
        mode: 'human',
        actorType: 'human_serial_approver',
        action: `tier_${hop.tier}_serial_approval`,
        activeHours,
        ptoBizHours,
        inboxPickupOpenHours
      });
    }

    return {
      steps,
      greenLaneAutoCleared: false,
      escalatedToHuman: true
    };
  }

  // Model 3: nexusclaw_hotl_exception_os
  // System of Action / Accessible Ontology: 72 business objects + 26 role-bound digital employees
  if (model === 'nexusclaw_hotl_exception_os') {
    const steps = [];
    const targetSystem = TARGET_SYSTEM_BY_TRACK[req.track];

    // Step 0: 24x7 Ontology Policy & Pre-Write Verification Digital Employee (3.5 to 11 minutes)
    steps.push({
      tierStep: 0,
      role: 'ontology_policy_worker',
      mode: 'digital',
      actorType: 'digital_employee',
      action: 'ontology_policy_and_bom_verify',
      decision: req.withinPolicyGreenLane ? 'PASS_GREEN_LANE' : 'ROUTE_EXCEPTION_HITL',
      activeHours: 0.06 + rng() * 0.11,
      ptoBizHours: 0,
      inboxPickupOpenHours: 0
    });

    if (req.withinPolicyGreenLane) {
      // HOTL Autonomous Green-Lane Commit with pre-write rollback snapshot
      steps.push({
        tierStep: 1,
        role: 'hotl_commit_worker',
        mode: 'digital',
        actorType: 'digital_employee',
        action: 'prewrite_rollback_snapshot_and_commit',
        decision: 'AUTONOMOUS_GREEN_LANE_APPROVED',
        targetSystem,
        createRollbackSnapshot: true,
        activeHours: 0.02 + rng() * 0.04,
        ptoBizHours: 0,
        inboxPickupOpenHours: 0
      });

      return {
        steps,
        greenLaneAutoCleared: true,
        escalatedToHuman: false
      };
    }

    // Exception-Only HITL: 100% of irreducible human judgments + policy dual-control exceptions
    // Pre-assembled ontology dossier compresses human prep while honestly retaining business-hours executive judgment
    const authorityRole = req.escalationAuthorityRole || 'l3_finance_controller';
    const ptoTriggered = rng() < 0.07;
    // Pre-configured backup delegation trims PTO stall by 65%, while retaining realistic scheduling friction
    const ptoBizHours = ptoTriggered ? (2.5 + rng() * 4.5) : 0;

    steps.push({
      tierStep: 1,
      role: authorityRole,
      mode: 'human',
      actorType: 'human_exception_authority',
      action: req.irreducibleHumanJudgment
        ? `irreducible_human_judgment_${req.humanJudgmentClass}`
        : 'policy_dual_control_exception_review',
      decision: 'HUMAN_EXCEPTION_DECISION',
      activeHours: 0.24 + rng() * 0.30,
      ptoBizHours,
      inboxPickupOpenHours: 0.9 + rng() * 1.9
    });

    // Dual-control L5 high-value exception gets a targeted 2nd senior sign-off (never 5 serial layers)
    if (req.policyDualControlException && req.tierDepth === 5 && authorityRole !== 'l3_finance_controller') {
      steps.push({
        tierStep: 2,
        role: 'l3_finance_controller',
        mode: 'human',
        actorType: 'human_exception_authority',
        action: 'dual_control_finance_countersign',
        decision: 'HUMAN_DUAL_CONTROL_CONFIRMED',
        activeHours: 0.18 + rng() * 0.22,
        ptoBizHours: 0,
        inboxPickupOpenHours: 0.7 + rng() * 1.3
      });
    }

    return {
      steps,
      greenLaneAutoCleared: false,
      escalatedToHuman: true
    };
  }

  throw new Error(`Unknown model: ${model}`);
}

/**
 * Evaluates cognitive-fatigue rubber-stamping probability at a single human approval hop.
 * Models inbox backlog overload + bystander diffusion of responsibility (anchoring on prior green checkmarks)
 * + Copilot verbose packet scanning fatigue.
 */
function evaluateHopRubberStamping(role, backlogPerServer, tierStep, tierDepth, model, rng) {
  const prof = MANAGER_PROFILES[role] || { fatigueThreshold: 3 };
  const excessBacklog = Math.max(0, backlogPerServer - prof.fatigueThreshold);

  if (model === 'nexusclaw_hotl_exception_os') {
    // Low inbox volume + pre-assembled ontology diff dossier -> minimal cognitive fatigue
    const fatigueProb = Math.min(0.08, 0.015 + excessBacklog * 0.015);
    const fatigued = rng() < fatigueProb;
    const catchProb = fatigued ? 0.80 : 0.975;
    return { fatigued, catchProb };
  }

  const isCopilot = model === 'im_chat_copilot_surge';
  // Serial OA & IM+Copilot cognitive fatigue model:
  //   - Inbox backlog overload pushes managers into rapid-click rubber-stamp mode
  //   - Multi-tier chains (3 & 5 tiers) trigger bystander diffusion of responsibility
  //   - Verbose Copilot-drafted packets raise scanning fatigue & superficial sign-offs
  const baseFatigue = isCopilot ? 0.28 : 0.16;
  const backlogSlope = isCopilot ? 0.060 : 0.045;
  const tierDiffusion = (tierDepth - 1) * (isCopilot ? 0.065 : 0.048);
  const fatigueProb = Math.min(0.88, baseFatigue + excessBacklog * backlogSlope + tierDiffusion);
  const fatigued = rng() < fatigueProb;

  // Anchoring decay: downstream tiers seeing prior "Approved" stamps rarely re-audit raw ERP/BOM specs
  const anchoringDecay = Math.pow(fatigued ? 0.22 : 0.36, Math.max(0, tierStep - 1));
  const attentiveBase = isCopilot ? 0.44 : 0.56;
  const fatiguedBase = isCopilot ? 0.08 : 0.14;
  const catchProb = (fatigued ? fatiguedBase : attentiveBase) * anchoringDecay;
  return { fatigued, catchProb };
}

export function simulateApprovalModel(canonicalRequests, model, ledger = null) {
  const pools = new ManagerPoolCluster();
  const heap = new MinHeap();
  const states = new Map();

  const allItems = model === 'im_chat_copilot_surge'
    ? [...canonicalRequests, ...generateCopilotSurgeBackgroundItems(canonicalRequests)]
    : canonicalRequests;

  let surgeManagerApprovalsCount = 0;
  let surgeManagerActiveHours = 0;

  for (const item of allItems) {
    const reqSeed = (SEED ^ fnv1a32(`${item.requestId}:${model}`)) >>> 0;
    const rng = createPrng(reqSeed);
    const plan = buildExecutionSteps(item, model, rng);

    const state = {
      item,
      model,
      plan,
      rng,
      cursor: 0,
      startTime: item.arrivalHour,
      completedTime: item.arrivalHour,
      activeReviewHours: 0,
      queueContentionHours: 0,
      meetingBlockWaitHours: 0,
      ptoDeferralHours: 0,
      offHoursWaitHours: 0,
      managerApprovalsCount: 0,
      managerActiveHours: 0,
      maxInboxBacklog: 0,
      rubberStampFatiguedHops: 0,
      humanHopsExecuted: 0,
      defectCaught: false,
      rollbackSnapshotHash: null
    };
    states.set(item.requestId, state);

    heap.push({
      time: item.arrivalHour,
      numericId: item.numericId,
      seq: 0,
      requestId: item.requestId
    });
  }

  // Chronological discrete-event simulation loop
  while (heap.size > 0) {
    const ev = heap.pop();
    const state = states.get(ev.requestId);
    const step = state.plan.steps[state.cursor];
    if (!step) continue;

    let finishT = ev.time;

    if (step.mode === 'digital') {
      finishT = ev.time + step.activeHours;
      state.activeReviewHours += step.activeHours;

      // Deterministic ontology rule engine catches structured policy/BOM/margin defects automatically
      if (!state.item.isBackgroundSurge && state.item.containsHiddenPolicyDefect) {
        if (!state.item.externalUnstructuredAmbiguity) {
          state.defectCaught = true;
        }
      }

      if (ledger && model === 'nexusclaw_hotl_exception_os' && !state.item.isBackgroundSurge) {
        let rollbackRef = 'NONE';
        if (step.createRollbackSnapshot) {
          rollbackRef = ledger.recordRollbackSnapshot({
            objectId: state.item.objectId,
            requestId: state.item.requestId,
            track: state.item.track,
            targetSystem: step.targetSystem,
            amountUsd: state.item.amountUsd
          });
          state.rollbackSnapshotHash = rollbackRef;
        }
        ledger.appendLineageEvent({
          objectId: state.item.objectId,
          requestId: state.item.requestId,
          tierStep: step.tierStep,
          actorType: step.actorType,
          actorRole: step.role,
          action: step.action,
          decision: step.decision,
          rollbackRef
        });
      }
    } else {
      const sched = pools.scheduleApproval(
        step.role,
        ev.time,
        step.activeHours,
        step.ptoBizHours,
        step.inboxPickupOpenHours
      );

      finishT = sched.finishT;
      state.activeReviewHours += sched.activeReviewHours;
      state.queueContentionHours += sched.queueContentionHours;
      state.meetingBlockWaitHours += sched.meetingBlockWaitHours;
      state.ptoDeferralHours += sched.ptoDeferralHours;
      state.offHoursWaitHours += sched.offHoursWaitHours;
      state.managerApprovalsCount += 1;
      state.managerActiveHours += sched.activeReviewHours;
      state.humanHopsExecuted += 1;
      if (sched.backlogPerServer > state.maxInboxBacklog) {
        state.maxInboxBacklog = sched.backlogPerServer;
      }

      if (state.item.isBackgroundSurge) {
        surgeManagerApprovalsCount += 1;
        surgeManagerActiveHours += sched.activeReviewHours;
      } else {
        const rs = evaluateHopRubberStamping(
          step.role,
          sched.backlogPerServer,
          step.tierStep,
          state.item.tierDepth,
          model,
          state.rng
        );
        if (rs.fatigued) {
          state.rubberStampFatiguedHops += 1;
        }
        if (state.item.containsHiddenPolicyDefect && !state.defectCaught) {
          if (state.rng() < rs.catchProb) {
            state.defectCaught = true;
          }
        }

        if (ledger && model === 'nexusclaw_hotl_exception_os') {
          ledger.appendLineageEvent({
            objectId: state.item.objectId,
            requestId: state.item.requestId,
            tierStep: step.tierStep,
            actorType: step.actorType,
            actorRole: step.role,
            action: step.action,
            decision: step.decision,
            rollbackRef: 'EXCEPTION_HITL_GOVERNED'
          });
        }
      }
    }

    state.cursor += 1;
    if (state.cursor < state.plan.steps.length) {
      heap.push({
        time: finishT,
        numericId: state.item.numericId,
        seq: state.cursor,
        requestId: state.item.requestId
      });
    } else {
      state.completedTime = finishT;
    }
  }

  // Collect canonical 6,000 request execution records
  const records = [];
  for (const req of canonicalRequests) {
    const s = states.get(req.requestId);
    const totalWaitHours = s.queueContentionHours + s.meetingBlockWaitHours + s.ptoDeferralHours + s.offHoursWaitHours;
    const totalLeadHours = s.activeReviewHours + totalWaitHours;

    // A rubber-stamping error occurs when:
    //   (a) a hidden policy/BOM/margin defect slips past the fatigued approval chain undetected, OR
    //   (b) in multi-tier serial/Copilot queues with multiple fatigued hops + multi-day stall drift,
    //       a fatigued approver rubber-stamps a stale or mis-routed terms update without verifying live ERP state.
    let rubberStampError = false;
    if (req.containsHiddenPolicyDefect && !s.defectCaught) {
      rubberStampError = true;
    } else if (model !== 'nexusclaw_hotl_exception_os' && s.rubberStampFatiguedHops >= 1) {
      const staleDriftFactor = Math.min(1.0, totalLeadHours / 150);
      const perHopErr = model === 'im_chat_copilot_surge' ? 0.036 : 0.027;
      const fatiguedMisclickProb = Math.min(0.32, s.rubberStampFatiguedHops * perHopErr * (0.65 + staleDriftFactor));
      if (s.rng() < fatiguedMisclickProb) {
        rubberStampError = true;
      }
    }

    const rec = {
      requestId: req.requestId,
      model,
      track: req.track,
      tierDepth: req.tierDepth,
      activeReviewHours: round4(s.activeReviewHours),
      queueContentionHours: round4(s.queueContentionHours),
      meetingBlockWaitHours: round4(s.meetingBlockWaitHours),
      ptoDeferralHours: round4(s.ptoDeferralHours),
      offHoursWaitHours: round4(s.offHoursWaitHours),
      totalWaitHours: round4(totalWaitHours),
      totalLeadHours: round4(totalLeadHours),
      maxInboxBacklog: s.maxInboxBacklog,
      rubberStampFatiguedHops: s.rubberStampFatiguedHops,
      humanHopsExecuted: s.humanHopsExecuted,
      rubberStampError,
      managerApprovalsCount: s.managerApprovalsCount,
      managerActiveHours: round4(s.managerActiveHours),
      greenLaneAutoCleared: s.plan.greenLaneAutoCleared,
      escalatedToHuman: s.plan.escalatedToHuman,
      irreducibleHumanJudgment: req.irreducibleHumanJudgment,
      policyDualControlException: req.policyDualControlException,
      humanJudgmentClass: req.humanJudgmentClass,
      escalationAuthorityRole: req.escalationAuthorityRole
    };

    if (ledger) {
      ledger.recordExecution(rec);
      if (model === 'nexusclaw_hotl_exception_os') {
        ledger.recordApprovalObject({
          objectId: req.objectId,
          requestId: req.requestId,
          track: req.track,
          ontologyObjectType: req.ontologyObjectType,
          region: req.region,
          tierDepth: req.tierDepth,
          amountUsd: req.amountUsd,
          routeDecision: rec.greenLaneAutoCleared ? 'HOTL_GREEN_LANE' : 'EXCEPTION_ONLY_HITL',
          irreducibleHumanJudgment: req.irreducibleHumanJudgment,
          humanJudgmentClass: req.humanJudgmentClass,
          rollbackSnapshotHash: s.rollbackSnapshotHash,
          status: rec.greenLaneAutoCleared ? 'CLOSED_HOTL_GREEN_LANE' : 'CLOSED_EXCEPTION_HITL',
          createdAtHour: req.arrivalHour,
          completedAtHour: s.completedTime
        });
      }
    }

    records.push(rec);
  }

  return {
    records,
    surgeOverhead: {
      backgroundSurgeItems: model === 'im_chat_copilot_surge' ? allItems.length - canonicalRequests.length : 0,
      surgeManagerApprovalsCount,
      surgeManagerActiveHours: round2(surgeManagerActiveHours)
    },
    utilization: pools.getUtilizationSummary(20)
  };
}

// ============================================================================
// Statistical Aggregation & Full Benchmark Orchestrator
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

function summarizeSlice(records, baselineSerialSlice = null, baselineCopilotSlice = null, surgeFactor = 1.0) {
  const n = records.length;
  const leads = records.map(r => r.totalLeadHours).sort((a, b) => a - b);
  const medianLead = quantile(leads, 0.50);
  const p95Lead = quantile(leads, 0.95);
  const meanLead = records.reduce((s, r) => s + r.totalLeadHours, 0) / n;

  const sumActive = records.reduce((s, r) => s + r.activeReviewHours, 0);
  const sumQueue = records.reduce((s, r) => s + r.queueContentionHours, 0);
  const sumMeeting = records.reduce((s, r) => s + r.meetingBlockWaitHours, 0);
  const sumPto = records.reduce((s, r) => s + r.ptoDeferralHours, 0);
  const sumOff = records.reduce((s, r) => s + r.offHoursWaitHours, 0);
  const sumWait = records.reduce((s, r) => s + r.totalWaitHours, 0);
  const sumLead = records.reduce((s, r) => s + r.totalLeadHours, 0);

  const queueWaitSharePct = sumLead > 0 ? (sumWait / sumLead) * 100 : 0;
  const activeReviewSharePct = sumLead > 0 ? (sumActive / sumLead) * 100 : 0;

  const meanInboxBacklog = records.reduce((s, r) => s + r.maxInboxBacklog, 0) / n;
  const totalHumanHops = records.reduce((s, r) => s + r.humanHopsExecuted, 0);
  const totalFatiguedHops = records.reduce((s, r) => s + r.rubberStampFatiguedHops, 0);
  const rubberStampFatigueRatePct = totalHumanHops > 0 ? (totalFatiguedHops / totalHumanHops) * 100 : 0;

  const errorCount = records.filter(r => r.rubberStampError).length;
  const rubberStampingErrorRatePct = (errorCount / n) * 100;

  // Manager approvals & active hours per 1,000 canonical requests (including 1.35x Copilot surge load hitting managers)
  const rawApprovals = records.reduce((s, r) => s + r.managerApprovalsCount, 0);
  const rawManagerHours = records.reduce((s, r) => s + r.managerActiveHours, 0);
  const managerApprovalsPer1000 = (rawApprovals / n) * 1000 * surgeFactor;
  const managerActiveHoursPer1000 = (rawManagerHours / n) * 1000 * surgeFactor;

  const greenLaneCount = records.filter(r => r.greenLaneAutoCleared).length;
  const exceptionHitlCount = records.filter(r => r.escalatedToHuman).length;
  const irreducibleSubset = records.filter(r => r.irreducibleHumanJudgment);
  const irreducibleCompliant = irreducibleSubset.filter(r => r.escalatedToHuman && !r.greenLaneAutoCleared).length;

  const res = {
    requestCount: n,
    medianLeadHours: round2(medianLead),
    p95LeadHours: round2(p95Lead),
    meanLeadHours: round2(meanLead),
    meanActiveReviewHours: round2(sumActive / n),
    meanQueueContentionHours: round2(sumQueue / n),
    meanMeetingBlockWaitHours: round2(sumMeeting / n),
    meanPtoDeferralHours: round2(sumPto / n),
    meanOffHoursWaitHours: round2(sumOff / n),
    meanTotalWaitHours: round2(sumWait / n),
    queueWaitSharePct: round2(queueWaitSharePct),
    activeReviewSharePct: round2(activeReviewSharePct),
    meanInboxBacklogAtReview: round2(meanInboxBacklog),
    rubberStampFatigueRatePct: round2(rubberStampFatigueRatePct),
    rubberStampingErrorCount: errorCount,
    rubberStampingErrorRatePct: round2(rubberStampingErrorRatePct),
    managerApprovalsPer1000: round2(managerApprovalsPer1000),
    managerActiveHoursPer1000: round2(managerActiveHoursPer1000),
    greenLaneAutoClearCount: greenLaneCount,
    greenLaneAutoClearPct: round2((greenLaneCount / n) * 100),
    exceptionHitlCount,
    exceptionHitlPct: round2((exceptionHitlCount / n) * 100),
    irreducibleHumanJudgmentCount: irreducibleSubset.length,
    irreducibleHumanJudgmentEscalationCompliancePct: irreducibleSubset.length > 0
      ? round2((irreducibleCompliant / irreducibleSubset.length) * 100)
      : 100.0
  };

  if (baselineSerialSlice) {
    res.leadTimeCompressionVsSerialOaPct = baselineSerialSlice.meanLeadHours > 0
      ? round2((1 - meanLead / baselineSerialSlice.meanLeadHours) * 100)
      : 0;
    res.medianLeadTimeCompressionVsSerialOaPct = baselineSerialSlice.medianLeadHours > 0
      ? round2((1 - medianLead / baselineSerialSlice.medianLeadHours) * 100)
      : 0;
    res.medianCompressionVsSerialOaX = medianLead > 0
      ? round2(baselineSerialSlice.medianLeadHours / medianLead)
      : 0;
    res.meanCompressionVsSerialOaX = meanLead > 0
      ? round2(baselineSerialSlice.meanLeadHours / meanLead)
      : 0;
    res.managerApprovalsReductionPct = baselineSerialSlice.managerApprovalsPer1000 > 0
      ? round2((1 - managerApprovalsPer1000 / baselineSerialSlice.managerApprovalsPer1000) * 100)
      : 0;
    res.managerHoursSavedPct = baselineSerialSlice.managerActiveHoursPer1000 > 0
      ? round2((1 - managerActiveHoursPer1000 / baselineSerialSlice.managerActiveHoursPer1000) * 100)
      : 0;

    const relManagerLoad = baselineSerialSlice.managerActiveHoursPer1000 > 0
      ? managerActiveHoursPer1000 / baselineSerialSlice.managerActiveHoursPer1000
      : 1.0;
    res.effectiveSpanMultiplier = round2(1 / (LEADERSHIP_FLOOR + (1 - LEADERSHIP_FLOOR) * relManagerLoad));
    res.rawApprovalCapacityMultiplier = managerActiveHoursPer1000 > 0
      ? round2(baselineSerialSlice.managerActiveHoursPer1000 / managerActiveHoursPer1000)
      : 1.0;
  } else {
    res.leadTimeCompressionVsSerialOaPct = 0.0;
    res.medianLeadTimeCompressionVsSerialOaPct = 0.0;
    res.medianCompressionVsSerialOaX = 1.0;
    res.meanCompressionVsSerialOaX = 1.0;
    res.managerApprovalsReductionPct = 0.0;
    res.managerHoursSavedPct = 0.0;
    res.effectiveSpanMultiplier = 1.0;
    res.rawApprovalCapacityMultiplier = 1.0;
  }

  if (baselineCopilotSlice) {
    res.leadTimeCompressionVsCopilotPct = baselineCopilotSlice.meanLeadHours > 0
      ? round2((1 - meanLead / baselineCopilotSlice.meanLeadHours) * 100)
      : 0;
    res.medianLeadTimeCompressionVsCopilotPct = baselineCopilotSlice.medianLeadHours > 0
      ? round2((1 - medianLead / baselineCopilotSlice.medianLeadHours) * 100)
      : 0;
    res.medianCompressionVsCopilotX = medianLead > 0
      ? round2(baselineCopilotSlice.medianLeadHours / medianLead)
      : 0;
    res.meanCompressionVsCopilotX = meanLead > 0
      ? round2(baselineCopilotSlice.meanLeadHours / meanLead)
      : 0;
  } else {
    res.leadTimeCompressionVsCopilotPct = 0.0;
    res.medianLeadTimeCompressionVsCopilotPct = 0.0;
    res.medianCompressionVsCopilotX = 1.0;
    res.meanCompressionVsCopilotX = 1.0;
  }

  return res;
}

export function runFullApprovalBenchmark(requests, dbPath = ':memory:') {
  const startMs = performance.now();
  const ledger = new SqliteApprovalLedger(dbPath);
  ledger.beginTransaction();

  const rawByModel = {};
  const utilizationByModel = {};
  let copilotSurgeInfo = null;

  for (const model of MODELS) {
    const out = simulateApprovalModel(requests, model, ledger);
    rawByModel[model] = out.records;
    utilizationByModel[model] = {
      maxRho: out.utilization.maxRho,
      maxRole: out.utilization.maxRole,
      strictlyStable: out.utilization.strictlyStable
    };
    if (model === 'im_chat_copilot_surge') {
      copilotSurgeInfo = out.surgeOverhead;
    }
  }

  ledger.commitTransaction();
  const sqliteAudit = ledger.verifyIntegrity();
  ledger.close();

  const elapsedMs = round2(performance.now() - startMs);

  const serialOverall = summarizeSlice(rawByModel.traditional_serial_oa, null, null, 1.0);
  const copilotOverall = summarizeSlice(rawByModel.im_chat_copilot_surge, serialOverall, null, COPILOT_SURGE_MULTIPLIER);
  const nexusOverall = summarizeSlice(rawByModel.nexusclaw_hotl_exception_os, serialOverall, copilotOverall, 1.0);

  const buildModelSummary = (modelKey, overall, baseSerial = null, baseCopilot = null, surgeFactor = 1.0) => {
    const tracks = {};
    for (const t of TRACKS) {
      const slice = rawByModel[modelKey].filter(r => r.track === t);
      tracks[t] = summarizeSlice(
        slice,
        baseSerial ? baseSerial.tracks[t] : null,
        baseCopilot ? baseCopilot.tracks[t] : null,
        surgeFactor
      );
    }
    const byTierDepth = {};
    for (const d of TIER_DEPTHS) {
      const key = String(d);
      const slice = rawByModel[modelKey].filter(r => r.tierDepth === d);
      byTierDepth[key] = summarizeSlice(
        slice,
        baseSerial ? baseSerial.byTierDepth[key] : null,
        baseCopilot ? baseCopilot.byTierDepth[key] : null,
        surgeFactor
      );
    }
    return { overall, tracks, byTierDepth };
  };

  const serialReport = buildModelSummary('traditional_serial_oa', serialOverall, null, null, 1.0);
  const copilotReport = buildModelSummary('im_chat_copilot_surge', copilotOverall, serialReport, null, COPILOT_SURGE_MULTIPLIER);
  const nexusReport = buildModelSummary('nexusclaw_hotl_exception_os', nexusOverall, serialReport, copilotReport, 1.0);

  // Build Exception Governance & Irreducible Human-Judgment Audit
  const nexusById = new Map(rawByModel.nexusclaw_hotl_exception_os.map(r => [r.requestId, r]));
  const serialById = new Map(rawByModel.traditional_serial_oa.map(r => [r.requestId, r]));
  const copilotById = new Map(rawByModel.im_chat_copilot_surge.map(r => [r.requestId, r]));

  const irreducibleReqs = requests.filter(r => r.irreducibleHumanJudgment);
  const dualControlReqs = requests.filter(r => r.policyDualControlException);
  const greenLaneReqs = requests.filter(r => r.withinPolicyGreenLane);

  const byJudgmentClass = {};
  for (const cls of IRREDUCIBLE_JUDGMENT_CLASSES) {
    const sub = irreducibleReqs.filter(r => r.humanJudgmentClass === cls);
    const nSub = sub.map(r => nexusById.get(r.requestId));
    const sSub = sub.map(r => serialById.get(r.requestId));
    const cSub = sub.map(r => copilotById.get(r.requestId));
    const compliant = nSub.filter(r => r.escalatedToHuman && !r.greenLaneAutoCleared).length;

    const nLeads = nSub.map(r => r.totalLeadHours).sort((a, b) => a - b);
    const sLeads = sSub.map(r => r.totalLeadHours).sort((a, b) => a - b);
    const cLeads = cSub.map(r => r.totalLeadHours).sort((a, b) => a - b);

    byJudgmentClass[cls] = {
      count: sub.length,
      shareOfAllRequestsPct: round2((sub.length / requests.length) * 100),
      authorityRole: sub[0]?.escalationAuthorityRole || null,
      rationale: sub[0]?.humanJudgmentRationale || null,
      escalatedCount: compliant,
      unauthorizedAutoClosures: sub.length - compliant,
      escalationCompliancePct: round2((compliant / Math.max(1, sub.length)) * 100),
      serialOaMedianLeadHours: round2(quantile(sLeads, 0.50)),
      copilotSurgeMedianLeadHours: round2(quantile(cLeads, 0.50)),
      nexusHitlMedianLeadHours: round2(quantile(nLeads, 0.50)),
      nexusHitlP95LeadHours: round2(quantile(nLeads, 0.95)),
      sampleRequestIds: sub.slice(0, 5).map(r => r.requestId)
    };
  }

  const byTrackAudit = {};
  for (const t of TRACKS) {
    const sub = requests.filter(r => r.track === t);
    const gl = sub.filter(r => r.withinPolicyGreenLane).length;
    const dc = sub.filter(r => r.policyDualControlException).length;
    const ij = sub.filter(r => r.irreducibleHumanJudgment);
    const ijEsc = ij.filter(r => {
      const rec = nexusById.get(r.requestId);
      return rec.escalatedToHuman && !rec.greenLaneAutoCleared;
    }).length;
    byTrackAudit[t] = {
      totalRequests: sub.length,
      greenLaneCount: gl,
      greenLanePct: round2((gl / sub.length) * 100),
      policyDualControlCount: dc,
      policyDualControlPct: round2((dc / sub.length) * 100),
      irreducibleHumanJudgmentCount: ij.length,
      irreducibleHumanJudgmentPct: round2((ij.length / sub.length) * 100),
      irreducibleEscalationCompliancePct: round2((ijEsc / Math.max(1, ij.length)) * 100)
    };
  }

  const glLeads = greenLaneReqs.map(r => nexusById.get(r.requestId).totalLeadHours).sort((a, b) => a - b);
  const ijNexusLeads = irreducibleReqs.map(r => nexusById.get(r.requestId).totalLeadHours).sort((a, b) => a - b);
  const ijSerialLeads = irreducibleReqs.map(r => serialById.get(r.requestId).totalLeadHours).sort((a, b) => a - b);
  const ijCopilotLeads = irreducibleReqs.map(r => copilotById.get(r.requestId).totalLeadHours).sort((a, b) => a - b);
  const totalIrreducibleCompliant = irreducibleReqs.filter(r => {
    const rec = nexusById.get(r.requestId);
    return rec.escalatedToHuman && !rec.greenLaneAutoCleared;
  }).length;

  const exceptionGovernanceAudit = {
    benchmarkId: 'FLG-22',
    totalRequestsEvaluated: requests.length,
    hotlGreenLaneCount: greenLaneReqs.length,
    hotlGreenLanePct: round2((greenLaneReqs.length / requests.length) * 100),
    policyDualControlHitlCount: dualControlReqs.length,
    policyDualControlHitlPct: round2((dualControlReqs.length / requests.length) * 100),
    irreducibleHumanJudgmentCount: irreducibleReqs.length,
    irreducibleHumanJudgmentPct: round2((irreducibleReqs.length / requests.length) * 100),
    totalExceptionHitlCount: dualControlReqs.length + irreducibleReqs.length,
    totalExceptionHitlPct: round2(((dualControlReqs.length + irreducibleReqs.length) / requests.length) * 100),
    irreducibleEscalationCompliancePct: round2((totalIrreducibleCompliant / irreducibleReqs.length) * 100),
    unauthorizedAutoClosures: irreducibleReqs.length - totalIrreducibleCompliant,
    rollbackSnapshotsLogged: sqliteAudit.rollbackSnapshotsVerified,
    latencyComparison: {
      hotlGreenLaneMedianHours: round2(quantile(glLeads, 0.50)),
      hotlGreenLaneMedianMinutes: round2(quantile(glLeads, 0.50) * 60),
      hotlGreenLaneP95Hours: round2(quantile(glLeads, 0.95)),
      irreducibleSerialOaMedianHours: round2(quantile(ijSerialLeads, 0.50)),
      irreducibleCopilotSurgeMedianHours: round2(quantile(ijCopilotLeads, 0.50)),
      irreducibleNexusHitlMedianHours: round2(quantile(ijNexusLeads, 0.50)),
      irreducibleNexusHitlP95Hours: round2(quantile(ijNexusLeads, 0.95)),
      honestBoundaryNote: 'NexusClaw autonomously clears within-policy requests in minutes with pre-write rollback snapshots and SHA-256 lineage, while routing 100% of irreducible human-judgment requests (strategic pricing floor breaches, novel liability clauses, cross-region overrides, VIP escalations, unbudgeted capex tradeoffs) to human executives during business hours.'
    },
    byTrack: byTrackAudit,
    byJudgmentClass
  };

  // Tier Collapse & Copilot Surge Diagnostics
  const tierCollapseDiagnostic = {
    serialOaMedianByTier: Object.fromEntries(TIER_DEPTHS.map(d => [String(d), serialReport.byTierDepth[String(d)].medianLeadHours])),
    copilotSurgeMedianByTier: Object.fromEntries(TIER_DEPTHS.map(d => [String(d), copilotReport.byTierDepth[String(d)].medianLeadHours])),
    nexusHotlMedianByTier: Object.fromEntries(TIER_DEPTHS.map(d => [String(d), nexusReport.byTierDepth[String(d)].medianLeadHours])),
    serialOaMeanByTier: Object.fromEntries(TIER_DEPTHS.map(d => [String(d), serialReport.byTierDepth[String(d)].meanLeadHours])),
    copilotSurgeMeanByTier: Object.fromEntries(TIER_DEPTHS.map(d => [String(d), copilotReport.byTierDepth[String(d)].meanLeadHours])),
    nexusHotlMeanByTier: Object.fromEntries(TIER_DEPTHS.map(d => [String(d), nexusReport.byTierDepth[String(d)].meanLeadHours])),
    serialOaTier5VsTier1MedianMultiplier: round2(
      serialReport.byTierDepth['5'].medianLeadHours / serialReport.byTierDepth['1'].medianLeadHours
    ),
    copilotSurgeTier5VsTier1MedianMultiplier: round2(
      copilotReport.byTierDepth['5'].medianLeadHours / copilotReport.byTierDepth['1'].medianLeadHours
    ),
    monotonicTierCollapseVerified:
      serialReport.byTierDepth['1'].medianLeadHours < serialReport.byTierDepth['2'].medianLeadHours &&
      serialReport.byTierDepth['2'].medianLeadHours < serialReport.byTierDepth['3'].medianLeadHours &&
      serialReport.byTierDepth['3'].medianLeadHours < serialReport.byTierDepth['5'].medianLeadHours &&
      copilotReport.byTierDepth['1'].medianLeadHours < copilotReport.byTierDepth['2'].medianLeadHours &&
      copilotReport.byTierDepth['2'].medianLeadHours < copilotReport.byTierDepth['3'].medianLeadHours &&
      copilotReport.byTierDepth['3'].medianLeadHours < copilotReport.byTierDepth['5'].medianLeadHours
  };

  const copilotSurgeCongestionDiagnostic = {
    volumeSurgeMultiplier: COPILOT_SURGE_MULTIPLIER,
    backgroundSurgeItemsInjected: copilotSurgeInfo.backgroundSurgeItems,
    serialOaMedianLeadHours: serialOverall.medianLeadHours,
    copilotSurgeMedianLeadHours: copilotOverall.medianLeadHours,
    medianLeadDegradationPct: round2((copilotOverall.medianLeadHours / serialOverall.medianLeadHours - 1) * 100),
    serialOaMeanLeadHours: serialOverall.meanLeadHours,
    copilotSurgeMeanLeadHours: copilotOverall.meanLeadHours,
    meanLeadDegradationPct: round2((copilotOverall.meanLeadHours / serialOverall.meanLeadHours - 1) * 100),
    serialOaMeanBacklog: serialOverall.meanInboxBacklogAtReview,
    copilotSurgeMeanBacklog: copilotOverall.meanInboxBacklogAtReview,
    serialOaRubberStampErrorPct: serialOverall.rubberStampingErrorRatePct,
    copilotSurgeRubberStampErrorPct: copilotOverall.rubberStampingErrorRatePct,
    rubberStampErrorIncreasePp: round2(copilotOverall.rubberStampingErrorRatePct - serialOverall.rubberStampingErrorRatePct),
    copilotEffectiveSpanMultiplier: copilotOverall.effectiveSpanMultiplier,
    congestionParadoxConfirmed:
      copilotOverall.medianLeadHours > serialOverall.medianLeadHours &&
      copilotOverall.meanLeadHours > serialOverall.meanLeadHours &&
      copilotOverall.rubberStampingErrorRatePct > serialOverall.rubberStampingErrorRatePct &&
      copilotOverall.effectiveSpanMultiplier < 1.0
  };

  return {
    benchmarkId: 'FLG-22',
    name: 'Multi-Tier Approval Queue Collapse & Manager Span-of-Control Benchmark',
    seed: SEED,
    totalRequests: requests.length,
    totalSimulationsExecuted: requests.length * MODELS.length,
    copilotSurgeBackgroundItems: copilotSurgeInfo.backgroundSurgeItems,
    leadershipFloorReservedPct: round2(LEADERSHIP_FLOOR * 100),
    simulationWallTimeMs: elapsedMs,
    methodologyNote: '100% synthetic reproducible discrete-event multi-server queueing simulation grounded in desensitized enterprise approval topologies (Leading Custom Home Furnishing Enterprise, Leading Medical Device Enterprise, discrete manufacturing ECN/procurement, B2B Quote-to-Cash deal desk, and cross-border retail budget ops). Models Mon-Fri 09:00-17:00 business hours, per-tier manager meeting blocks, PTO deferrals, 1.35x Copilot draft surge contention, and cognitive-fatigue rubber-stamping; contains zero real customer PII or confidential production telemetry.',
    applicabilityBoundary: 'Built for mid-to-large multi-tier enterprises facing multi-level OA approval bottlenecks, manager inbox fatigue, and cross-department coordination latency. Small teams (<25 staff), 1-2 week POCs, or single-team workflow prototypes should adopt lightweight builders such as Dify, Coze, or n8n instead.',
    systems: {
      traditional_serial_oa: serialReport,
      im_chat_copilot_surge: copilotReport,
      nexusclaw_hotl_exception_os: nexusReport
    },
    tier_collapse_diagnostic: tierCollapseDiagnostic,
    copilot_surge_congestion_diagnostic: copilotSurgeCongestionDiagnostic,
    manager_pool_stability_audit: utilizationByModel,
    sqlite_approval_ledger_audit: sqliteAudit,
    irreducible_human_judgment_summary: {
      totalIrreducibleCases: exceptionGovernanceAudit.irreducibleHumanJudgmentCount,
      sharePct: exceptionGovernanceAudit.irreducibleHumanJudgmentPct,
      escalationCompliancePct: exceptionGovernanceAudit.irreducibleEscalationCompliancePct,
      unauthorizedAutoClosures: exceptionGovernanceAudit.unauthorizedAutoClosures,
      byClassCounts: Object.fromEntries(
        Object.entries(byJudgmentClass).map(([k, v]) => [k, v.count])
      )
    },
    exceptionGovernanceAudit
  };
}
