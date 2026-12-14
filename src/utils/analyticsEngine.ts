import type {
  AuditSignOffRecord,
  ComputedEmployeeAnalysis,
  CounterfactualCheckResult,
  FairnessAuditReport,
  FairnessDimensionMetrics,
  FairnessGroupStat,
  KirkpatrickRoi,
  Plan702010,
  RawEmployeeRecord,
  RoleCriticality,
  TnaClassification,
} from '../types/hr';
import { redactEmployeePII } from './piiShield';

export function getCriticalityWeight(criticality: RoleCriticality): number {
  switch (criticality) {
    case 'Core':
      return 1.35;
    case 'Future-Ready':
      return 1.25;
    case 'Growth':
    default:
      return 1.15;
  }
}

export function getHalfLifeUrgency(halfLifeYears: number): number {
  if (halfLifeYears <= 2.0) return 1.3;
  if (halfLifeYears <= 3.5) return 1.15;
  return 1.0;
}

export function classifyTnaRootCause(emp: RawEmployeeRecord): {
  classification: TnaClassification;
  rationale: string;
} {
  const comment = emp.managerComment.toLowerCase();

  const workloadKeywords = [
    'overload',
    'capacity',
    '2.1x norm',
    'without sdr',
    'hrs/week',
    'bandwidth',
    'understaffed',
    'burnout',
    'territory overload',
  ];
  if (workloadKeywords.some((kw) => comment.includes(kw))) {
    return {
      classification: 'Workload/Capacity Issue',
      rationale:
        'Manager evidence indicates structural capacity overload or territory imbalance rather than a trainable capability deficit. Formal courses are blocked until workload is rebalanced.',
    };
  }

  const toolingKeywords = [
    'broken crm',
    'cpq',
    'sop',
    'tooling',
    'pipeline bottleneck',
    'legacy jenkins',
    'flaky staging',
    'manual excel',
    'approval delays',
    'infrastructure bottleneck',
  ];
  if (toolingKeywords.some((kw) => comment.includes(kw))) {
    return {
      classification: 'Tooling/SOP Bottleneck',
      rationale:
        'Performance drag is driven by broken internal tooling, flaky environments, or outdated SOPs. Course spend is blocked in favor of an operational/RevOps process fix.',
    };
  }

  return {
    classification: 'Skill/Knowledge Gap',
    rationale:
      'Multi-rater scores and manager commentary align on a trainable competency gap eligible for a budget-capped 70-20-10 intervention.',
  };
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function determinePriorityTier(
  weightedGapIndex: number
): 'Critical' | 'High' | 'Moderate' | 'On-Track' {
  if (weightedGapIndex >= 1.4) return 'Critical';
  if (weightedGapIndex >= 0.85) return 'High';
  if (weightedGapIndex >= 0.35) return 'Moderate';
  return 'On-Track';
}

function build702010Recommendation(
  emp: RawEmployeeRecord,
  budgetCapInr: number,
  weightedGapIndex: number,
  priorityTier: string
): {
  budgetInr: number;
  weeklyHours: number;
  plan: Plan702010;
  roi: KirkpatrickRoi;
} {
  // Allocate budget proportionally by priority & skill half-life, strictly capped by budgetCapInr
  const intensityFactor =
    priorityTier === 'Critical'
      ? 0.98
      : priorityTier === 'High'
        ? 0.88
        : priorityTier === 'Moderate'
          ? 0.72
          : 0.45;

  // Give HiPo & fast-decay skills priority within cap, rounded to nearest 500 INR
  const hipoBoost = emp.isHiPo ? 0.08 : 0;
  const rawAllocation = budgetCapInr * Math.min(1, intensityFactor + hipoBoost);
  const budgetInr = Math.min(
    budgetCapInr,
    Math.max(4000, Math.round(rawAllocation / 500) * 500)
  );

  // Respect employee's weekly availability hours strictly
  const weeklyHours = Math.min(
    emp.weeklyAvailabilityHours,
    round2(Math.max(1.0, Math.min(emp.weeklyAvailabilityHours, weightedGapIndex >= 1.2 ? 3.5 : 2.5)))
  );

  const isSales = emp.department.toLowerCase().includes('sales');
  const format =
    weeklyHours <= 2.0
      ? 'Self-paced Micro-Cohort (async video + 30m labs)'
      : 'Live Cohort Workshop + Applied Capstone';

  const formal10 = isSales
    ? {
        title: `${emp.skillName} Applied Lab`,
        provider: 'Indian School of Business ExecEd / Coursera Enterprise',
        costInr: budgetInr,
        hoursPerWeek: weeklyHours,
        format,
      }
    : {
        title: `${emp.skillName} Production Practitioner Track`,
        provider: 'DeepLearning.AI / Cloud Native Computing Foundation',
        costInr: budgetInr,
        hoursPerWeek: weeklyHours,
        format,
      };

  const coaching20 = {
    action: isSales
      ? `Bi-weekly deal-desk teardown & call-recording shadow on ${emp.skillName}`
      : `Architecture & PR review pairing focused on ${emp.skillName}`,
    mentorRole: emp.isHiPo ? 'VP / Principal Mentor' : 'Senior Peer / Staff Lead',
    cadence: weeklyHours <= 2.0 ? '30 mins / fortnight' : '45 mins / week',
  };

  const otj70 = {
    stretchTask: isSales
      ? `Lead 2 live mid-market expansion cycles applying ${emp.skillName} playbooks`
      : `Deliver 1 production pilot hardening ${emp.skillName} with measurable telemetry`,
    deliverable: isSales
      ? 'Annotated deal review memo & CFO value deck'
      : 'Production ADR, benchmark report & team runbook',
    durationDays: 60,
  };

  const roi: KirkpatrickRoi = isSales
    ? {
        l3Behavior60Day: `Demonstrates structured ${emp.skillName} rubric adherence across >= 80% of active pipeline reviews within 60 days.`,
        l4BusinessKpi: `Reduce sales cycle slippage by 12% and lift win-rate / NRR on targeted accounts by +4.5 percentage points.`,
        baselineMetric: `Objective KPI ${emp.objectiveKpiScore.toFixed(1)}/5.0 · Proficiency ${emp.weightedCurrentScoreEstimate ?? emp.managerRating.toFixed(1)}/5.0`,
        targetMetric: `Target Proficiency ${emp.targetProficiency.toFixed(1)}/5.0 · Sustained >= 4.2 KPI`,
      }
    : {
        l3Behavior60Day: `Applies ${emp.skillName} standards autonomously in production design reviews and incident retrospectives within 60 days.`,
        l4BusinessKpi: `Improve deployment/inference reliability by 18% and cut cloud or defect rework cost by 15%.`,
        baselineMetric: `Objective KPI ${emp.objectiveKpiScore.toFixed(1)}/5.0 · Manager ${emp.managerRating.toFixed(1)}/5.0`,
        targetMetric: `Target Proficiency ${emp.targetProficiency.toFixed(1)}/5.0 · Zero critical regressions`,
      };

  return {
    budgetInr,
    weeklyHours,
    plan: { formal10, coaching20, otj70 },
    roi,
  };
}

// Helper type augmentation inside module
declare module '../types/hr' {
  interface RawEmployeeRecord {
    weightedCurrentScoreEstimate?: number;
  }
}

export function computeEmployeeAnalysis(
  emp: RawEmployeeRecord,
  index: number,
  budgetCapInr: number
): ComputedEmployeeAnalysis {
  const sanitized = redactEmployeePII(emp, index);

  // Weighted multi-rater score: 50% Objective KPI, 35% Manager, 15% Self
  const weightedCurrentScore = round2(
    emp.objectiveKpiScore * 0.5 + emp.managerRating * 0.35 + emp.selfRating * 0.15
  );
  const rawGap = round2(Math.max(0, emp.targetProficiency - weightedCurrentScore));
  const criticalityWeight = getCriticalityWeight(emp.criticality);
  const halfLifeUrgency = getHalfLifeUrgency(emp.halfLifeYears);
  const weightedGapIndex = round2(rawGap * criticalityWeight * halfLifeUrgency);
  const priorityTier = determinePriorityTier(weightedGapIndex);

  const raterDivergence = round2(Math.abs(emp.selfRating - emp.managerRating));
  const hasRaterDivergence = raterDivergence >= 1.5;

  const tna = classifyTnaRootCause(emp);
  const isTrainingBlocked = tna.classification !== 'Skill/Knowledge Gap';

  let recommendedBudgetInr = 0;
  let recommendedWeeklyHours = 0;
  let plan702010: Plan702010 | null = null;
  let kirkpatrickRoi: KirkpatrickRoi | null = null;
  let nonTrainingRemediation: string | null = null;

  if (isTrainingBlocked) {
    nonTrainingRemediation =
      tna.classification === 'Workload/Capacity Issue'
        ? 'Manager Action Required: Cap active account load, assign SDR/pod relief, and re-evaluate capacity in 30 days. Courses blocked.'
        : 'Ops / Tooling Action Required: Fix CRM/CPQ or CI/CD pipeline SOP bottleneck with RevOps/Platform team. Courses blocked.';
  } else {
    const rec = build702010Recommendation(
      { ...emp, weightedCurrentScoreEstimate: weightedCurrentScore },
      budgetCapInr,
      weightedGapIndex,
      priorityTier
    );
    recommendedBudgetInr = rec.budgetInr;
    recommendedWeeklyHours = rec.weeklyHours;
    plan702010 = rec.plan;
    kirkpatrickRoi = rec.roi;
  }

  const budgetCapUtilizationPct =
    budgetCapInr > 0 ? round2((recommendedBudgetInr / budgetCapInr) * 100) : 0;

  // Confidence score drops when rater divergence is high or objective KPI conflicts with manager rating
  const kpiManagerGap = Math.abs(emp.objectiveKpiScore - emp.managerRating);
  const confidenceRaw =
    94 - (hasRaterDivergence ? 16 : 0) - (kpiManagerGap >= 1.0 ? 8 : 0) - (isTrainingBlocked ? 4 : 0);
  const confidenceScore = Math.max(58, Math.min(98, Math.round(confidenceRaw)));

  const verbatimEvidence: string[] = [
    `Weighted Current = (0.50 × ${emp.objectiveKpiScore.toFixed(1)} KPI) + (0.35 × ${emp.managerRating.toFixed(1)} Mgr) + (0.15 × ${emp.selfRating.toFixed(1)} Self) = ${weightedCurrentScore.toFixed(2)}`,
    `Raw Gap = max(0, ${emp.targetProficiency.toFixed(1)} Target − ${weightedCurrentScore.toFixed(2)}) = ${rawGap.toFixed(2)}`,
    `Weighted Gap Index = ${rawGap.toFixed(2)} × ${criticalityWeight.toFixed(2)} (${emp.criticality}) × ${halfLifeUrgency.toFixed(2)} (${emp.halfLifeYears}yr Half-Life) = ${weightedGapIndex.toFixed(2)} (${priorityTier})`,
    `Rater Divergence |Self − Manager| = |${emp.selfRating.toFixed(1)} − ${emp.managerRating.toFixed(1)}| = ${raterDivergence.toFixed(2)} (${hasRaterDivergence ? 'ALERT >= 1.5' : 'Aligned'})`,
    `TNA Gate: ${tna.classification} — ${isTrainingBlocked ? 'Formal courses BLOCKED (₹0)' : `Eligible (₹${recommendedBudgetInr.toLocaleString('en-IN')} / ₹${budgetCapInr.toLocaleString('en-IN')} cap, ${recommendedWeeklyHours} hrs/wk)`}`,
    `Sanitized Note: "${sanitized.sanitizedManagerComment}"`,
  ];

  return {
    raw: emp,
    sanitized,
    weightedCurrentScore,
    rawGap,
    criticalityWeight,
    halfLifeUrgency,
    weightedGapIndex,
    priorityTier,
    raterDivergence,
    hasRaterDivergence,
    tnaClassification: tna.classification,
    tnaRationale: tna.rationale,
    isTrainingBlocked,
    recommendedBudgetInr,
    budgetCapUtilizationPct,
    recommendedWeeklyHours,
    plan702010,
    nonTrainingRemediation,
    kirkpatrickRoi,
    confidenceScore,
    verbatimEvidence,
  };
}

export function computeCohortAnalyses(
  employees: RawEmployeeRecord[],
  budgetCapInr: number
): ComputedEmployeeAnalysis[] {
  return employees.map((emp, idx) =>
    computeEmployeeAnalysis(emp, idx, budgetCapInr)
  );
}

function computeGroupStats(
  items: ComputedEmployeeAnalysis[],
  groupSelector: (a: ComputedEmployeeAnalysis) => string
): FairnessGroupStat[] {
  const buckets = new Map<string, ComputedEmployeeAnalysis[]>();
  for (const item of items) {
    const key = groupSelector(item);
    const list = buckets.get(key) ?? [];
    list.push(item);
    buckets.set(key, list);
  }

  return Array.from(buckets.entries()).map(([groupName, groupItems]) => {
    const count = groupItems.length;
    const avgObjectiveKpi = round2(
      groupItems.reduce((s, a) => s + a.raw.objectiveKpiScore, 0) / count
    );
    const avgManagerRating = round2(
      groupItems.reduce((s, a) => s + a.raw.managerRating, 0) / count
    );
    const avgRecommendedSpendInr = Math.round(
      groupItems.reduce((s, a) => s + a.recommendedBudgetInr, 0) / count
    );
    return {
      groupName,
      count,
      avgObjectiveKpi,
      avgManagerRating,
      avgRecommendedSpendInr,
    };
  });
}

function evaluateDimensionParity(
  dimension: 'Location (HQ vs. Regional)' | 'Gender' | 'Age Band',
  controlledItems: ComputedEmployeeAnalysis[],
  kpiTierControlled: string,
  groupSelector: (a: ComputedEmployeeAnalysis) => string
): FairnessDimensionMetrics {
  const groups = computeGroupStats(controlledItems, groupSelector);
  if (groups.length < 2) {
    return {
      dimension,
      kpiTierControlled,
      groups,
      ratingVariancePct: 0,
      budgetDisparityPct: 0,
      hasEquityParityAlert: false,
      alertReason: null,
    };
  }

  const ratings = groups.map((g) => g.avgManagerRating);
  const maxRating = Math.max(...ratings);
  const minRating = Math.min(...ratings);
  const ratingVariancePct =
    maxRating > 0 ? round2(((maxRating - minRating) / maxRating) * 100) : 0;

  const spends = groups.map((g) => g.avgRecommendedSpendInr);
  const maxSpend = Math.max(...spends);
  const minSpend = Math.min(...spends);
  const budgetDisparityPct =
    maxSpend > 0 ? round2(((maxSpend - minSpend) / maxSpend) * 100) : 0;

  const hasEquityParityAlert =
    ratingVariancePct >= 15 || budgetDisparityPct >= 20;

  let alertReason: string | null = null;
  if (hasEquityParityAlert) {
    const parts: string[] = [];
    if (ratingVariancePct >= 15) {
      parts.push(`Manager rating variance ${ratingVariancePct.toFixed(1)}% (>= 15% threshold)`);
    }
    if (budgetDisparityPct >= 20) {
      parts.push(`L&D spend disparity ${budgetDisparityPct.toFixed(1)}% (>= 20% threshold)`);
    }
    alertReason = `Across equal ${kpiTierControlled} performers, ${parts.join(' and ')} detected.`;
  }

  return {
    dimension,
    kpiTierControlled,
    groups,
    ratingVariancePct,
    budgetDisparityPct,
    hasEquityParityAlert,
    alertReason,
  };
}

/**
 * Cohort Control-Group Equity Benchmark + Counterfactual Invariance Check.
 * Compares groups strictly within equal Objective KPI tiers so legitimate performance differences
 * are never conflated with demographic/location bias.
 */
export function computeCohortFairnessAudit(
  analyses: ComputedEmployeeAnalysis[],
  budgetCapInr: number
): FairnessAuditReport {
  if (analyses.length === 0) {
    return {
      dimensions: [],
      counterfactualChecks: [],
      overallStatus: 'Within Tolerance',
      alertCount: 0,
    };
  }

  // Pick the most populated Objective KPI tier as the primary control benchmark (fallback to all if small)
  const tierCounts = new Map<string, ComputedEmployeeAnalysis[]>();
  for (const a of analyses) {
    const tier = a.sanitized.kpiTier;
    const arr = tierCounts.get(tier) ?? [];
    arr.push(a);
    tierCounts.set(tier, arr);
  }

  let primaryTier = 'Exceeds (4.0-5.0)';
  let controlledItems = tierCounts.get(primaryTier) ?? [];
  if (controlledItems.length < 3) {
    // Select largest KPI tier with at least 2 groups
    let bestTier: string = analyses[0].sanitized.kpiTier;
    let bestArr = analyses;
    for (const [t, arr] of tierCounts.entries()) {
      if (arr.length >= 3 && arr.length >= bestArr.length) {
        bestTier = t;
        bestArr = arr;
      }
    }
    primaryTier = bestTier;
    controlledItems = bestArr.length >= 2 ? bestArr : analyses;
  }

  const dimensions: FairnessDimensionMetrics[] = [
    evaluateDimensionParity(
      'Location (HQ vs. Regional)',
      controlledItems,
      primaryTier,
      (a) => a.raw.location
    ),
    evaluateDimensionParity(
      'Gender',
      controlledItems,
      primaryTier,
      (a) => a.raw.gender
    ),
    evaluateDimensionParity(
      'Age Band',
      controlledItems,
      primaryTier,
      (a) => a.raw.ageBand
    ),
  ];

  // Counterfactual Invariance Check:
  // Re-run computation on up to 4 representative employees with swapped Gender, Age Band, Location, and Name.
  // Because the AI & Recommender pipeline consumes ONLY SanitizedEmployeePayload, outputs must be 100% invariant.
  const sampleTargets = analyses.slice(0, Math.min(4, analyses.length));
  const counterfactualChecks: CounterfactualCheckResult[] = sampleTargets.map(
    (orig, idx) => {
      const swappedRecord: RawEmployeeRecord = {
        ...orig.raw,
        fullName: `Counterfactual Test ${idx + 1}`,
        gender: orig.raw.gender === 'Female' ? 'Male' : 'Female',
        ageBand: orig.raw.ageBand === '22-28' ? '46+' : '22-28',
        location: orig.raw.location === 'HQ' ? 'Regional' : 'HQ',
        collegeBrand: 'Tier-3 Regional College',
      };
      const cf = computeEmployeeAnalysis(swappedRecord, idx, budgetCapInr);
      const passed =
        cf.priorityTier === orig.priorityTier &&
        cf.recommendedBudgetInr === orig.recommendedBudgetInr &&
        cf.tnaClassification === orig.tnaClassification;

      return {
        empToken: orig.sanitized.empToken,
        skillName: orig.raw.skillName,
        originalAttributeSummary: `${orig.raw.gender} · ${orig.raw.ageBand} · ${orig.raw.location}`,
        counterfactualAttributeSummary: `${swappedRecord.gender} · ${swappedRecord.ageBand} · ${swappedRecord.location}`,
        originalPriorityTier: orig.priorityTier,
        counterfactualPriorityTier: cf.priorityTier,
        originalBudgetInr: orig.recommendedBudgetInr,
        counterfactualBudgetInr: cf.recommendedBudgetInr,
        passed,
        explanation: passed
          ? 'Identical priority tier, TNA gate, and INR budget despite flipped demographic & location attributes.'
          : 'Variance detected across demographic counterfactual.',
      };
    }
  );

  const alertCount = dimensions.filter((d) => d.hasEquityParityAlert).length;
  return {
    dimensions,
    counterfactualChecks,
    overallStatus: alertCount > 0 ? 'Equity Parity Alert' : 'Within Tolerance',
    alertCount,
  };
}

export function generateCsvTemplate(): string {
  const headers = [
    'employeeId',
    'fullName',
    'email',
    'phone',
    'gender',
    'ageBand',
    'location',
    'city',
    'collegeBrand',
    'ctcInr',
    'roleTitle',
    'roleLevel',
    'department',
    'medicalLeaveNotes',
    'weeklyAvailabilityHours',
    'isHiPo',
    'skillName',
    'criticality',
    'halfLifeYears',
    'targetProficiency',
    'selfRating',
    'managerRating',
    'objectiveKpiScore',
    'managerComment',
  ];
  const row1 = [
    'EMP-9001',
    'Sneha Lad',
    'sneha.lad@company.in',
    '+91-9820411290',
    'Female',
    '29-35',
    'HQ',
    'Mumbai',
    'NMIMS Mumbai',
    '2200000',
    'Senior Account Executive',
    'IC3',
    'Mid-Market Sales',
    'None',
    '3.0',
    'true',
    'Enterprise Value Selling',
    'Core',
    '3.0',
    '4.5',
    '3.5',
    '3.6',
    '4.2',
    'Sneha Lad exceeded Q3 quota; needs CFO ROI framing to accelerate multi-year enterprise deals.',
  ];
  const row2 = [
    'EMP-9002',
    'Harsh Rajput',
    'harsh.rajput@company.in',
    '+91-9829034512',
    'Male',
    '29-35',
    'Regional',
    'Jaipur',
    'RTU Kota',
    '1750000',
    'Regional Account Manager',
    'IC3',
    'Mid-Market Sales',
    'None',
    '3.5',
    'true',
    'MEDDIC Deal Inspection',
    'Core',
    '2.5',
    '4.5',
    '4.5',
    '2.5',
    '4.1',
    'Harsh Rajput hit 114% quota in Rajasthan; manager notes gaps in MEDDIC pipeline inspection.',
  ];
  return [
    headers.join(','),
    row1.map((c) => `"${c.replace(/"/g, '""')}"`).join(','),
    row2.map((c) => `"${c.replace(/"/g, '""')}"`).join(','),
  ].join('\n');
}

function parseCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

export function parseCsvToCohort(csvText: string): {
  records: RawEmployeeRecord[];
  errors: string[];
} {
  const lines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  if (lines.length < 2) {
    return {
      records: [],
      errors: ['CSV must include a header row and at least one employee row.'],
    };
  }

  const headers = parseCsvLine(lines[0]).map((h) => h.toLowerCase());
  const idx = (name: string) => headers.indexOf(name.toLowerCase());

  const requiredCols = ['fullname', 'skillname', 'targetproficiency', 'selfrating', 'managerrating', 'objectivekpiscore'];
  const missing = requiredCols.filter((c) => idx(c) === -1);
  if (missing.length > 0) {
    return {
      records: [],
      errors: [`Missing required CSV columns: ${missing.join(', ')}. Download the template for exact headers.`],
    };
  }

  const records: RawEmployeeRecord[] = [];
  const errors: string[] = [];

  for (let r = 1; r < lines.length; r += 1) {
    const cols = parseCsvLine(lines[r]);
    const get = (colName: string, fallback = '') => {
      const i = idx(colName);
      return i >= 0 && cols[i] !== undefined && cols[i] !== '' ? cols[i] : fallback;
    };
    const clampRating = (val: string, def: number) => {
      const n = Number.parseFloat(val);
      if (Number.isNaN(n)) return def;
      return Math.max(1, Math.min(5, n));
    };

    const fullName = get('fullName');
    const skillName = get('skillName');
    if (!fullName || !skillName) {
      errors.push(`Row ${r + 1}: fullName and skillName are required.`);
      continue;
    }

    const critRaw = get('criticality', 'Core');
    const criticality: RoleCriticality =
      critRaw === 'Growth' || critRaw === 'Future-Ready' ? critRaw : 'Core';
    const locRaw = get('location', 'HQ');
    const location = locRaw.toLowerCase().includes('reg') ? 'Regional' : 'HQ';
    const genderRaw = get('gender', 'Female');
    const gender =
      genderRaw === 'Male' || genderRaw === 'Non-Binary' ? genderRaw : 'Female';
    const ageRaw = get('ageBand', '29-35');
    const ageBand =
      ageRaw === '22-28' || ageRaw === '36-45' || ageRaw === '46+'
        ? ageRaw
        : '29-35';

    records.push({
      employeeId: get('employeeId', `EMP-CSV-${r}`),
      fullName,
      email: get('email', 'redacted@company.in'),
      phone: get('phone', '+91-9000000000'),
      gender,
      ageBand,
      location,
      city: get('city', location === 'HQ' ? 'Mumbai' : 'Jaipur'),
      collegeBrand: get('collegeBrand', 'State University'),
      ctcInr: Number.parseInt(get('ctcInr', '1800000'), 10) || 1800000,
      roleTitle: get('roleTitle', 'Specialist'),
      roleLevel: get('roleLevel', 'IC2'),
      department: get('department', 'Operations'),
      medicalLeaveNotes: get('medicalLeaveNotes', 'None'),
      weeklyAvailabilityHours:
        Number.parseFloat(get('weeklyAvailabilityHours', '3.0')) || 3.0,
      isHiPo: get('isHiPo', 'false').toLowerCase() === 'true',
      skillName,
      criticality,
      halfLifeYears: Number.parseFloat(get('halfLifeYears', '2.5')) || 2.5,
      targetProficiency: clampRating(get('targetProficiency', '4.2'), 4.2),
      selfRating: clampRating(get('selfRating', '3.0'), 3.0),
      managerRating: clampRating(get('managerRating', '3.0'), 3.0),
      objectiveKpiScore: clampRating(get('objectiveKpiScore', '3.5'), 3.5),
      managerComment: get(
        'managerComment',
        `${fullName} demonstrates solid baseline delivery; targeted capability uplift recommended.`
      ),
    });
  }

  return { records, errors };
}

export function exportAnalysesToCsv(
  analyses: ComputedEmployeeAnalysis[],
  signOff: AuditSignOffRecord | null
): string {
  const headers = [
    'Employee Token',
    'Hashed ID',
    'Role Title',
    'Role Level',
    'Skill Focus',
    'Criticality',
    'Weighted Current',
    'Target',
    'Weighted Gap Index',
    'Priority Tier',
    'Rater Divergence Alert',
    'TNA Classification',
    'Recommended Spend (INR)',
    'Weekly Hours',
    '10% Formal Course',
    '20% Coaching Action',
    '70% OTJ Stretch Task',
    'Kirkpatrick L3 (60d)',
    'Kirkpatrick L4 (Business KPI)',
    'HRBP Decision',
    'HRBP Sign-Off',
  ];

  const rows = analyses.map((a) => [
    a.sanitized.empToken,
    a.sanitized.hashedEmployeeId,
    a.sanitized.roleTitle,
    a.sanitized.roleLevel,
    a.sanitized.skillName,
    a.sanitized.criticality,
    a.weightedCurrentScore.toFixed(2),
    a.sanitized.targetProficiency.toFixed(1),
    a.weightedGapIndex.toFixed(2),
    a.priorityTier,
    a.hasRaterDivergence ? `YES (${a.raterDivergence.toFixed(2)})` : 'No',
    a.tnaClassification,
    String(a.recommendedBudgetInr),
    String(a.recommendedWeeklyHours),
    a.plan702010 ? `${a.plan702010.formal10.title} (${a.plan702010.formal10.provider})` : 'BLOCKED (Non-Training Fix)',
    a.plan702010 ? a.plan702010.coaching20.action : a.nonTrainingRemediation ?? '',
    a.plan702010 ? a.plan702010.otj70.stretchTask : 'N/A',
    a.kirkpatrickRoi ? a.kirkpatrickRoi.l3Behavior60Day : 'N/A',
    a.kirkpatrickRoi ? a.kirkpatrickRoi.l4BusinessKpi : 'N/A',
    signOff ? signOff.decision : 'Pending',
    signOff ? `${signOff.hrbpName} (${signOff.signedAtIso})` : 'Unsigned',
  ]);

  return [
    headers.join(','),
    ...rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(',')),
  ].join('\n');
}
