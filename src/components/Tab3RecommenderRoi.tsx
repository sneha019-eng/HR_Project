import React from 'react';
import { Ban, BookOpen, Briefcase, Sparkles, TrendingUp, Users, AlertCircle } from 'lucide-react';
import type { AiCohortEnrichment, ComputedEmployeeAnalysis } from '../types/hr';

interface Tab3Props {
  analyses: ComputedEmployeeAnalysis[];
  budgetCapInr: number;
  aiEnrichment: AiCohortEnrichment | null;
  isGeneratingAi: boolean;
  aiError: string | null;
  onRunAiAnalysis: () => void;
}

export const Tab3RecommenderRoi: React.FC<Tab3Props> = ({
  analyses,
  budgetCapInr,
  aiEnrichment,
  isGeneratingAi,
  aiError,
  onRunAiAnalysis,
}) => {
  const totalAllocated = analyses.reduce((s, a) => s + a.recommendedBudgetInr, 0);
  const maxCohortBudget = analyses.length * budgetCapInr;
  const blockedCount = analyses.filter((a) => a.isTrainingBlocked).length;
  const savedFromBlocking = blockedCount * budgetCapInr;
  const trainable = analyses.filter((a) => !a.isTrainingBlocked);
  const avgStudyHours =
    trainable.length > 0
      ? trainable.reduce((s, a) => s + a.recommendedWeeklyHours, 0) / trainable.length
      : 0;

  return (
    <div className="space-y-6">
      {/* Header & AI Synthesis Control */}
      <section className="bg-white border border-slate-200 rounded-lg p-6">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 pb-5 border-b border-slate-200">
          <div>
            <h2 className="text-lg font-semibold text-[#0F172A]">
              03. Budget-Capped 70-20-10 Recommender &amp; Kirkpatrick ROI
            </h2>
            <p className="text-sm text-slate-600 mt-1">
              10% Formal Courses · 20% Peer/Manager Coaching · 70% On-the-Job Stretch Tasks capped at ₹{budgetCapInr.toLocaleString('en-IN')}/employee and weekly availability limits.
            </p>
          </div>
          <button
            type="button"
            onClick={onRunAiAnalysis}
            disabled={isGeneratingAi || analyses.length === 0}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium text-white bg-teal-700 rounded-md hover:bg-teal-800 disabled:opacity-60 whitespace-nowrap shrink-0 max-w-full cursor-pointer"
          >
            <Sparkles className="w-4 h-4 shrink-0" />
            <span>
              {isGeneratingAi
                ? 'Synthesizing...'
                : 'Synthesize AI Insights'}
            </span>
          </button>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-6 pt-5">
          <div>
            <div className="text-xs font-medium text-slate-500">Recommended Spend</div>
            <div className="text-xl font-bold font-mono tabular-nums text-[#0F172A] mt-1">
              ₹{totalAllocated.toLocaleString('en-IN')}
            </div>
            <div className="text-xs text-slate-500 font-mono tabular-nums mt-0.5">
              of ₹{maxCohortBudget.toLocaleString('en-IN')} max cap
            </div>
          </div>
          <div>
            <div className="text-xs font-medium text-slate-500">Waste Prevented (TNA Gate)</div>
            <div className="text-xl font-bold font-mono tabular-nums text-teal-700 mt-1">
              ₹{savedFromBlocking.toLocaleString('en-IN')}
            </div>
            <div className="text-xs text-slate-500 mt-0.5">
              {blockedCount} non-training issues blocked
            </div>
          </div>
          <div>
            <div className="text-xs font-medium text-slate-500">Avg Weekly Learning Load</div>
            <div className="text-xl font-bold font-mono tabular-nums text-[#0F172A] mt-1">
              {avgStudyHours.toFixed(1)} hrs/wk
            </div>
            <div className="text-xs text-slate-500 mt-0.5">
              Respects leave &amp; capacity caps
            </div>
          </div>
          <div>
            <div className="text-xs font-medium text-slate-500">ROI Horizon</div>
            <div className="text-xl font-bold font-mono tabular-nums text-[#0F172A] mt-1">
              60 Days
            </div>
            <div className="text-xs text-slate-500 mt-0.5">
              Mapped to Kirkpatrick L3 &amp; L4
            </div>
          </div>
        </div>

        {aiError && (
          <div className="mt-4 flex items-start gap-2 p-3 text-xs bg-rose-50 border border-rose-200 text-rose-800 rounded">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span className="min-w-0 break-words">{aiError}</span>
          </div>
        )}

        {aiEnrichment && (
          <div className="mt-4 p-4 bg-teal-50/50 border border-teal-200 rounded-md">
            <div className="flex items-center justify-between text-xs font-semibold text-teal-900 mb-1">
              <span>AI Executive Cohort Synthesis ({aiEnrichment.modelUsed})</span>
              <span className="font-mono font-normal text-teal-700">
                PII-Redacted Payload Verified
              </span>
            </div>
            <p className="text-sm text-slate-800 leading-relaxed">
              {aiEnrichment.cohortExecutiveSummary}
            </p>
          </div>
        )}
      </section>

      {/* Per-Employee 70-20-10 & Non-Training Cards */}
      <div className="space-y-4">
        {analyses.map((a) => {
          const aiNote = aiEnrichment?.employeeInsights[a.sanitized.empToken];
          return (
            <article
              key={a.raw.employeeId}
              className="bg-white border border-slate-200 rounded-lg p-5"
            >
              <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-2 pb-4 border-b border-slate-200">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-base font-semibold text-[#0F172A]">
                      {a.raw.fullName}
                    </h3>
                    <span className="text-xs font-mono text-slate-500">
                      {a.sanitized.empToken} · {a.raw.roleTitle} ({a.raw.roleLevel})
                    </span>
                    {a.raw.isHiPo && (
                      <span className="text-xs font-medium text-teal-700">· HiPo Succession</span>
                    )}
                  </div>
                  <div className="text-xs text-slate-600 mt-1">
                    Skill Target: <span className="font-medium text-slate-800">{a.raw.skillName}</span> · Weighted Gap {a.weightedGapIndex.toFixed(2)} ({a.priorityTier}) · Weekly Cap {a.raw.weeklyAvailabilityHours.toFixed(1)}h
                  </div>
                </div>

                <div className="flex items-center gap-4 shrink-0 font-mono tabular-nums text-sm">
                  {a.isTrainingBlocked ? (
                    <span className="inline-flex items-center gap-1.5 text-xs font-sans font-semibold text-rose-700">
                      <Ban className="w-4 h-4" />
                      Courses Blocked · ₹0
                    </span>
                  ) : (
                    <div className="text-right">
                      <div className="font-bold text-teal-800">
                        ₹{a.recommendedBudgetInr.toLocaleString('en-IN')}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {a.budgetCapUtilizationPct.toFixed(0)}% of ₹{budgetCapInr.toLocaleString('en-IN')} cap · {a.recommendedWeeklyHours.toFixed(1)}h/wk
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {a.isTrainingBlocked || !a.plan702010 ? (
                <div className="pt-4 grid grid-cols-1 lg:grid-cols-3 gap-4">
                  <div className="lg:col-span-2 p-3.5 bg-rose-50/70 border border-rose-200 rounded text-xs text-rose-900">
                    <div className="font-semibold mb-1">
                      TNA Gate Blocked Formal Training ({a.tnaClassification})
                    </div>
                    <p className="leading-relaxed">{a.nonTrainingRemediation}</p>
                  </div>
                  <div className="p-3.5 bg-slate-50 border border-slate-200 rounded text-xs text-slate-700">
                    <div className="font-semibold text-slate-900 mb-1">Evidence &amp; Next Step</div>
                    <p className="leading-relaxed">{a.tnaRationale}</p>
                  </div>
                </div>
              ) : (
                <div className="pt-4 space-y-4">
                  <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                    {/* 10% Formal */}
                    <div className="p-3.5 bg-slate-50 border border-slate-200 rounded">
                      <div className="flex items-center gap-1.5 text-xs font-semibold text-[#0F172A] mb-1.5">
                        <BookOpen className="w-3.5 h-3.5 text-teal-700" />
                        <span>10% Formal Learning</span>
                      </div>
                      <div className="text-xs font-medium text-slate-900">
                        {a.plan702010.formal10.title}
                      </div>
                      <div className="text-xs text-slate-600 mt-1">
                        {a.plan702010.formal10.provider}
                      </div>
                      <div className="text-[11px] font-mono text-slate-500 mt-2 tabular-nums">
                        {a.plan702010.formal10.format} · {a.plan702010.formal10.hoursPerWeek}h/wk · ₹{a.plan702010.formal10.costInr.toLocaleString('en-IN')}
                      </div>
                    </div>

                    {/* 20% Coaching */}
                    <div className="p-3.5 bg-slate-50 border border-slate-200 rounded">
                      <div className="flex items-center gap-1.5 text-xs font-semibold text-[#0F172A] mb-1.5">
                        <Users className="w-3.5 h-3.5 text-teal-700" />
                        <span>20% Peer / Manager Coaching</span>
                      </div>
                      <div className="text-xs text-slate-800 leading-relaxed">
                        {a.plan702010.coaching20.action}
                      </div>
                      <div className="text-[11px] font-mono text-slate-500 mt-2">
                        Mentor: {a.plan702010.coaching20.mentorRole} · {a.plan702010.coaching20.cadence}
                      </div>
                    </div>

                    {/* 70% OTJ */}
                    <div className="p-3.5 bg-slate-50 border border-slate-200 rounded">
                      <div className="flex items-center gap-1.5 text-xs font-semibold text-[#0F172A] mb-1.5">
                        <Briefcase className="w-3.5 h-3.5 text-teal-700" />
                        <span>70% On-the-Job Stretch ({a.plan702010.otj70.durationDays}d)</span>
                      </div>
                      <div className="text-xs text-slate-800 leading-relaxed">
                        {a.plan702010.otj70.stretchTask}
                      </div>
                      <div className="text-[11px] font-mono text-slate-500 mt-2">
                        Deliverable: {a.plan702010.otj70.deliverable}
                      </div>
                    </div>
                  </div>

                  {/* Kirkpatrick L3 & L4 */}
                  {a.kirkpatrickRoi && (
                    <div className="pt-3 border-t border-slate-200 grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
                      <div className="flex items-start gap-2">
                        <TrendingUp className="w-4 h-4 text-teal-700 shrink-0 mt-0.5" />
                        <div>
                          <span className="font-semibold text-[#0F172A]">
                            Kirkpatrick L3 (60-Day Behavior):{' '}
                          </span>
                          <span className="text-slate-700">{a.kirkpatrickRoi.l3Behavior60Day}</span>
                        </div>
                      </div>
                      <div>
                        <span className="font-semibold text-[#0F172A]">
                          Kirkpatrick L4 (Business KPI):{' '}
                        </span>
                        <span className="text-slate-700">{a.kirkpatrickRoi.l4BusinessKpi}</span>
                      </div>
                    </div>
                  )}

                  {aiNote && (
                    <div className="p-3 bg-teal-50/40 border border-teal-200 rounded text-xs text-slate-800 space-y-1">
                      <div>
                        <strong className="text-teal-900">AI Tailored Coaching Note:</strong>{' '}
                        {aiNote.tailoredCoachingNote}
                      </div>
                      <div>
                        <strong className="text-teal-900">AI ROI Narrative:</strong>{' '}
                        {aiNote.kirkpatrickNarrative}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </article>
          );
        })}
      </div>
    </div>
  );
};
