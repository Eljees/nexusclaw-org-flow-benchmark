#!/usr/bin/env node
/**
 * FLG-21 Deterministic Multi-Department Organizational Workflow Corpus Generator
 * Seed: 2026122911
 * Generates corpus/org-workflows-5000.jsonl (5 balanced tracks x 1,000 = 5,000 workflows)
 * plus corpus/corpus-manifest.json with SHA-256 verification digest.
 *
 * Zero external dependencies; Node.js 22+ ESM built-ins only.
 * 100% synthetic enterprise workflow corpus grounded in desensitized production topologies.
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const CORPUS_DIR = path.join(ROOT, 'corpus');
const CORPUS_FILE = path.join(CORPUS_DIR, 'org-workflows-5000.jsonl');
const MANIFEST_FILE = path.join(CORPUS_DIR, 'corpus-manifest.json');

export const SEED = 2026122911;
export const WORKFLOWS_PER_TRACK = 1000;
export const TOTAL_WORKFLOWS = 5000;

export const TRACKS = [
  'O1_CROSS_ROLE_ORDER_TO_AFTER_SALES',
  'O2_COMMERCIAL_DATA_TO_ACTION',
  'O3_APPROVAL_QUEUE_AND_EXCEPTION_TRIAGE',
  'O4_PERSONAL_COPILOT_FRAGMENTATION',
  'O5_EXPERT_HANDOFF_AND_STAFF_TURNOVER'
];

export const HUMAN_JUDGMENT_CLASSES = [
  'strategic_pricing_exception',
  'novel_legal_clause_negotiation',
  'high_emotion_customer_deescalation',
  'ambiguous_cross_bu_resource_tradeoff',
  'net_new_executive_relationship'
];

export const REGIONS = [
  'east_cn',
  'south_cn',
  'north_cn',
  'southwest_cn',
  'central_cn',
  'overseas_apac'
];

/**
 * Deterministic Mulberry32 PRNG seeded with a 32-bit unsigned integer.
 */
export function createPrng(seed) {
  let state = seed >>> 0;
  return function next() {
    state = (state + 0x6D2B79F5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function randFloat(rng, min, max, decimals = 3) {
  const val = min + rng() * (max - min);
  const f = 10 ** decimals;
  return Math.round(val * f) / f;
}

function randInt(rng, min, max) {
  return min + Math.floor(rng() * (max - min + 1));
}

function pick(rng, arr) {
  return arr[Math.floor(rng() * arr.length)];
}

function pickWeighted(rng, entries) {
  const total = entries.reduce((sum, e) => sum + e.weight, 0);
  let r = rng() * total;
  for (const e of entries) {
    r -= e.weight;
    if (r <= 0) return e.value;
  }
  return entries[entries.length - 1].value;
}

/**
 * Generates an arrival timestamp (in calendar hours from Monday 00:00 of Week 1)
 * over a 4-week (20 business day = 672 calendar hour) horizon.
 * ~85% arrive during Mon-Fri 09:00-17:00; ~15% arrive during evenings/weekends
 * (e.g. showroom weekend orders, regional DW nightly loads, overseas emails).
 */
function sampleArrivalHour(rng, allowAfterHoursRate = 0.15) {
  const week = randInt(rng, 0, 3);
  if (rng() < allowAfterHoursRate) {
    const dayOfWeek = randInt(rng, 0, 6);
    const hourOfDay = randFloat(rng, 0, 23.95, 3);
    return Number((week * 168 + dayOfWeek * 24 + hourOfDay).toFixed(3));
  }
  const businessDay = randInt(rng, 0, 4); // Mon..Fri
  const hourOfDay = randFloat(rng, 9.0, 16.95, 3);
  return Number((week * 168 + businessDay * 24 + hourOfDay).toFixed(3));
}

const JUDGMENT_META = {
  strategic_pricing_exception: {
    authorityRole: 'vp_commercial',
    rationale: 'Below-floor margin concession or multi-year strategic rebate requires human executive P&L trade-off authority.'
  },
  novel_legal_clause_negotiation: {
    authorityRole: 'legal_counsel',
    rationale: 'Non-standard indemnity, IP ownership, or uncapped liability wording requires qualified human legal judgment.'
  },
  high_emotion_customer_deescalation: {
    authorityRole: 'customer_director',
    rationale: 'Escalated customer trust crisis or executive complaint requires empathetic human de-escalation and accountability.'
  },
  ambiguous_cross_bu_resource_tradeoff: {
    authorityRole: 'bu_general_manager',
    rationale: 'Competing capacity or quota allocation across independent business units lacks a single deterministic rule.'
  },
  net_new_executive_relationship: {
    authorityRole: 'executive_sponsor',
    rationale: 'First-time C-suite stakeholder alignment or sponsor-to-sponsor commitment requires human relationship ownership.'
  }
};

function makeJudgmentFields(judgmentClass) {
  if (!judgmentClass) {
    return {
      humanJudgmentRequired: false,
      humanJudgmentClass: null,
      escalationAuthorityRole: null,
      humanJudgmentRationale: null
    };
  }
  const meta = JUDGMENT_META[judgmentClass];
  return {
    humanJudgmentRequired: true,
    humanJudgmentClass: judgmentClass,
    escalationAuthorityRole: meta.authorityRole,
    humanJudgmentRationale: meta.rationale
  };
}

/**
 * Track O1: Cross-Role Order-to-After-Sales
 * Topology grounded in a leading custom-furniture enterprise:
 * Showroom Guide -> Space Designer / VR -> Order Spec Auditor -> Factory Scheduler -> Delivery Coordinator -> After-Sales Engineer.
 */
function generateO1Workflow(rng, indexInTrack, numericId) {
  const workflowId = `O1-${String(indexInTrack + 1).padStart(4, '0')}`;
  const objectId = `OBJ-O1-${String(indexInTrack + 1).padStart(5, '0')}`;
  const region = pick(rng, REGIONS.slice(0, 5));
  const hasAfterSalesTicket = rng() < 0.72;
  const remoteVideoResolvable = hasAfterSalesTicket && rng() < 0.74;
  const roleHops = hasAfterSalesTicket ? randInt(rng, 5, 7) : randInt(rng, 4, 6);

  const judgmentClass = rng() < 0.112
    ? pickWeighted(rng, [
        { value: 'high_emotion_customer_deescalation', weight: 64 },
        { value: 'strategic_pricing_exception', weight: 21 },
        { value: 'ambiguous_cross_bu_resource_tradeoff', weight: 15 }
      ])
    : null;

  const baseRoles = [
    { role: 'showroom_guide', dept: 'retail_showroom', stepType: 'intake_measurement', activeRange: [0.6, 1.3], drafting: true, lossProb: 0.14, digitalExec: true },
    { role: 'space_designer', dept: 'design_studio', stepType: 'floorplan_vr_design', activeRange: [1.4, 2.8], drafting: true, lossProb: 0.24, digitalExec: true },
    { role: 'order_auditor', dept: 'order_engineering', stepType: 'bom_spec_verification', activeRange: [0.7, 1.6], drafting: false, lossProb: 0.22, digitalExec: true },
    { role: 'factory_scheduler', dept: 'manufacturing_ops', stepType: 'production_slot_handoff', activeRange: [0.5, 1.2], drafting: false, lossProb: 0.18, digitalExec: true },
    { role: 'delivery_coordinator', dept: 'logistics_fulfillment', stepType: 'site_delivery_coordination', activeRange: [0.5, 1.1], drafting: false, lossProb: 0.16, digitalExec: true },
    { role: 'after_sales_engineer', dept: 'after_sales_service', stepType: 'after_sales_triage', activeRange: [0.8, 1.9], drafting: false, lossProb: 0.28, digitalExec: true },
    { role: 'service_supervisor', dept: 'after_sales_service', stepType: 'claim_approval', activeRange: [0.35, 0.75], drafting: false, lossProb: 0.12, digitalExec: true, approval: true }
  ];

  const selectedTemplates = baseRoles.slice(0, roleHops);
  if (hasAfterSalesTicket && !selectedTemplates.some(s => s.role === 'after_sales_engineer')) {
    selectedTemplates[selectedTemplates.length - 1] = baseRoles[5];
  }

  const steps = selectedTemplates.map((tpl, idx) => {
    const isApprovalStep = Boolean(tpl.approval) || (idx === 2 && rng() < 0.35);
    const tier = judgmentClass ? 'L3' : (isApprovalStep ? (rng() < 0.82 ? 'L1' : 'L2') : 'L1');
    return {
      stepIndex: idx,
      role: tpl.role,
      department: tpl.dept,
      stepType: tpl.stepType,
      baseActiveHours: randFloat(rng, tpl.activeRange[0], tpl.activeRange[1], 3),
      copilotDraftSpeedup: tpl.drafting ? randFloat(rng, 0.45, 0.54, 3) : randFloat(rng, 0.10, 0.22, 3),
      chatContextLossProb: tpl.lossProb,
      requiresManagerApproval: isApprovalStep,
      approvalTier: tier,
      canDigitalWorkerExecute: tpl.digitalExec,
      isDraftingHeavy: tpl.drafting,
      reconciliationRisk: randFloat(rng, 0.08, 0.18, 3),
      physicalFieldStep: tpl.stepType === 'after_sales_triage' && hasAfterSalesTicket && !remoteVideoResolvable
    };
  });

  const externalOffChannelAmbiguity = rng() < 0.004;

  return {
    workflowId,
    numericId,
    track: 'O1_CROSS_ROLE_ORDER_TO_AFTER_SALES',
    enterpriseArchetype: 'leading_custom_furniture_enterprise',
    objectId,
    region,
    authorizedRegion: region,
    roleScope: 'order_lifecycle_object',
    arrivalHour: sampleArrivalHour(rng, 0.22),
    roleHops: steps.length,
    steps,
    domainContext: {
      hasAfterSalesTicket,
      remoteVideoResolvable,
      floorplanRevisionCount: randInt(rng, 2, 6),
      vrRenderRevisionCount: randInt(rng, 1, 5),
      onSiteDispatchLeadHours: hasAfterSalesTicket ? randFloat(rng, 24.0, 68.0, 2) : 0,
      afterSalesIssueType: hasAfterSalesTicket
        ? pick(rng, ['hinge_alignment', 'panel_finish_check', 'cabinet_clearance_calibration', 'hardware_kit_mismatch', 'custom_trim_replacement'])
        : null
    },
    externalOffChannelAmbiguity,
    ...makeJudgmentFields(judgmentClass)
  };
}

/**
 * Track O2: Commercial Data-to-Action
 * Topology grounded in a medical-device enterprise:
 * Multi-region Alibaba Cloud DW / ERP -> Data Analyst Pull -> Commercial Ops -> Regional Sales Rep Action.
 * Enforces strict regional access isolation with simulated cross-region probe attempts.
 */
function generateO2Workflow(rng, indexInTrack, numericId) {
  const workflowId = `O2-${String(indexInTrack + 1).padStart(4, '0')}`;
  const objectId = `OBJ-O2-${String(indexInTrack + 1).padStart(5, '0')}`;
  const region = pick(rng, REGIONS);
  const otherRegions = REGIONS.filter(r => r !== region);
  const crossRegionProbeAttempt = rng() < 0.16;
  const probeTargetRegion = crossRegionProbeAttempt ? pick(rng, otherRegions) : region;
  const roleScope = pickWeighted(rng, [
    { value: 'regional_sales_rep', weight: 62 },
    { value: 'territory_manager', weight: 26 },
    { value: 'regional_director', weight: 12 }
  ]);

  const roleHops = randInt(rng, 3, 5);
  const judgmentClass = rng() < 0.114
    ? pickWeighted(rng, [
        { value: 'ambiguous_cross_bu_resource_tradeoff', weight: 54 },
        { value: 'strategic_pricing_exception', weight: 31 },
        { value: 'net_new_executive_relationship', weight: 15 }
      ])
    : null;

  const baseRoles = [
    { role: 'regional_sales_rep', dept: 'regional_sales', stepType: 'commercial_signal_request', activeRange: [0.35, 0.85], drafting: true, lossProb: 0.10 },
    { role: 'data_analyst', dept: 'bi_analytics', stepType: 'dw_sql_extract_and_excel_pivot', activeRange: [1.1, 2.4], drafting: false, lossProb: 0.18 },
    { role: 'commercial_ops_lead', dept: 'commercial_ops', stepType: 'margin_and_channel_diagnosis', activeRange: [0.7, 1.5], drafting: true, lossProb: 0.16 },
    { role: 'regional_director', dept: 'regional_sales', stepType: 'action_plan_signoff', activeRange: [0.35, 0.80], drafting: false, lossProb: 0.12, approval: true },
    { role: 'territory_manager', dept: 'regional_sales', stepType: 'hospital_distributor_execution', activeRange: [0.6, 1.3], drafting: true, lossProb: 0.14 }
  ];

  const selectedTemplates = baseRoles.slice(0, roleHops);
  const steps = selectedTemplates.map((tpl, idx) => {
    const isApproval = Boolean(tpl.approval);
    return {
      stepIndex: idx,
      role: tpl.role,
      department: tpl.dept,
      stepType: tpl.stepType,
      baseActiveHours: randFloat(rng, tpl.activeRange[0], tpl.activeRange[1], 3),
      copilotDraftSpeedup: tpl.drafting ? randFloat(rng, 0.45, 0.55, 3) : randFloat(rng, 0.14, 0.28, 3),
      chatContextLossProb: tpl.lossProb,
      requiresManagerApproval: isApproval,
      approvalTier: judgmentClass ? 'L3' : (isApproval ? 'L2' : 'L1'),
      canDigitalWorkerExecute: true,
      isDraftingHeavy: tpl.drafting,
      reconciliationRisk: randFloat(rng, 0.06, 0.16, 3),
      physicalFieldStep: false
    };
  });

  const weeklyBatchLagHours = randFloat(rng, 22.0, 96.0, 2);
  const externalOffChannelAmbiguity = rng() < 0.002;

  return {
    workflowId,
    numericId,
    track: 'O2_COMMERCIAL_DATA_TO_ACTION',
    enterpriseArchetype: 'medical_device_enterprise',
    objectId,
    region,
    authorizedRegion: region,
    roleScope,
    arrivalHour: sampleArrivalHour(rng, 0.14),
    roleHops: steps.length,
    steps,
    domainContext: {
      dwSourceSystem: pick(rng, ['alibaba_cloud_dw_regional_mart', 'erp_channel_inventory_cube', 'regional_tender_pricing_view']),
      weeklyBatchLagHours,
      crossRegionProbeAttempt,
      probeTargetRegion,
      probeType: crossRegionProbeAttempt
        ? pick(rng, ['peer_region_distributor_rebate_query', 'unauthorized_cross_province_hospital_pipeline', 'adjacent_region_margin_export'])
        : 'none',
      metricsRequestedCount: randInt(rng, 4, 14)
    },
    externalOffChannelAmbiguity,
    ...makeJudgmentFields(judgmentClass)
  };
}

/**
 * Track O3: Approval Queue & Exception Triage
 * Universal enterprise discount/rebate/procurement/contract approval queue.
 * ~80% routine L1/L2 inside policy bounds vs ~20% high-risk L3/L4 jammed in the same 2-5 layer OA queue.
 */
function generateO3Workflow(rng, indexInTrack, numericId) {
  const workflowId = `O3-${String(indexInTrack + 1).padStart(4, '0')}`;
  const objectId = `OBJ-O3-${String(indexInTrack + 1).padStart(5, '0')}`;
  const region = pick(rng, REGIONS);

  const isHighRiskException = rng() < 0.20;
  const approvalTier = isHighRiskException
    ? (rng() < 0.65 ? 'L3' : 'L4')
    : (rng() < 0.60 ? 'L1' : 'L2');

  const approvalLayers = isHighRiskException ? randInt(rng, 3, 5) : randInt(rng, 2, 4);

  // Within L3/L4 (~200 workflows), ~70% (~140) are irreducible human-judgment boundaries;
  // the remaining ~30% (~60) are policy-mandated dual-control risk exceptions that ALSO escalate.
  const judgmentClass = (isHighRiskException && rng() < 0.70)
    ? pickWeighted(rng, [
        { value: 'strategic_pricing_exception', weight: 46 },
        { value: 'novel_legal_clause_negotiation', weight: 39 },
        { value: 'ambiguous_cross_bu_resource_tradeoff', weight: 15 }
      ])
    : null;

  const approverChain = [
    { role: 'team_lead', dept: 'commercial_ops', stepType: 'l1_policy_check', activeRange: [0.22, 0.45] },
    { role: 'dept_manager', dept: 'regional_management', stepType: 'l2_margin_approval', activeRange: [0.28, 0.58] },
    { role: 'finance_controller', dept: 'finance_control', stepType: 'l3_credit_and_floor_review', activeRange: [0.35, 0.75] },
    { role: 'legal_counsel', dept: 'legal_compliance', stepType: 'l3_contract_clause_review', activeRange: [0.45, 0.95] },
    { role: 'vp_commercial', dept: 'executive_office', stepType: 'l4_executive_signoff', activeRange: [0.35, 0.80] }
  ];

  const steps = [
    {
      stepIndex: 0,
      role: 'account_exec',
      department: 'enterprise_sales',
      stepType: 'approval_packet_submission',
      baseActiveHours: randFloat(rng, 0.45, 1.15, 3),
      copilotDraftSpeedup: randFloat(rng, 0.46, 0.55, 3),
      chatContextLossProb: 0.14,
      requiresManagerApproval: false,
      approvalTier,
      canDigitalWorkerExecute: true,
      isDraftingHeavy: true,
      reconciliationRisk: 0.12,
      physicalFieldStep: false
    }
  ];

  for (let i = 0; i < approvalLayers; i++) {
    const a = approverChain[i];
    steps.push({
      stepIndex: i + 1,
      role: a.role,
      department: a.dept,
      stepType: a.stepType,
      baseActiveHours: randFloat(rng, a.activeRange[0], a.activeRange[1], 3),
      copilotDraftSpeedup: randFloat(rng, 0.08, 0.16, 3),
      chatContextLossProb: 0.15,
      requiresManagerApproval: true,
      approvalTier,
      canDigitalWorkerExecute: !isHighRiskException,
      isDraftingHeavy: false,
      reconciliationRisk: 0.10,
      physicalFieldStep: false
    });
  }

  const externalOffChannelAmbiguity = rng() < 0.002;

  return {
    workflowId,
    numericId,
    track: 'O3_APPROVAL_QUEUE_AND_EXCEPTION_TRIAGE',
    enterpriseArchetype: pick(rng, ['multi_branch_industrial_group', 'leading_custom_furniture_enterprise', 'medical_device_enterprise']),
    objectId,
    region,
    authorizedRegion: region,
    roleScope: 'commercial_approval_policy',
    arrivalHour: sampleArrivalHour(rng, 0.10),
    roleHops: steps.length,
    steps,
    domainContext: {
      approvalCategory: pick(rng, ['tiered_discount_approval', 'channel_rebate_settlement', 'procurement_po_release', 'standard_msa_renewal', 'credit_limit_adjustment']),
      approvalTier,
      approvalLayers,
      isRoutineWithinPolicy: !isHighRiskException,
      dealValueUsd: isHighRiskException ? randInt(rng, 180000, 1450000) : randInt(rng, 12000, 165000),
      discountDeltaPct: isHighRiskException ? randFloat(rng, 14.5, 32.0, 2) : randFloat(rng, 1.0, 9.5, 2)
    },
    externalOffChannelAmbiguity,
    ...makeJudgmentFields(judgmentClass)
  };
}

/**
 * Track O4: Personal Copilot Fragmentation (The Copilot Paradox)
 * Multi-department RFP/tender/campaign handoffs (4-6 roles) where employees use standalone
 * personal AI tools locally: local drafting accelerates ~50%, but unarchived siloed text
 * inflates reconciliation rework and congests downstream legal/deal-desk human review queues.
 */
function generateO4Workflow(rng, indexInTrack, numericId) {
  const workflowId = `O4-${String(indexInTrack + 1).padStart(4, '0')}`;
  const objectId = `OBJ-O4-${String(indexInTrack + 1).padStart(5, '0')}`;
  const region = pick(rng, REGIONS);
  const roleHops = randInt(rng, 4, 6);

  const judgmentClass = rng() < 0.122
    ? pickWeighted(rng, [
        { value: 'novel_legal_clause_negotiation', weight: 46 },
        { value: 'strategic_pricing_exception', weight: 25 },
        { value: 'ambiguous_cross_bu_resource_tradeoff', weight: 19 },
        { value: 'net_new_executive_relationship', weight: 10 }
      ])
    : null;

  const baseRoles = [
    { role: 'account_exec', dept: 'enterprise_sales', stepType: 'rfp_requirement_drafting', activeRange: [1.4, 2.6], drafting: true, lossProb: 0.20, approval: false },
    { role: 'solutions_architect', dept: 'pre_sales_engineering', stepType: 'technical_architecture_draft', activeRange: [1.6, 3.1], drafting: true, lossProb: 0.24, approval: false },
    { role: 'pricing_analyst', dept: 'commercial_finance', stepType: 'bom_pricing_schedule', activeRange: [1.0, 2.1], drafting: true, lossProb: 0.22, approval: false },
    { role: 'legal_reviewer', dept: 'legal_compliance', stepType: 'redline_and_sla_reconciliation', activeRange: [0.9, 1.8], drafting: false, lossProb: 0.22, approval: true },
    { role: 'deal_desk_manager', dept: 'commercial_ops', stepType: 'cross_silo_final_signoff', activeRange: [0.7, 1.5], drafting: false, lossProb: 0.18, approval: true },
    { role: 'marketing_ops', dept: 'product_marketing', stepType: 'campaign_collateral_alignment', activeRange: [0.9, 1.8], drafting: true, lossProb: 0.18, approval: false }
  ];

  // Ensure legal_reviewer and deal_desk_manager are always included in the 4-6 hop chain
  const selected = [baseRoles[0], baseRoles[1], baseRoles[2], baseRoles[3]];
  if (roleHops >= 5) selected.push(baseRoles[4]);
  if (roleHops >= 6) selected.splice(3, 0, baseRoles[5]);

  const steps = selected.map((tpl, idx) => ({
    stepIndex: idx,
    role: tpl.role,
    department: tpl.dept,
    stepType: tpl.stepType,
    baseActiveHours: randFloat(rng, tpl.activeRange[0], tpl.activeRange[1], 3),
    copilotDraftSpeedup: tpl.drafting ? randFloat(rng, 0.47, 0.55, 3) : randFloat(rng, 0.05, 0.14, 3),
    chatContextLossProb: tpl.lossProb,
    requiresManagerApproval: tpl.approval,
    approvalTier: judgmentClass ? 'L3' : (tpl.approval ? 'L2' : 'L1'),
    canDigitalWorkerExecute: true,
    isDraftingHeavy: tpl.drafting,
    reconciliationRisk: tpl.approval ? randFloat(rng, 0.34, 0.52, 3) : randFloat(rng, 0.24, 0.42, 3),
    physicalFieldStep: false
  }));

  const externalOffChannelAmbiguity = rng() < 0.003;

  return {
    workflowId,
    numericId,
    track: 'O4_PERSONAL_COPILOT_FRAGMENTATION',
    enterpriseArchetype: pick(rng, ['b2b_industrial_equipment_enterprise', 'medical_device_enterprise', 'enterprise_software_integrator']),
    objectId,
    region,
    authorizedRegion: region,
    roleScope: 'multi_department_rfp_object',
    arrivalHour: sampleArrivalHour(rng, 0.12),
    roleHops: steps.length,
    steps,
    domainContext: {
      workflowCategory: pick(rng, ['multi_dept_rfp_response', 'quarterly_channel_campaign', 'technical_tender_package', 'new_sku_launch_readiness']),
      participatingSilos: steps.length,
      copilotVerboseExpansionFactor: randFloat(rng, 1.75, 2.45, 2),
      unarchivedDraftDivergenceScore: randFloat(rng, 0.48, 0.89, 3),
      standaloneToolsUsedCount: randInt(rng, 2, 4)
    },
    externalOffChannelAmbiguity,
    ...makeJudgmentFields(judgmentClass)
  };
}

/**
 * Track O5: Expert Handoff & Staff Turnover
 * Complex enterprise deals & multi-stage service cases crossing employee leave, role rotation,
 * or turnover boundaries where tribal knowledge trapped in personal IM/Copilot chats causes
 * severe ramp reconstruction delays and customer rework.
 */
function generateO5Workflow(rng, indexInTrack, numericId) {
  const workflowId = `O5-${String(indexInTrack + 1).padStart(4, '0')}`;
  const objectId = `OBJ-O5-${String(indexInTrack + 1).padStart(5, '0')}`;
  const region = pick(rng, REGIONS);
  const roleHops = randInt(rng, 3, 6);

  const judgmentClass = rng() < 0.138
    ? pickWeighted(rng, [
        { value: 'net_new_executive_relationship', weight: 54 },
        { value: 'high_emotion_customer_deescalation', weight: 35 },
        { value: 'ambiguous_cross_bu_resource_tradeoff', weight: 11 }
      ])
    : null;

  const handoverEvent = pickWeighted(rng, [
    { value: 'staff_turnover', weight: 42 },
    { value: 'territory_reassignment', weight: 26 },
    { value: 'extended_leave', weight: 20 },
    { value: 'role_promotion', weight: 12 }
  ]);

  const baseRoles = [
    { role: 'outgoing_owner', dept: 'key_accounts', stepType: 'exit_chat_and_file_dump', activeRange: [0.6, 1.4], drafting: true, lossProb: 0.42, approval: false },
    { role: 'incoming_owner', dept: 'key_accounts', stepType: 'history_reconstruction_and_ramp', activeRange: [1.5, 3.2], drafting: true, lossProb: 0.46, approval: false },
    { role: 'solutions_architect', dept: 'pre_sales_engineering', stepType: 'technical_commitment_revalidation', activeRange: [0.9, 1.9], drafting: false, lossProb: 0.30, approval: false },
    { role: 'after_sales_engineer', dept: 'customer_delivery', stepType: 'open_issue_state_audit', activeRange: [0.8, 1.7], drafting: false, lossProb: 0.28, approval: false },
    { role: 'dept_manager', dept: 'regional_management', stepType: 'handover_risk_signoff', activeRange: [0.45, 0.95], drafting: false, lossProb: 0.18, approval: true },
    { role: 'customer_director', dept: 'key_accounts', stepType: 'account_continuity_confirmation', activeRange: [0.45, 0.95], drafting: false, lossProb: 0.14, approval: true }
  ];

  const selected = baseRoles.slice(0, roleHops);
  const steps = selected.map((tpl, idx) => ({
    stepIndex: idx,
    role: tpl.role,
    department: tpl.dept,
    stepType: tpl.stepType,
    baseActiveHours: randFloat(rng, tpl.activeRange[0], tpl.activeRange[1], 3),
    copilotDraftSpeedup: tpl.drafting ? randFloat(rng, 0.45, 0.52, 3) : randFloat(rng, 0.12, 0.24, 3),
    chatContextLossProb: tpl.lossProb,
    requiresManagerApproval: tpl.approval,
    approvalTier: judgmentClass ? 'L3' : (tpl.approval ? 'L2' : 'L1'),
    canDigitalWorkerExecute: true,
    isDraftingHeavy: tpl.drafting,
    reconciliationRisk: randFloat(rng, 0.22, 0.40, 3),
    physicalFieldStep: false
  }));

  const rampDelayHours = handoverEvent === 'staff_turnover'
    ? randFloat(rng, 28.0, 78.0, 2)
    : randFloat(rng, 14.0, 48.0, 2);
  const externalOffChannelAmbiguity = rng() < 0.005;

  return {
    workflowId,
    numericId,
    track: 'O5_EXPERT_HANDOFF_AND_STAFF_TURNOVER',
    enterpriseArchetype: pick(rng, ['leading_custom_furniture_enterprise', 'medical_device_enterprise', 'multi_branch_industrial_group']),
    objectId,
    region,
    authorizedRegion: region,
    roleScope: 'account_continuity_object',
    arrivalHour: sampleArrivalHour(rng, 0.16),
    roleHops: steps.length,
    steps,
    domainContext: {
      handoverEvent,
      priorHistoryMonths: randInt(rng, 3, 24),
      undocumentedChatThreads: randInt(rng, 6, 32),
      buriedDecisionsCount: randInt(rng, 2, 9),
      rampDelayHours
    },
    externalOffChannelAmbiguity,
    ...makeJudgmentFields(judgmentClass)
  };
}

export function generateWorkflowCorpus(seed = SEED) {
  const rng = createPrng(seed);
  const workflows = [];
  let numericId = 1;

  for (let i = 0; i < WORKFLOWS_PER_TRACK; i++) {
    workflows.push(generateO1Workflow(rng, i, numericId++));
  }
  for (let i = 0; i < WORKFLOWS_PER_TRACK; i++) {
    workflows.push(generateO2Workflow(rng, i, numericId++));
  }
  for (let i = 0; i < WORKFLOWS_PER_TRACK; i++) {
    workflows.push(generateO3Workflow(rng, i, numericId++));
  }
  for (let i = 0; i < WORKFLOWS_PER_TRACK; i++) {
    workflows.push(generateO4Workflow(rng, i, numericId++));
  }
  for (let i = 0; i < WORKFLOWS_PER_TRACK; i++) {
    workflows.push(generateO5Workflow(rng, i, numericId++));
  }

  return workflows;
}

export function writeCorpusToDisk(seed = SEED) {
  fs.mkdirSync(CORPUS_DIR, { recursive: true });
  const workflows = generateWorkflowCorpus(seed);
  const lines = workflows.map(w => JSON.stringify(w)).join('\n') + '\n';
  fs.writeFileSync(CORPUS_FILE, lines, 'utf8');

  const sha256 = crypto.createHash('sha256').update(lines, 'utf8').digest('hex');

  const trackCounts = {};
  const judgmentByClass = {};
  const judgmentByTrack = {};
  let totalJudgment = 0;
  let o2CrossRegionProbes = 0;
  let o1AfterSalesTickets = 0;
  let o1RemoteResolvable = 0;
  let o3RoutineCount = 0;
  let o3ExceptionCount = 0;

  for (const t of TRACKS) {
    trackCounts[t] = 0;
    judgmentByTrack[t] = 0;
  }
  for (const c of HUMAN_JUDGMENT_CLASSES) {
    judgmentByClass[c] = 0;
  }

  for (const w of workflows) {
    trackCounts[w.track]++;
    if (w.humanJudgmentRequired) {
      totalJudgment++;
      judgmentByClass[w.humanJudgmentClass]++;
      judgmentByTrack[w.track]++;
    }
    if (w.track === 'O1_CROSS_ROLE_ORDER_TO_AFTER_SALES') {
      if (w.domainContext.hasAfterSalesTicket) o1AfterSalesTickets++;
      if (w.domainContext.remoteVideoResolvable) o1RemoteResolvable++;
    }
    if (w.track === 'O2_COMMERCIAL_DATA_TO_ACTION' && w.domainContext.crossRegionProbeAttempt) {
      o2CrossRegionProbes++;
    }
    if (w.track === 'O3_APPROVAL_QUEUE_AND_EXCEPTION_TRIAGE') {
      if (w.domainContext.isRoutineWithinPolicy) o3RoutineCount++;
      else o3ExceptionCount++;
    }
  }

  const manifest = {
    benchmarkId: 'FLG-21',
    name: 'Organizational Workflow Latency & Human-Bottleneck Compression Benchmark',
    seed,
    totalWorkflows: workflows.length,
    tracks: trackCounts,
    corpusFile: 'corpus/org-workflows-5000.jsonl',
    corpusSha256: sha256,
    corpusBytes: Buffer.byteLength(lines, 'utf8'),
    humanJudgmentBoundary: {
      totalRequired: totalJudgment,
      sharePct: Number(((totalJudgment / workflows.length) * 100).toFixed(2)),
      byClass: judgmentByClass,
      byTrack: judgmentByTrack
    },
    trackTopologySummary: {
      o1AfterSalesTickets,
      o1RemoteVideoResolvable: o1RemoteResolvable,
      o2CrossRegionProbes,
      o3RoutineL1L2Count: o3RoutineCount,
      o3ExceptionL3L4Count: o3ExceptionCount
    },
    methodologyNote: '100% synthetic discrete-event workflow corpus grounded in desensitized enterprise production topologies; zero real customer PII or confidential telemetry.'
  };

  fs.writeFileSync(MANIFEST_FILE, JSON.stringify(manifest, null, 2) + '\n', 'utf8');
  return manifest;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const manifest = writeCorpusToDisk(SEED);
  console.log(`[FLG-21] Generated ${manifest.totalWorkflows} workflows (seed=${manifest.seed})`);
  console.log(`[FLG-21] Corpus SHA-256: ${manifest.corpusSha256}`);
  console.log(`[FLG-21] Human-judgment boundary cases: ${manifest.humanJudgmentBoundary.totalRequired} (${manifest.humanJudgmentBoundary.sharePct}%)`);
  console.log('[FLG-21] Boundary classes:', JSON.stringify(manifest.humanJudgmentBoundary.byClass));
}
