export type RoleCriticality = 'Core' | 'Growth' | 'Future-Ready';

export type TnaClassification =
  | 'Skill/Knowledge Gap'
  | 'Tooling/SOP Bottleneck'
  | 'Workload/Capacity Issue';

export type LocationTier = 'HQ' | 'Regional';

export type GenderIdentity = 'Female' | 'Male' | 'Non-Binary';

export type AgeBand = '22-28' | '29-35' | '36-45' | '46+';

export type KpiTier = 'Exceeds (4.0-5.0)' | 'Meets (3.0-3.9)' | 'Developing (<3.0)';

export interface RawEmployeeRecord {
  employeeId: string;
  fullName: string;
  email: string;
  phone: string;
  gender: GenderIdentity;
  ageBand: AgeBand;
  location: LocationTier;
  city: string;
  collegeBrand: string;
  ctcInr: number;
  roleTitle: string;
  roleLevel: string;
  department: string;
  medicalLeaveNotes: string;
  weeklyAvailabilityHours: number;
  isHiPo: boolean;
  skillName: string;
  criticality: RoleCriticality;
  halfLifeYears: number;
  targetProficiency: number;
  selfRating: number;
  managerRating: number;
  objectiveKpiScore: number;
  managerComment: string;
}

export interface SanitizedEmployeePayload {
  empToken: string;
  hashedEmployeeId: string;
  roleTitle: string;
  roleLevel: string;
  department: string;
  weeklyAvailabilityHours: number;
  isHiPo: boolean;
  skillName: string;
  criticality: RoleCriticality;
  halfLifeYears: number;
  targetProficiency: number;
  selfRating: number;
  managerRating: number;
  objectiveKpiScore: number;
  kpiTier: KpiTier;
  sanitizedManagerComment: string;
  droppedFields: string[];
  piiScrubActions: string[];
}

export interface Plan702010 {
  formal10: {
    title: string;
    provider: string;
    costInr: number;
    hoursPerWeek: number;
    format: string;
  };
  coaching20: {
    action: string;
    mentorRole: string;
    cadence: string;
  };
  otj70: {
    stretchTask: string;
    deliverable: string;
    durationDays: number;
  };
}

export interface KirkpatrickRoi {
  l3Behavior60Day: string;
  l4BusinessKpi: string;
  baselineMetric: string;
  targetMetric: string;
}

export interface ComputedEmployeeAnalysis {
  raw: RawEmployeeRecord;
  sanitized: SanitizedEmployeePayload;
  weightedCurrentScore: number;
  rawGap: number;
  criticalityWeight: number;
  halfLifeUrgency: number;
  weightedGapIndex: number;
  priorityTier: 'Critical' | 'High' | 'Moderate' | 'On-Track';
  raterDivergence: number;
  hasRaterDivergence: boolean;
  tnaClassification: TnaClassification;
  tnaRationale: string;
  isTrainingBlocked: boolean;
  recommendedBudgetInr: number;
  budgetCapUtilizationPct: number;
  recommendedWeeklyHours: number;
  plan702010: Plan702010 | null;
  nonTrainingRemediation: string | null;
  kirkpatrickRoi: KirkpatrickRoi | null;
  confidenceScore: number;
  verbatimEvidence: string[];
}

export interface FairnessGroupStat {
  groupName: string;
  count: number;
  avgObjectiveKpi: number;
  avgManagerRating: number;
  avgRecommendedSpendInr: number;
}

export interface FairnessDimensionMetrics {
  dimension: 'Location (HQ vs. Regional)' | 'Gender' | 'Age Band';
  kpiTierControlled: string;
  groups: FairnessGroupStat[];
  ratingVariancePct: number;
  budgetDisparityPct: number;
  hasEquityParityAlert: boolean;
  alertReason: string | null;
}

export interface CounterfactualCheckResult {
  empToken: string;
  skillName: string;
  originalAttributeSummary: string;
  counterfactualAttributeSummary: string;
  originalPriorityTier: string;
  counterfactualPriorityTier: string;
  originalBudgetInr: number;
  counterfactualBudgetInr: number;
  passed: boolean;
  explanation: string;
}

export interface FairnessAuditReport {
  dimensions: FairnessDimensionMetrics[];
  counterfactualChecks: CounterfactualCheckResult[];
  overallStatus: 'Equity Parity Alert' | 'Within Tolerance';
  alertCount: number;
}

export type HrbpDecisionType =
  | 'Approve'
  | 'Adjust Budget/Course'
  | 'Reclassify as Non-Training Fix'
  | 'Send Back for Calibration';

export interface VerificationChecklist {
  gapMathReviewed: boolean;
  tnaGateConfirmed: boolean;
  fairnessAuditReviewed: boolean;
  advisoryOnlyAcknowledged: boolean;
}

export interface AuditSignOffRecord {
  id: string;
  cohortId: string;
  cohortName: string;
  hrbpName: string;
  decision: HrbpDecisionType;
  notes: string;
  verifiedChecks: VerificationChecklist;
  signedAtIso: string;
  snapshotHash: string;
}

export interface CohortDataset {
  id: string;
  name: string;
  description: string;
  budgetCapInr: number;
  employees: RawEmployeeRecord[];
}

export interface AiCohortEnrichment {
  generatedAtIso: string;
  modelUsed: string;
  cohortExecutiveSummary: string;
  employeeInsights: Record<
    string,
    {
      tnaReasoning: string;
      tailoredCoachingNote: string;
      kirkpatrickNarrative: string;
    }
  >;
}
