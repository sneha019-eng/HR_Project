import React, { useMemo, useState } from 'react';
import { AlertTriangle, Ban, CheckCircle2, Search, SlidersHorizontal } from 'lucide-react';
import type {
  AiCohortEnrichment,
  ComputedEmployeeAnalysis,
  TnaClassification,
} from '../types/hr';

interface Tab2Props {
  analyses: ComputedEmployeeAnalysis[];
  tnaOverrides: Record<string, TnaClassification>;
  aiEnrichment: AiCohortEnrichment | null;
  onOverrideTna: (employeeId: string, classification: TnaClassification) => void;
}

type FilterMode = 'all' | 'divergence' | 'blocked' | 'trainable';

export const Tab2SkillGapMatrix: React.FC<Tab2Props> = ({
  analyses,
  tnaOverrides,
  aiEnrichment,
  onOverrideTna,
}) => {
  const [search, setSearch] = useState('');
  const [filterMode, setFilterMode] = useState<FilterMode>('all');
  const [selectedId, setSelectedId] = useState<string>(
    analyses[1]?.raw.employeeId ?? analyses[0]?.raw.employeeId ?? ''
  );

  const avgWeightedGap =
    analyses.length > 0
      ? analyses.reduce((sum, a) => sum + a.weightedGapIndex, 0) / analyses.length
      : 0;
  const divergenceCount = analyses.filter((a) => a.hasRaterDivergence).length;
  const blockedCount = analyses.filter((a) => a.isTrainingBlocked).length;
  const trainableCount = analyses.length - blockedCount;

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return analyses.filter((a) => {
      const matchesSearch =
        !q ||
        a.raw.fullName.toLowerCase().includes(q) ||
        a.sanitized.empToken.toLowerCase().includes(q) ||
        a.raw.skillName.toLowerCase().includes(q) ||
        a.raw.roleTitle.toLowerCase().includes(q);
      if (!matchesSearch) return false;
      if (filterMode === 'divergence') return a.hasRaterDivergence;
      if (filterMode === 'blocked') return a.isTrainingBlocked;
      if (filterMode === 'trainable') return !a.isTrainingBlocked;
      return true;
    });
  }, [analyses, search, filterMode]);

  const selected =
    analyses.find((a) => a.raw.employeeId === selectedId) ?? filtered[0] ?? analyses[0];

  return (
    <div className="space-y-6">
      {/* KPI Summary Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 bg-white border border-slate-200 rounded-lg divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
        <div className="p-5">
          <div className="text-xs font-medium text-slate-500">Avg Weighted Gap Index</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-[#0F172A] mt-1">
            {avgWeightedGap.toFixed(2)}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            Weighted by Criticality × Skill Half-Life
          </div>
        </div>
        <div className="p-5">
          <div className="text-xs font-medium text-slate-500">Rater Divergence Alerts</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-amber-700 mt-1">
            {divergenceCount}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            Threshold: |Self − Manager| &ge; 1.5
          </div>
        </div>
        <div className="p-5">
          <div className="text-xs font-medium text-slate-500">Trainable Skill Gaps</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-teal-700 mt-1">
            {trainableCount}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            Cleared for 70-20-10 course allocation
          </div>
        </div>
        <div className="p-5">
          <div className="text-xs font-medium text-slate-500">Non-Training TNA Blocks</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-rose-700 mt-1">
            {blockedCount}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            Workload or Tooling/SOP bottlenecks blocked
          </div>
        </div>
      </section>

      {/* Filter & Search Bar */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3 bg-white border border-slate-200 rounded-lg p-4">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            aria-label="Search skill-gap matrix"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search employee, token, role, or skill..."
            className="w-full pl-9 pr-3 py-1.5 text-sm bg-slate-50 border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600"
          />
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-md overflow-x-auto">
          {(
            [
              ['all', `All (${analyses.length})`],
              ['divergence', `Divergence >= 1.5 (${divergenceCount})`],
              ['blocked', `TNA Blocked (${blockedCount})`],
              ['trainable', `Eligible (${trainableCount})`],
            ] as Array<[FilterMode, string]>
          ).map(([mode, label]) => (
            <button
              key={mode}
              type="button"
              onClick={() => setFilterMode(mode)}
              className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                filterMode === mode
                  ? 'bg-white text-[#0F172A] shadow-sm'
                  : 'text-slate-600 hover:text-[#0F172A]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Main Matrix Table */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-[#0F172A]">
              02. Weighted Multi-Rater Skill-Gap Matrix &amp; TNA Root-Cause Triage Gate
            </h2>
            <p className="text-xs text-slate-600 mt-0.5">
              Select any row to inspect weighted gap math, rater divergence diagnostics, and TNA gate classification.
            </p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                <th className="py-2.5 px-4">Employee / Token</th>
                <th className="py-2.5 px-4">Skill &amp; Half-Life</th>
                <th className="py-2.5 px-4 text-right">Target / Curr</th>
                <th className="py-2.5 px-4 text-right">Weighted Gap</th>
                <th className="py-2.5 px-4">Rater Divergence</th>
                <th className="py-2.5 px-4">TNA Triage Gate</th>
                <th className="py-2.5 px-4">Course Eligibility</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-sm">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-sm text-slate-500">
                    No employees match the current filter.
                  </td>
                </tr>
              ) : (
                filtered.map((a) => {
                  const isSelected = selected?.raw.employeeId === a.raw.employeeId;
                  return (
                    <tr
                      key={a.raw.employeeId}
                      onClick={() => setSelectedId(a.raw.employeeId)}
                      className={`cursor-pointer transition-colors ${
                        isSelected ? 'bg-teal-50/50' : 'hover:bg-slate-50'
                      }`}
                    >
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="font-medium text-[#0F172A]">{a.raw.fullName}</div>
                        <div className="text-xs font-mono text-slate-500">
                          {a.sanitized.empToken} · {a.raw.roleLevel}
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="text-xs font-medium text-[#0F172A]">{a.raw.skillName}</div>
                        <div className="text-xs text-slate-500 tabular-nums">
                          {a.raw.criticality} ({a.criticalityWeight.toFixed(2)}x) · {a.raw.halfLifeYears}yr Half-Life ({a.halfLifeUrgency.toFixed(2)}x)
                        </div>
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-xs whitespace-nowrap">
                        <span className="font-semibold text-[#0F172A]">
                          {a.raw.targetProficiency.toFixed(1)}
                        </span>
                        <span className="text-slate-400"> / </span>
                        <span className="text-slate-700">{a.weightedCurrentScore.toFixed(2)}</span>
                        <div className="text-[11px] text-slate-500">
                          S:{a.raw.selfRating.toFixed(1)} M:{a.raw.managerRating.toFixed(1)} K:{a.raw.objectiveKpiScore.toFixed(1)}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                        <span className="text-sm font-bold text-[#0F172A]">
                          {a.weightedGapIndex.toFixed(2)}
                        </span>
                        <div
                          className={`text-xs font-sans font-medium ${
                            a.priorityTier === 'Critical'
                              ? 'text-rose-700'
                              : a.priorityTier === 'High'
                                ? 'text-amber-700'
                                : 'text-teal-700'
                          }`}
                        >
                          {a.priorityTier}
                        </div>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        {a.hasRaterDivergence ? (
                          <div className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-800">
                            <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                            <span className="font-mono tabular-nums">
                              Δ {a.raterDivergence.toFixed(2)} (Alert)
                            </span>
                          </div>
                        ) : (
                          <span className="text-xs font-mono tabular-nums text-slate-500">
                            Δ {a.raterDivergence.toFixed(2)} (Aligned)
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span
                          className={`text-xs font-medium ${
                            a.tnaClassification === 'Skill/Knowledge Gap'
                              ? 'text-teal-800'
                              : a.tnaClassification === 'Workload/Capacity Issue'
                                ? 'text-rose-800'
                                : 'text-amber-800'
                          }`}
                        >
                          {a.tnaClassification}
                        </span>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        {a.isTrainingBlocked ? (
                          <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-rose-700">
                            <Ban className="w-3.5 h-3.5 shrink-0" />
                            <span>Courses Blocked</span>
                          </div>
                        ) : (
                          <div className="inline-flex items-center gap-1.5 text-xs font-medium text-teal-700">
                            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                            <span className="font-mono tabular-nums">
                              ₹{a.recommendedBudgetInr.toLocaleString('en-IN')}
                            </span>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Selected Employee Gap Proof & TNA Override Panel */}
      {selected && (
        <section className="bg-white border border-slate-200 rounded-lg p-6">
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 pb-4 border-b border-slate-200">
            <div>
              <h3 className="text-base font-semibold text-[#0F172A]">
                Diagnostic Proof &amp; TNA Root-Cause Gate: {selected.raw.fullName} ({selected.sanitized.empToken})
              </h3>
              <p className="text-xs text-slate-600 mt-0.5">
                {selected.raw.roleTitle} · {selected.raw.skillName}
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <SlidersHorizontal className="w-4 h-4 text-slate-500" />
              <label htmlFor="tna-override-select" className="text-xs font-medium text-slate-700">
                HRBP TNA Override:
              </label>
              <select
                id="tna-override-select"
                value={tnaOverrides[selected.raw.employeeId] ?? selected.tnaClassification}
                onChange={(e) =>
                  onOverrideTna(selected.raw.employeeId, e.target.value as TnaClassification)
                }
                className="px-3 py-1.5 text-xs font-medium bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600"
              >
                <option value="Skill/Knowledge Gap">Skill/Knowledge Gap (Allow 70-20-10)</option>
                <option value="Tooling/SOP Bottleneck">Tooling/SOP Bottleneck (Block Courses)</option>
                <option value="Workload/Capacity Issue">Workload/Capacity Issue (Block Courses)</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 pt-5">
            <div>
              <h4 className="text-xs font-semibold text-slate-700 mb-2">
                Weighted Multi-Rater Math &amp; Evidence
              </h4>
              <ul className="space-y-1.5 text-xs font-mono text-slate-700 bg-slate-50 p-4 rounded border border-slate-200">
                {selected.verbatimEvidence.map((line, i) => (
                  <li key={i} className="leading-relaxed">
                    {line}
                  </li>
                ))}
              </ul>
            </div>

            <div className="space-y-4">
              <div>
                <h4 className="text-xs font-semibold text-slate-700 mb-1.5">
                  TNA Gate Rationale
                </h4>
                <p className="text-sm text-slate-700 leading-relaxed">{selected.tnaRationale}</p>
              </div>

              {aiEnrichment?.employeeInsights[selected.sanitized.empToken] && (
                <div className="pt-3 border-t border-slate-200">
                  <h4 className="text-xs font-semibold text-teal-800 mb-1">
                    AI TNA Reasoning ({aiEnrichment.modelUsed})
                  </h4>
                  <p className="text-sm text-slate-700 leading-relaxed">
                    {aiEnrichment.employeeInsights[selected.sanitized.empToken].tnaReasoning}
                  </p>
                </div>
              )}

              {selected.hasRaterDivergence && (
                <div className="p-3 bg-amber-50 border border-amber-200 rounded text-xs text-amber-900">
                  <strong>Rater Calibration Required:</strong> Self-rating ({selected.raw.selfRating.toFixed(1)}) and Manager rating ({selected.raw.managerRating.toFixed(1)}) diverge by {selected.raterDivergence.toFixed(2)} points while Objective KPI is {selected.raw.objectiveKpiScore.toFixed(1)}. Verify manager rubric before finalizing L&amp;D spend.
                </div>
              )}
            </div>
          </div>
        </section>
      )}
    </div>
  );
};
