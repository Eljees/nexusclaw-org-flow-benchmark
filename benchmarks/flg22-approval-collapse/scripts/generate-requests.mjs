#!/usr/bin/env node
/**
 * FLG-22 Deterministic Enterprise Approval Request Corpus Generator
 * Seed: 2026123022
 * Generates:
 *   - corpus/approval-requests-6000.jsonl (5 balanced tracks x 1,200 = 6,000 workflows)
 *   - corpus/corpus-manifest.json (SHA-256 verification digest & stratification counts)
 *
 * Zero external dependencies; Node.js 22+ ESM built-ins only.
 * 100% synthetic reproducible corpus grounded in desensitized enterprise approval topologies.
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const CORPUS_DIR = path.join(ROOT, 'corpus');
const CORPUS_FILE = path.join(CORPUS_DIR, 'approval-requests-6000.jsonl');
const MANIFEST_FILE = path.join(CORPUS_DIR, 'corpus-manifest.json');

export const SEED = 2026123022;
export const REQUESTS_PER_TRACK = 1200;
export const TOTAL_REQUESTS = 6000;
export const TIER_DEPTHS = [1, 2, 3, 5];

export const TRACKS = [
  'A1_CUSTOM_HOME_DISCOUNT_CHANGE',
  'A2_MEDICAL_REGIONAL_PROMO_QUOTA',
  'A3_MFG_ECN_URGENT_PROCUREMENT',
  'A4_B2B_Q2C_DEAL_DESK',
  'A5_CROSSBORDER_OPS_BUDGET'
];

export const IRREDUCIBLE_JUDGMENT_CLASSES = [
  'strategic_pricing_floor_breach',
  'novel_liability_clause',
  'cross_region_policy_override',
  'high_emotion_vip_escalation',
  'unbudgeted_capex_tradeoff'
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
 * Arrival timestamp in calendar hours from Monday 00:00 of Week 1 across a 4-week
 * (20 business day = 672 calendar hour) horizon.
 * ~84% arrive Mon-Fri 09:00-17:00; ~16% arrive evenings/weekends (showrooms, cross-border ops, night plant shifts).
 */
function sampleArrivalHour(rng, afterHoursRate = 0.16) {
  const week = randInt(rng, 0, 3);
  if (rng() < afterHoursRate) {
    const dayOfWeek = randInt(rng, 0, 6);
    const hourOfDay = randFloat(rng, 0, 23.95, 3);
    return Number((week * 168 + dayOfWeek * 24 + hourOfDay).toFixed(3));
  }
  const businessDay = randInt(rng, 0, 4);
  const hourOfDay = randFloat(rng, 9.0, 16.95, 3);
  return Number((week * 168 + businessDay * 24 + hourOfDay).toFixed(3));
}

export const JUDGMENT_METADATA = {
  strategic_pricing_floor_breach: {
    authorityRole: 'vp_commercial',
    rationale: 'Discount or multi-quarter rebate breaches margin floor and requires executive P&L trade-off ownership.'
  },
  novel_liability_clause: {
    authorityRole: 'legal_counsel',
    rationale: 'Bespoke indemnity, uncapped consequential damages, or non-standard IP clause requires human legal counsel.'
  },
  cross_region_policy_override: {
    authorityRole: 'bu_general_manager',
    rationale: 'Cross-territory quota transfer or channel conflict exception requires cross-BU general manager accountability.'
  },
  high_emotion_vip_escalation: {
    authorityRole: 'customer_director',
    rationale: 'Escalated executive complaint or key-account trust crisis requires empathetic human relationship resolution.'
  },
  unbudgeted_capex_tradeoff: {
    authorityRole: 'cfo_office',
    rationale: 'Unbudgeted capital outlay or cross-quarter working-capital reallocation requires CFO office fiduciary judgment.'
  }
};

const TRACK_CONFIGS = {
  A1_CUSTOM_HOME_DISCOUNT_CHANGE: {
    prefix: 'A1',
    archetype: 'leading_custom_home_furnishing_enterprise',
    ontologyObjectType: 'CustomOrderChangeRequest',
    afterHoursRate: 0.24,
    tierWeights: [
      { value: 1, weight: 25 },
      { value: 2, weight: 28 },
      { value: 3, weight: 27 },
      { value: 5, weight: 20 }
    ],
    l1Role: 'l1_showroom_lead',
    l2Role: 'l2_regional_ops_mgr',
    l3Role: 'l3_finance_controller',
    l4Role: 'l4_legal_risk_reviewer',
    l5Role: 'l5_vp_commercial',
    categories: [
      'non_standard_cabinet_discount',
      'post_measurement_bom_change_order',
      'vip_showroom_bundle_concession',
      'rush_factory_slot_override',
      'after_sales_goodwill_panel_remake'
    ],
    judgmentWeights: [
      { value: 'strategic_pricing_floor_breach', weight: 46 },
      { value: 'high_emotion_vip_escalation', weight: 38 },
      { value: 'cross_region_policy_override', weight: 16 }
    ],
    defectTypes: [
      'stacked_coupon_exceeds_margin_guardrail',
      'outdated_vr_bom_dimension_mismatch',
      'unverified_hardware_sku_substitution',
      'missing_customer_signed_change_addendum'
    ],
    baseJudgmentRate: 0.125,
    dualControlRate: 0.015
  },
  A2_MEDICAL_REGIONAL_PROMO_QUOTA: {
    prefix: 'A2',
    archetype: 'leading_medical_device_enterprise',
    ontologyObjectType: 'RegionalPromoQuotaObject',
    afterHoursRate: 0.14,
    tierWeights: [
      { value: 1, weight: 22 },
      { value: 2, weight: 29 },
      { value: 3, weight: 29 },
      { value: 5, weight: 20 }
    ],
    l1Role: 'l1_territory_lead',
    l2Role: 'l2_clinical_commercial_mgr',
    l3Role: 'l3_finance_controller',
    l4Role: 'l4_legal_risk_reviewer',
    l5Role: 'l5_vp_commercial',
    categories: [
      'regional_distributor_promo_quota',
      'hospital_clinical_demo_unit_loan',
      'tender_tier_rebate_alignment',
      'regional_conference_sponsorship_cap',
      'expired_lot_exchange_authorization'
    ],
    judgmentWeights: [
      { value: 'cross_region_policy_override', weight: 48 },
      { value: 'strategic_pricing_floor_breach', weight: 28 },
      { value: 'novel_liability_clause', weight: 24 }
    ],
    defectTypes: [
      'cross_region_quota_boundary_collision',
      'expired_clinical_demo_compliance_cert',
      'duplicate_distributor_rebate_claim',
      'margin_below_provincial_tender_floor'
    ],
    baseJudgmentRate: 0.130,
    dualControlRate: 0.016
  },
  A3_MFG_ECN_URGENT_PROCUREMENT: {
    prefix: 'A3',
    archetype: 'multi_plant_discrete_manufacturing_enterprise',
    ontologyObjectType: 'EngineeringChangeProcurementObject',
    afterHoursRate: 0.18,
    tierWeights: [
      { value: 1, weight: 23 },
      { value: 2, weight: 27 },
      { value: 3, weight: 30 },
      { value: 5, weight: 20 }
    ],
    l1Role: 'l1_plant_planner_lead',
    l2Role: 'l2_mfg_engineering_mgr',
    l3Role: 'l3_finance_controller',
    l4Role: 'l4_legal_risk_reviewer',
    l5Role: 'l5_vp_commercial',
    categories: [
      'ecn_bom_component_substitution',
      'urgent_air_freight_expedite_po',
      'alternate_supplier_spot_buy',
      'tooling_maintenance_overrun_po',
      'line_stoppage_safety_stock_release'
    ],
    judgmentWeights: [
      { value: 'unbudgeted_capex_tradeoff', weight: 44 },
      { value: 'novel_liability_clause', weight: 30 },
      { value: 'cross_region_policy_override', weight: 26 }
    ],
    defectTypes: [
      'unqualified_alternate_bom_part_spec',
      'spot_buy_unit_price_variance_above_cap',
      'missing_qa_incoming_inspection_waiver',
      'duplicate_open_po_quantity_overlap'
    ],
    baseJudgmentRate: 0.128,
    dualControlRate: 0.017
  },
  A4_B2B_Q2C_DEAL_DESK: {
    prefix: 'A4',
    archetype: 'enterprise_b2b_industrial_equipment_group',
    ontologyObjectType: 'QuoteToCashDealObject',
    afterHoursRate: 0.12,
    tierWeights: [
      { value: 1, weight: 20 },
      { value: 2, weight: 27 },
      { value: 3, weight: 30 },
      { value: 5, weight: 23 }
    ],
    l1Role: 'l1_deal_desk_lead',
    l2Role: 'l2_commercial_finance_mgr',
    l3Role: 'l3_finance_controller',
    l4Role: 'l4_legal_risk_reviewer',
    l5Role: 'l5_vp_commercial',
    categories: [
      'multi_year_msa_discount_tier',
      'extended_net90_payment_terms',
      'custom_sla_penalty_cap_redline',
      'enterprise_bundle_ramp_schedule',
      'channel_partner_deal_registration_split'
    ],
    judgmentWeights: [
      { value: 'novel_liability_clause', weight: 42 },
      { value: 'strategic_pricing_floor_breach', weight: 38 },
      { value: 'high_emotion_vip_escalation', weight: 20 }
    ],
    defectTypes: [
      'uncapped_sla_liquidated_damages_wording',
      'blended_net_margin_below_desk_floor',
      'unapproved_payment_milestone_mismatch',
      'conflicting_auto_renewal_notice_clause'
    ],
    baseJudgmentRate: 0.136,
    dualControlRate: 0.018
  },
  A5_CROSSBORDER_OPS_BUDGET: {
    prefix: 'A5',
    archetype: 'crossborder_omnichannel_retail_group',
    ontologyObjectType: 'CrossBorderBudgetReallocationObject',
    afterHoursRate: 0.22,
    tierWeights: [
      { value: 1, weight: 26 },
      { value: 2, weight: 29 },
      { value: 3, weight: 26 },
      { value: 5, weight: 19 }
    ],
    l1Role: 'l1_channel_ops_lead',
    l2Role: 'l2_retail_budget_mgr',
    l3Role: 'l3_finance_controller',
    l4Role: 'l4_legal_risk_reviewer',
    l5Role: 'l5_vp_commercial',
    categories: [
      'overseas_warehouse_fee_reallocation',
      'peak_season_ad_spend_shift',
      'crossborder_fx_hedging_topup',
      'marketplace_flash_promo_subsidy',
      'regional_3pl_carrier_rate_adjustment'
    ],
    judgmentWeights: [
      { value: 'unbudgeted_capex_tradeoff', weight: 45 },
      { value: 'cross_region_policy_override', weight: 33 },
      { value: 'high_emotion_vip_escalation', weight: 22 }
    ],
    defectTypes: [
      'fx_rate_conversion_table_stale',
      'exceeds_quarterly_cost_center_envelope',
      'missing_vat_customs_tariff_line_item',
      'double_counted_marketplace_promo_rebate'
    ],
    baseJudgmentRate: 0.122,
    dualControlRate: 0.015
  }
};

function buildApproverChain(cfg, tierDepth, judgmentAuthorityRole) {
  const fullChain = [
    { tier: 1, role: cfg.l1Role, reviewMin: 0.14, reviewMax: 0.28, ptoProb: 0.06 },
    { tier: 2, role: cfg.l2Role, reviewMin: 0.18, reviewMax: 0.36, ptoProb: 0.08 },
    { tier: 3, role: cfg.l3Role, reviewMin: 0.22, reviewMax: 0.44, ptoProb: 0.10 },
    { tier: 4, role: cfg.l4Role, reviewMin: 0.26, reviewMax: 0.52, ptoProb: 0.11 },
    { tier: 5, role: cfg.l5Role, reviewMin: 0.20, reviewMax: 0.40, ptoProb: 0.13 }
  ];

  const chain = fullChain.slice(0, tierDepth).map(item => ({ ...item }));

  // If irreducible human judgment routes to a dedicated authority role, anchor the final serial hop to that authority
  // when tierDepth >= 3, or replace the top hop for lower depths so serial OA still reaches the accountable executive.
  if (judgmentAuthorityRole) {
    chain[chain.length - 1].role = judgmentAuthorityRole;
  }
  return chain;
}

function generateTrackRequest(rng, trackId, indexInTrack, numericId) {
  const cfg = TRACK_CONFIGS[trackId];
  const requestId = `${cfg.prefix}-${String(indexInTrack + 1).padStart(4, '0')}`;
  const objectId = `OBJ-${cfg.prefix}-${String(indexInTrack + 1).padStart(5, '0')}`;
  const region = pick(rng, REGIONS);
  const tierDepth = pickWeighted(rng, cfg.tierWeights);

  // Higher approval tiers have a realistically higher concentration of irreducible human judgment,
  // while Tier 1-5 ALL retain substantial routine within-policy traffic (legacy OA over-tiering).
  const tierJudgmentMultiplier = tierDepth === 1 ? 0.52 : (tierDepth === 2 ? 0.84 : (tierDepth === 3 ? 1.15 : 1.62));
  const judgmentProb = Math.min(0.28, cfg.baseJudgmentRate * tierJudgmentMultiplier);
  const irreducibleHumanJudgment = rng() < judgmentProb;

  let humanJudgmentClass = null;
  let escalationAuthorityRole = null;
  let humanJudgmentRationale = null;
  if (irreducibleHumanJudgment) {
    humanJudgmentClass = pickWeighted(rng, cfg.judgmentWeights);
    escalationAuthorityRole = JUDGMENT_METADATA[humanJudgmentClass].authorityRole;
    humanJudgmentRationale = JUDGMENT_METADATA[humanJudgmentClass].rationale;
  }

  // Additional small policy dual-control threshold exception slice (not irreducible judgment, still HITL)
  const tierDualMult = tierDepth >= 3 ? 1.35 : 0.65;
  const policyDualControlException = !irreducibleHumanJudgment && (rng() < cfg.dualControlRate * tierDualMult);
  const withinPolicyGreenLane = !irreducibleHumanJudgment && !policyDualControlException;

  // Intrinsic hidden policy/commercial defect present in ~16% of requests (higher on exceptions)
  const defectProb = irreducibleHumanJudgment ? 0.28 : (policyDualControlException ? 0.26 : 0.135);
  const containsHiddenPolicyDefect = rng() < defectProb;
  const hiddenDefectType = containsHiddenPolicyDefect ? pick(rng, cfg.defectTypes) : null;

  // Rare external verbal/unstructured ambiguity (~0.35%) that deterministic ontology rules cannot observe directly
  const externalUnstructuredAmbiguity = containsHiddenPolicyDefect && withinPolicyGreenLane && (rng() < 0.028);

  const approverChainTemplate = buildApproverChain(cfg, tierDepth, escalationAuthorityRole);
  const approverChain = approverChainTemplate.map(hop => ({
    tier: hop.tier,
    role: hop.role,
    baseReviewHours: randFloat(rng, hop.reviewMin, hop.reviewMax, 3),
    ptoProb: hop.ptoProb
  }));

  const amountUsd = tierDepth === 1
    ? randInt(rng, 2500, 18000)
    : (tierDepth === 2
      ? randInt(rng, 18000, 65000)
      : (tierDepth === 3
        ? randInt(rng, 65000, 220000)
        : randInt(rng, 220000, 1400000)));

  return {
    requestId,
    numericId,
    track: trackId,
    enterpriseArchetype: cfg.archetype,
    ontologyObjectType: cfg.ontologyObjectType,
    objectId,
    region,
    category: pick(rng, cfg.categories),
    arrivalHour: sampleArrivalHour(rng, cfg.afterHoursRate),
    tierDepth,
    amountUsd,
    packetPageEquivalent: randInt(rng, 2, 7),
    copilotVerboseMultiplier: randFloat(rng, 1.48, 2.05, 2),
    withinPolicyGreenLane,
    policyDualControlException,
    irreducibleHumanJudgment,
    humanJudgmentClass,
    escalationAuthorityRole: escalationAuthorityRole || (policyDualControlException ? (tierDepth >= 5 ? 'l5_vp_commercial' : 'l3_finance_controller') : null),
    humanJudgmentRationale,
    containsHiddenPolicyDefect,
    hiddenDefectType,
    externalUnstructuredAmbiguity,
    approverChain
  };
}

export function generateApprovalCorpus(seed = SEED) {
  const rng = createPrng(seed);
  const requests = [];
  let numericId = 1;

  for (const trackId of TRACKS) {
    for (let i = 0; i < REQUESTS_PER_TRACK; i++) {
      requests.push(generateTrackRequest(rng, trackId, i, numericId++));
    }
  }
  return requests;
}

export function writeCorpusToDisk(seed = SEED) {
  fs.mkdirSync(CORPUS_DIR, { recursive: true });
  const requests = generateApprovalCorpus(seed);
  const lines = requests.map(r => JSON.stringify(r)).join('\n') + '\n';
  fs.writeFileSync(CORPUS_FILE, lines, 'utf8');

  const sha256 = crypto.createHash('sha256').update(lines, 'utf8').digest('hex');

  const trackCounts = Object.fromEntries(TRACKS.map(t => [t, 0]));
  const tierDepthCounts = Object.fromEntries(TIER_DEPTHS.map(d => [String(d), 0]));
  const judgmentByClass = Object.fromEntries(IRREDUCIBLE_JUDGMENT_CLASSES.map(c => [c, 0]));
  const judgmentByTrack = Object.fromEntries(TRACKS.map(t => [t, 0]));
  const greenLaneByTrack = Object.fromEntries(TRACKS.map(t => [t, 0]));

  let totalIrreducible = 0;
  let totalDualControl = 0;
  let totalGreenLane = 0;
  let totalHiddenDefects = 0;

  for (const r of requests) {
    trackCounts[r.track]++;
    tierDepthCounts[String(r.tierDepth)]++;
    if (r.irreducibleHumanJudgment) {
      totalIrreducible++;
      judgmentByClass[r.humanJudgmentClass]++;
      judgmentByTrack[r.track]++;
    } else if (r.policyDualControlException) {
      totalDualControl++;
    } else {
      totalGreenLane++;
      greenLaneByTrack[r.track]++;
    }
    if (r.containsHiddenPolicyDefect) {
      totalHiddenDefects++;
    }
  }

  const manifest = {
    benchmarkId: 'FLG-22',
    name: 'Multi-Tier Approval Queue Collapse & Manager Span-of-Control Benchmark',
    seed,
    totalRequests: requests.length,
    tracks: trackCounts,
    tierDepthDistribution: tierDepthCounts,
    corpusFile: 'corpus/approval-requests-6000.jsonl',
    corpusSha256: sha256,
    corpusBytes: Buffer.byteLength(lines, 'utf8'),
    policySplit: {
      withinPolicyGreenLaneCount: totalGreenLane,
      withinPolicyGreenLanePct: Number(((totalGreenLane / requests.length) * 100).toFixed(2)),
      policyDualControlExceptionCount: totalDualControl,
      policyDualControlExceptionPct: Number(((totalDualControl / requests.length) * 100).toFixed(2)),
      irreducibleHumanJudgmentCount: totalIrreducible,
      irreducibleHumanJudgmentPct: Number(((totalIrreducible / requests.length) * 100).toFixed(2)),
      greenLaneByTrack,
      judgmentByTrack,
      judgmentByClass
    },
    defectInjectionSummary: {
      totalHiddenPolicyDefects: totalHiddenDefects,
      hiddenPolicyDefectRatePct: Number(((totalHiddenDefects / requests.length) * 100).toFixed(2))
    },
    methodologyNote: '100% synthetic reproducible discrete-event approval queueing corpus grounded in desensitized enterprise approval topologies; zero real customer PII or confidential operational telemetry.'
  };

  fs.writeFileSync(MANIFEST_FILE, JSON.stringify(manifest, null, 2) + '\n', 'utf8');
  return manifest;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const manifest = writeCorpusToDisk(SEED);
  console.log(`[FLG-22] Generated ${manifest.totalRequests} approval requests (seed=${manifest.seed})`);
  console.log(`[FLG-22] Corpus SHA-256: ${manifest.corpusSha256}`);
  console.log(`[FLG-22] Tier depth split: ${JSON.stringify(manifest.tierDepthDistribution)}`);
  console.log(`[FLG-22] Green-lane: ${manifest.policySplit.withinPolicyGreenLaneCount} (${manifest.policySplit.withinPolicyGreenLanePct}%) | Dual-control HITL: ${manifest.policySplit.policyDualControlExceptionCount} (${manifest.policySplit.policyDualControlExceptionPct}%) | Irreducible Human Judgment: ${manifest.policySplit.irreducibleHumanJudgmentCount} (${manifest.policySplit.irreducibleHumanJudgmentPct}%)`);
}
