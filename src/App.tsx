import React, { useEffect, useMemo, useState } from 'react';
import { Sparkles } from 'lucide-react';
import { SAMPLE_COHORTS } from './data/sampleCohorts';
import type {
  AiCohortEnrichment,
  AuditSignOffRecord,
  CohortDataset,
  ComputedEmployeeAnalysis,
  RawEmployeeRecord,
  TnaClassification,
} from './types/hr';
import {
  computeCohortAnalyses,
  computeCohortFairnessAudit,
} from './utils/analyticsEngine';
import { Tab1CohortInput } from './components/Tab1CohortInput';
import { Tab2SkillGapMatrix } from './components/Tab2SkillGapMatrix';
import { Tab3RecommenderRoi } from './components/Tab3RecommenderRoi';
import { Tab4FairnessAudit } from './components/Tab4FairnessAudit';
import { Tab5SignOffLedger } from './components/Tab5SignOffLedger';

type ActiveTab = 1 | 2 | 3 | 4 | 5;

const TABS: Array<{ id: ActiveTab; label: string; shortLabel: string }> = [
  { id: 1, label: 'Cohort Input & PII Shield', shortLabel: 'Cohort & PII' },
  { id: 2, label: 'Skill-Gap Matrix & TNA Triage', shortLabel: 'Skill-Gap & TNA' },
  { id: 3, label: '70-20-10 Recommender & ROI', shortLabel: '70-20-10 & ROI' },
  { id: 4, label: 'Bias & Fairness Audit', shortLabel: 'Fairness Audit' },
  { id: 5, label: 'HRBP Sign-Off & Audit Ledger', shortLabel: 'HRBP Sign-Off' },
];

const LEDGER_STORAGE_KEY = 'skillorbit_signoff_ledger_v1';

export default function App() {
  const initialSample = SAMPLE_COHORTS[0];

  const [activeTab, setActiveTab] = useState<ActiveTab>(1);
  const [cohortId, setCohortId] = useState<string>(initialSample.id);
  const [cohortName, setCohortName] = useState<string>(initialSample.name);
  const [budgetCapInr, setBudgetCapInr] = useState<number>(initialSample.budgetCapInr);
  const [employees, setEmployees] = useState<RawEmployeeRecord[]>(initialSample.employees);
  const [tnaOverrides, setTnaOverrides] = useState<Record<string, TnaClassification>>({});

  const [aiEnrichment, setAiEnrichment] = useState<AiCohortEnrichment | null>(null);
  const [isGeneratingAi, setIsGeneratingAi] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);

  const [signOffLedger, setSignOffLedger] = useState<AuditSignOffRecord[]>(() => {
    try {
      const saved = window.localStorage.getItem(LEDGER_STORAGE_KEY);
      return saved ? (JSON.parse(saved) as AuditSignOffRecord[]) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    try {
      window.localStorage.setItem(LEDGER_STORAGE_KEY, JSON.stringify(signOffLedger));
    } catch {
      // Ignore storage quota errors
    }
  }, [signOffLedger]);

  // Compute dynamic weighted skill-gap math, TNA gates (with HRBP overrides), and 70-20-10 plans
  const baseAnalyses = useMemo(
    () => computeCohortAnalyses(employees, budgetCapInr),
    [employees, budgetCapInr]
  );

  const analyses: ComputedEmployeeAnalysis[] = useMemo(() => {
    return baseAnalyses.map((a) => {
      const override = tnaOverrides[a.raw.employeeId];
      if (!override || override === a.tnaClassification) return a;

      const isBlocked = override !== 'Skill/Knowledge Gap';
      if (isBlocked) {
        return {
          ...a,
          tnaClassification: override,
          isTrainingBlocked: true,
          recommendedBudgetInr: 0,
          budgetCapUtilizationPct: 0,
          recommendedWeeklyHours: 0,
          plan702010: null,
          kirkpatrickRoi: null,
          nonTrainingRemediation:
            override === 'Workload/Capacity Issue'
              ? 'HRBP Reclassified: Workload/Capacity Issue — rebalance account/sprint load before training.'
              : 'HRBP Reclassified: Tooling/SOP Bottleneck — resolve system/process blockers before training.',
          tnaRationale: `Manually classified by HRBP as ${override}. Formal training courses are blocked.`,
        };
      }

      // If HRBP overrode a blocked case back to trainable Skill/Knowledge Gap, compute a capped 70-20-10 plan
      const fallbackBudget = Math.min(budgetCapInr, Math.round((budgetCapInr * 0.8) / 500) * 500);
      const hrs = Math.min(a.raw.weeklyAvailabilityHours, 2.5);
      return {
        ...a,
        tnaClassification: 'Skill/Knowledge Gap',
        isTrainingBlocked: false,
        recommendedBudgetInr: fallbackBudget,
        budgetCapUtilizationPct: budgetCapInr > 0 ? Math.round((fallbackBudget / budgetCapInr) * 100) : 0,
        recommendedWeeklyHours: hrs,
        nonTrainingRemediation: null,
        tnaRationale: 'Cleared by HRBP override as a trainable Skill/Knowledge Gap.',
        plan702010: {
          formal10: {
            title: `${a.raw.skillName} Applied Track`,
            provider: 'Enterprise L&D Curated Partner',
            costInr: fallbackBudget,
            hoursPerWeek: hrs,
            format: hrs <= 2 ? 'Self-paced Micro-Module' : 'Guided Cohort Workshop',
          },
          coaching20: {
            action: `Bi-weekly peer & manager coaching on ${a.raw.skillName}`,
            mentorRole: 'Senior Peer / Functional Lead',
            cadence: '45 mins / fortnight',
          },
          otj70: {
            stretchTask: `Execute 60-day applied project demonstrating ${a.raw.skillName}`,
            deliverable: 'Reviewed production / account artifact',
            durationDays: 60,
          },
        },
        kirkpatrickRoi: {
          l3Behavior60Day: `Applies ${a.raw.skillName} practices consistently within 60 days.`,
          l4BusinessKpi: `Improves role KPI trajectory toward >= ${a.raw.targetProficiency.toFixed(1)}/5.0 target.`,
          baselineMetric: `KPI ${a.raw.objectiveKpiScore.toFixed(1)}/5.0`,
          targetMetric: `Target ${a.raw.targetProficiency.toFixed(1)}/5.0`,
        },
      };
    });
  }, [baseAnalyses, tnaOverrides, budgetCapInr]);

  const fairness = useMemo(
    () => computeCohortFairnessAudit(analyses, budgetCapInr),
    [analyses, budgetCapInr]
  );

  const activeSignOff = useMemo(
    () => signOffLedger.find((entry) => entry.cohortId === cohortId) ?? null,
    [signOffLedger, cohortId]
  );

  const handleSelectSample = (sample: CohortDataset) => {
    setCohortId(sample.id);
    setCohortName(sample.name);
    setBudgetCapInr(sample.budgetCapInr);
    setEmployees(sample.employees);
    setTnaOverrides({});
    setAiEnrichment(null);
    setAiError(null);
  };

  const handleReplaceEmployees = (name: string, nextEmployees: RawEmployeeRecord[]) => {
    setCohortId(`custom-${Date.now()}`);
    setCohortName(name);
    setEmployees(nextEmployees);
    setTnaOverrides({});
    setAiEnrichment(null);
    setAiError(null);
  };

  const handleAddEmployee = (emp: RawEmployeeRecord) => {
    setEmployees((prev) => [...prev, emp]);
    setAiEnrichment(null);
  };

  const handleRunAiAnalysis = async () => {
    setAiError(null);
    setIsGeneratingAi(true);
    try {
      // Strictly send ONLY PII-redacted tokens and sanitized fields
      const sanitizedPayload = analyses.map((a) => ({
        empToken: a.sanitized.empToken,
        roleTitle: a.sanitized.roleTitle,
        roleLevel: a.sanitized.roleLevel,
        department: a.sanitized.department,
        weeklyAvailabilityHours: a.sanitized.weeklyAvailabilityHours,
        isHiPo: a.sanitized.isHiPo,
        skillName: a.sanitized.skillName,
        criticality: a.sanitized.criticality,
        halfLifeYears: a.sanitized.halfLifeYears,
        targetProficiency: a.sanitized.targetProficiency,
        selfRating: a.sanitized.selfRating,
        managerRating: a.sanitized.managerRating,
        objectiveKpiScore: a.sanitized.objectiveKpiScore,
        weightedGapIndex: a.weightedGapIndex,
        tnaClassification: a.tnaClassification,
        recommendedBudgetInr: a.recommendedBudgetInr,
        sanitizedManagerComment: a.sanitized.sanitizedManagerComment,
      }));

      const resp = await fetch('/api/analyze-cohort', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          cohortName,
          budgetCapInr,
          employees: sanitizedPayload,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        setAiError(data.error || 'AI synthesis failed.');
        return;
      }
      setAiEnrichment(data as AiCohortEnrichment);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Network error calling AI service.');
    } finally {
      setIsGeneratingAi(false);
    }
  };

  const handleCommitSignOff = (record: AuditSignOffRecord) => {
    setSignOffLedger((prev) => [
      record,
      ...prev.filter((item) => item.cohortId !== record.cohortId),
    ]);
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAFC] text-[#0F172A] overflow-x-hidden">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="no-print bg-[#0F172A] text-white border-b border-slate-800">
        <div className="max-w-[1440px] mx-auto px-6 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single text element wordmark */}
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              setActiveTab(1);
            }}
            className="text-lg font-bold tracking-tight text-white whitespace-nowrap shrink-0"
          >
            SkillOrbit L&amp;D
          </a>

          {/* Zone 2: 5 concise single-line tab links */}
          <nav
            role="tablist"
            aria-label="SkillOrbit L&D Workflow Tabs"
            className="hidden xl:flex items-center gap-6 h-full"
          >
            {TABS.map((tab) => {
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  role="tab"
                  type="button"
                  aria-selected={isActive}
                  onClick={() => setActiveTab(tab.id)}
                  className={`h-full inline-flex items-center text-sm font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    isActive
                      ? 'border-[#14B8A6] text-white'
                      : 'border-transparent text-slate-300 hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: 1 primary CTA */}
          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={() => {
                setActiveTab(3);
                void handleRunAiAnalysis();
              }}
              disabled={isGeneratingAi}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#0D9488] rounded-md hover:bg-[#14B8A6] hover:text-[#0F172A] transition-colors whitespace-nowrap shrink-0 disabled:opacity-60 cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>{isGeneratingAi ? 'Synthesizing...' : 'Run AI Synthesis'}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Responsive Tab Strip for < xl viewports */}
      <div className="no-print xl:hidden bg-[#1E293B] border-b border-slate-700 px-4 overflow-x-auto">
        <div role="tablist" aria-label="Mobile Workflow Tabs" className="flex items-center gap-4">
          {TABS.map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                role="tab"
                type="button"
                aria-selected={isActive}
                onClick={() => setActiveTab(tab.id)}
                className={`py-3 text-xs font-medium border-b-2 whitespace-nowrap shrink-0 cursor-pointer ${
                  isActive
                    ? 'border-[#14B8A6] text-white'
                    : 'border-transparent text-slate-300 hover:text-white'
                }`}
              >
                {tab.shortLabel}
              </button>
            );
          })}
        </div>
      </div>

      {/* Workspace Title & Cohort Context Strip */}
      <div className="bg-white border-b border-slate-200">
        <div className="max-w-[1440px] mx-auto px-6 py-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-[#0F172A] tracking-tight">
              SkillOrbit L&amp;D: Skill-Gap Matrix &amp; 70-20-10 Course Recommender
            </h1>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-600">
              <span>{cohortName}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">{employees.length} Employees</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                Cap ₹{budgetCapInr.toLocaleString('en-IN')}/employee
              </span>
              <span aria-hidden="true">·</span>
              <span
                className={`font-semibold ${
                  fairness.overallStatus === 'Equity Parity Alert'
                    ? 'text-amber-700'
                    : 'text-teal-700'
                }`}
              >
                Fairness: {fairness.overallStatus}
              </span>
              <span aria-hidden="true">·</span>
              <span className={activeSignOff ? 'text-teal-700 font-semibold' : 'text-slate-600'}>
                Sign-Off: {activeSignOff ? `${activeSignOff.decision} (${activeSignOff.snapshotHash})` : 'Pending HRBP Review'}
              </span>
              <span aria-hidden="true">·</span>
              <span>Made by Sneha Lad &amp; Harsh Rajput</span>
            </div>
          </div>

          <div className="no-print flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setActiveTab((prev) => (prev > 1 ? ((prev - 1) as ActiveTab) : 1))}
              disabled={activeTab === 1}
              className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
            >
              Previous Tab
            </button>
            <button
              type="button"
              onClick={() => setActiveTab((prev) => (prev < 5 ? ((prev + 1) as ActiveTab) : 5))}
              disabled={activeTab === 5}
              className="px-3 py-1.5 text-xs font-medium text-white bg-[#0F172A] rounded-md hover:bg-[#1E293B] disabled:bg-slate-200 disabled:text-slate-400 cursor-pointer disabled:cursor-not-allowed"
            >
              Next Tab
            </button>
          </div>
        </div>
      </div>

      {/* Main Content Viewport */}
      <main className="flex-1 max-w-[1440px] w-full mx-auto px-6 py-6">
        {activeTab === 1 && (
          <Tab1CohortInput
            activeCohortId={cohortId}
            cohortName={cohortName}
            budgetCapInr={budgetCapInr}
            employees={employees}
            analyses={analyses}
            onSelectSample={handleSelectSample}
            onUpdateBudgetCap={setBudgetCapInr}
            onReplaceEmployees={handleReplaceEmployees}
            onAddEmployee={handleAddEmployee}
          />
        )}

        {activeTab === 2 && (
          <Tab2SkillGapMatrix
            analyses={analyses}
            tnaOverrides={tnaOverrides}
            aiEnrichment={aiEnrichment}
            onOverrideTna={(employeeId, classification) =>
              setTnaOverrides((prev) => ({ ...prev, [employeeId]: classification }))
            }
          />
        )}

        {activeTab === 3 && (
          <Tab3RecommenderRoi
            analyses={analyses}
            budgetCapInr={budgetCapInr}
            aiEnrichment={aiEnrichment}
            isGeneratingAi={isGeneratingAi}
            aiError={aiError}
            onRunAiAnalysis={handleRunAiAnalysis}
          />
        )}

        {activeTab === 4 && (
          <Tab4FairnessAudit fairness={fairness} cohortName={cohortName} />
        )}

        {activeTab === 5 && (
          <Tab5SignOffLedger
            cohortId={cohortId}
            cohortName={cohortName}
            analyses={analyses}
            fairness={fairness}
            aiEnrichment={aiEnrichment}
            activeSignOff={activeSignOff}
            signOffLedger={signOffLedger}
            onCommitSignOff={handleCommitSignOff}
          />
        )}
      </main>

      {/* Quiet Footer */}
      <footer className="no-print border-t border-slate-200 bg-white mt-8">
        <div className="max-w-[1440px] mx-auto px-6 py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs text-slate-500">
          <span>
            SkillOrbit L&amp;D · Made by Sneha Lad &amp; Harsh Rajput · Responsible HRBP Analytics Workbench
          </span>
          <span>
            Advisory Only — Human HRBP verification required prior to any L&amp;D budget commitment.
          </span>
        </div>
      </footer>
    </div>
  );
}
