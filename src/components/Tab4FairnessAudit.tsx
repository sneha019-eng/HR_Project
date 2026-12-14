import React from 'react';
import { AlertTriangle, CheckCircle2, Scale, Shield } from 'lucide-react';
import type { FairnessAuditReport } from '../types/hr';

interface Tab4Props {
  fairness: FairnessAuditReport;
  cohortName: string;
}

export const Tab4FairnessAudit: React.FC<Tab4Props> = ({ fairness, cohortName }) => {
  return (
    <div className="space-y-6">
      {/* Parity Overview Banner */}
      <section
        className={`border rounded-lg p-6 ${
          fairness.overallStatus === 'Equity Parity Alert'
            ? 'bg-amber-50/70 border-amber-300'
            : 'bg-teal-50/60 border-teal-300'
        }`}
      >
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div className="flex items-start gap-3">
            {fairness.overallStatus === 'Equity Parity Alert' ? (
              <AlertTriangle className="w-6 h-6 text-amber-700 shrink-0 mt-0.5" />
            ) : (
              <CheckCircle2 className="w-6 h-6 text-teal-700 shrink-0 mt-0.5" />
            )}
            <div>
              <h2 className="text-lg font-semibold text-[#0F172A]">
                04. Bias &amp; Fairness Audit: {fairness.overallStatus}
              </h2>
              <p className="text-sm text-slate-700 mt-1">
                Evaluating {cohortName} across equal Objective KPI control tiers. Triggers Equity Parity Alert if Manager Rating variance &ge; 15% or L&amp;D spend disparity &ge; 20%.
              </p>
            </div>
          </div>

          <div className="shrink-0 text-right font-mono tabular-nums">
            <div className="text-xs text-slate-600">Parity Alerts Triggered</div>
            <div className="text-2xl font-bold text-[#0F172A]">{fairness.alertCount} / 3</div>
          </div>
        </div>
      </section>

      {/* Demographic Holdout Assurance */}
      <section className="bg-white border border-slate-200 rounded-lg p-5 flex items-start gap-3">
        <Shield className="w-5 h-5 text-teal-700 shrink-0 mt-0.5" />
        <div className="text-xs text-slate-700 leading-relaxed">
          <strong className="text-[#0F172A]">Isolated Fairness Engine Architecture:</strong>{' '}
          Gender, Age Band, and Location (HQ vs. Regional) are stripped from AI prompts and never enter recommendation math. They are evaluated strictly in this isolated post-computation audit to surface manager rating bias or regional budget under-allocation among peers with equivalent Objective KPI scores.
        </div>
      </section>

      {/* Control-Group Benchmark Cards */}
      <div className="space-y-4">
        {fairness.dimensions.map((dim) => (
          <section
            key={dim.dimension}
            className="bg-white border border-slate-200 rounded-lg p-6"
          >
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-slate-200">
              <div>
                <h3 className="text-base font-semibold text-[#0F172A]">{dim.dimension}</h3>
                <div className="text-xs text-slate-500 mt-0.5">
                  Control Group: Objective KPI Tier = <span className="font-medium text-slate-700">{dim.kpiTierControlled}</span>
                </div>
              </div>

              <div className="flex items-center gap-6 font-mono tabular-nums text-xs">
                <div>
                  <span className="text-slate-500">Rating Variance: </span>
                  <span
                    className={`font-bold ${
                      dim.ratingVariancePct >= 15 ? 'text-amber-700' : 'text-teal-700'
                    }`}
                  >
                    {dim.ratingVariancePct.toFixed(1)}%
                  </span>
                </div>
                <div>
                  <span className="text-slate-500">Budget Disparity: </span>
                  <span
                    className={`font-bold ${
                      dim.budgetDisparityPct >= 20 ? 'text-amber-700' : 'text-teal-700'
                    }`}
                  >
                    {dim.budgetDisparityPct.toFixed(1)}%
                  </span>
                </div>
                <span
                  className={`font-sans font-semibold ${
                    dim.hasEquityParityAlert ? 'text-amber-800' : 'text-teal-700'
                  }`}
                >
                  {dim.hasEquityParityAlert ? 'Equity Parity Alert' : 'Within Tolerance'}
                </span>
              </div>
            </div>

            {dim.alertReason && (
              <div className="mt-4 p-3 bg-amber-50 border border-amber-200 rounded text-xs text-amber-900">
                <strong>Calibration Recommended:</strong> {dim.alertReason}
              </div>
            )}

            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-xs font-semibold text-slate-600">
                    <th className="py-2 pr-4">Subgroup</th>
                    <th className="py-2 px-4 text-right">Headcount</th>
                    <th className="py-2 px-4 text-right">Avg Objective KPI</th>
                    <th className="py-2 px-4 text-right">Avg Manager Rating</th>
                    <th className="py-2 pl-4 text-right">Avg Recommended Spend</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-sm">
                  {dim.groups.map((g) => (
                    <tr key={g.groupName}>
                      <td className="py-2.5 pr-4 font-medium text-[#0F172A]">{g.groupName}</td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-xs">
                        {g.count}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-xs">
                        {g.avgObjectiveKpi.toFixed(2)} / 5.0
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-xs font-semibold">
                        {g.avgManagerRating.toFixed(2)} / 5.0
                      </td>
                      <td className="py-2.5 pl-4 text-right font-mono tabular-nums text-xs font-semibold text-teal-800">
                        ₹{g.avgRecommendedSpendInr.toLocaleString('en-IN')}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        ))}
      </div>

      {/* Counterfactual Invariance Check */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div className="flex items-start gap-2.5">
            <Scale className="w-5 h-5 text-teal-700 shrink-0 mt-0.5" />
            <div>
              <h3 className="text-base font-semibold text-[#0F172A]">
                Counterfactual Invariance Check
              </h3>
              <p className="text-xs text-slate-600 mt-0.5">
                Verifies that identical skill &amp; KPI profiles produce identical priority tiers and INR learning budgets when Gender, Age Band, and Location are flipped.
              </p>
            </div>
          </div>
          <span className="text-xs font-mono font-semibold text-teal-700 shrink-0">
            {fairness.counterfactualChecks.filter((c) => c.passed).length} /{' '}
            {fairness.counterfactualChecks.length} Invariant
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                <th className="py-2.5 px-4">Token &amp; Skill</th>
                <th className="py-2.5 px-4">Original Attributes</th>
                <th className="py-2.5 px-4">Swapped Counterfactual</th>
                <th className="py-2.5 px-4">Tier Comparison</th>
                <th className="py-2.5 px-4 text-right">Budget Invariance</th>
                <th className="py-2.5 px-4">Result</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-xs">
              {fairness.counterfactualChecks.map((cf) => (
                <tr key={cf.empToken}>
                  <td className="py-3 px-4">
                    <div className="font-mono font-semibold text-[#0F172A]">{cf.empToken}</div>
                    <div className="text-slate-600">{cf.skillName}</div>
                  </td>
                  <td className="py-3 px-4 text-slate-700">{cf.originalAttributeSummary}</td>
                  <td className="py-3 px-4 text-slate-700">{cf.counterfactualAttributeSummary}</td>
                  <td className="py-3 px-4 font-mono">
                    {cf.originalPriorityTier} &rarr; {cf.counterfactualPriorityTier}
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums">
                    ₹{cf.originalBudgetInr.toLocaleString('en-IN')} &rarr; ₹
                    {cf.counterfactualBudgetInr.toLocaleString('en-IN')}
                  </td>
                  <td className="py-3 px-4">
                    <span
                      className={`font-semibold ${
                        cf.passed ? 'text-teal-700' : 'text-rose-700'
                      }`}
                    >
                      {cf.passed ? 'PASS (Invariant)' : 'FAIL'}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
