import React, { useState } from 'react';
import {
  CheckCircle2,
  Download,
  FileText,
  Lock,
  Printer,
  ShieldAlert,
  Unlock,
} from 'lucide-react';
import type {
  AiCohortEnrichment,
  AuditSignOffRecord,
  ComputedEmployeeAnalysis,
  FairnessAuditReport,
  HrbpDecisionType,
  VerificationChecklist,
} from '../types/hr';
import { exportAnalysesToCsv } from '../utils/analyticsEngine';

interface Tab5Props {
  cohortId: string;
  cohortName: string;
  analyses: ComputedEmployeeAnalysis[];
  fairness: FairnessAuditReport;
  aiEnrichment: AiCohortEnrichment | null;
  activeSignOff: AuditSignOffRecord | null;
  signOffLedger: AuditSignOffRecord[];
  onCommitSignOff: (record: AuditSignOffRecord) => void;
}

const DECISIONS: HrbpDecisionType[] = [
  'Approve',
  'Adjust Budget/Course',
  'Reclassify as Non-Training Fix',
  'Send Back for Calibration',
];

export const Tab5SignOffLedger: React.FC<Tab5Props> = ({
  cohortId,
  cohortName,
  analyses,
  fairness,
  aiEnrichment,
  activeSignOff,
  signOffLedger,
  onCommitSignOff,
}) => {
  const [evidenceIndex, setEvidenceIndex] = useState(
    Math.min(1, Math.max(0, analyses.length - 1))
  );
  const [hrbpName, setHrbpName] = useState('Meenakshi Iyer, Lead HRBP');
  const [decision, setDecision] = useState<HrbpDecisionType>(
    activeSignOff?.decision ?? 'Approve'
  );
  const [notes, setNotes] = useState(
    activeSignOff?.notes ??
      'Reviewed weighted skill-gap math, confirmed TNA blocks for non-training bottlenecks, and flagged regional rating parity for Q4 manager calibration.'
  );
  const [checks, setChecks] = useState<VerificationChecklist>(
    activeSignOff?.verifiedChecks ?? {
      gapMathReviewed: false,
      tnaGateConfirmed: false,
      fairnessAuditReviewed: false,
      advisoryOnlyAcknowledged: false,
    }
  );
  const [formError, setFormError] = useState<string | null>(null);

  const safeIdx = Math.min(evidenceIndex, Math.max(0, analyses.length - 1));
  const inspected = analyses[safeIdx];

  const allChecksTicked =
    checks.gapMathReviewed &&
    checks.tnaGateConfirmed &&
    checks.fairnessAuditReviewed &&
    checks.advisoryOnlyAcknowledged;

  const isUnlocked = Boolean(activeSignOff);

  const handleSignOff = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!hrbpName.trim()) {
      setFormError('Enter the reviewing HRBP name before signing off.');
      return;
    }
    if (!allChecksTicked) {
      setFormError('All four human verification checkboxes must be confirmed.');
      return;
    }

    const totalSpend = analyses.reduce((s, a) => s + a.recommendedBudgetInr, 0);
    const snapshotHash = `AUD_${Math.abs(
      analyses.length * 997 + totalSpend + fairness.alertCount * 31
    )
      .toString(16)
      .toUpperCase()}`;

    const record: AuditSignOffRecord = {
      id: `SIGNOFF-${Date.now()}`,
      cohortId,
      cohortName,
      hrbpName: hrbpName.trim(),
      decision,
      notes: notes.trim(),
      verifiedChecks: { ...checks },
      signedAtIso: new Date().toISOString(),
      snapshotHash,
    };
    onCommitSignOff(record);
  };

  const handleExportCsv = () => {
    if (!isUnlocked) return;
    const csv = exportAnalysesToCsv(analyses, activeSignOff);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `skillorbit_signed_ledger_${cohortId}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportIdp = () => {
    if (!isUnlocked || !activeSignOff) return;
    const lines: string[] = [
      `SKILLORBIT L&D — HUMAN-VERIFIED INDIVIDUAL DEVELOPMENT PLANS (IDP)`,
      `Cohort: ${cohortName}`,
      `HRBP Sign-Off: ${activeSignOff.hrbpName} | Decision: ${activeSignOff.decision}`,
      `Audit Snapshot: ${activeSignOff.snapshotHash} | Signed At: ${activeSignOff.signedAtIso}`,
      `Guardrail: Advisory Only — Never auto-issues PIPs, alters appraisals, or commits L&D budget.`,
      `========================================================================`,
      '',
    ];

    for (const a of analyses) {
      lines.push(
        `Employee: ${a.raw.fullName} (${a.sanitized.empToken} / ${a.sanitized.hashedEmployeeId})`
      );
      lines.push(`Role: ${a.raw.roleTitle} (${a.raw.roleLevel}) | Skill: ${a.raw.skillName}`);
      lines.push(
        `Weighted Gap Index: ${a.weightedGapIndex.toFixed(2)} (${a.priorityTier}) | TNA Gate: ${a.tnaClassification}`
      );
      if (a.isTrainingBlocked || !a.plan702010) {
        lines.push(`ACTION: COURSES BLOCKED (₹0). ${a.nonTrainingRemediation}`);
      } else {
        lines.push(
          `Allocated Budget: INR ${a.recommendedBudgetInr.toLocaleString('en-IN')} | Weekly Limit: ${a.recommendedWeeklyHours} hrs/wk`
        );
        lines.push(`  - 10% Formal: ${a.plan702010.formal10.title} (${a.plan702010.formal10.provider})`);
        lines.push(`  - 20% Coaching: ${a.plan702010.coaching20.action} (${a.plan702010.coaching20.cadence})`);
        lines.push(`  - 70% OTJ Stretch: ${a.plan702010.otj70.stretchTask}`);
        if (a.kirkpatrickRoi) {
          lines.push(`  - Kirkpatrick L3 (60d): ${a.kirkpatrickRoi.l3Behavior60Day}`);
          lines.push(`  - Kirkpatrick L4 (KPI): ${a.kirkpatrickRoi.l4BusinessKpi}`);
        }
      }
      lines.push('');
    }

    const blob = new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `skillorbit_idp_pack_${cohortId}.txt`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Explicit Non-Punitive Guardrail Banner */}
      <section
        role="note"
        className="bg-[#0F172A] text-white border border-slate-800 rounded-lg p-5 flex items-start gap-3"
      >
        <ShieldAlert className="w-5 h-5 text-teal-400 shrink-0 mt-0.5" />
        <div>
          <div className="text-sm font-semibold">
            Advisory Only — Never auto-issues PIPs, alters appraisals, or commits L&amp;D budget
          </div>
          <p className="text-xs text-slate-300 mt-1">
            All skill-gap priorities, TNA root-cause blocks, and 70-20-10 allocations remain non-binding recommendations until verified and signed off by an authorized HRBP below.
          </p>
        </div>
      </section>

      {/* Visible 4-Stage Flow */}
      <section className="bg-white border border-slate-200 rounded-lg p-5">
        <div className="text-xs font-semibold text-slate-500 mb-3">
          Governance &amp; Verification Chain
        </div>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3 items-stretch">
          <div className="p-3.5 rounded border border-slate-200 bg-slate-50">
            <div className="text-xs font-mono text-teal-700 font-semibold">Stage 1 · AI Says</div>
            <div className="text-sm font-semibold text-[#0F172A] mt-1">
              Sanitized 70-20-10 Proposal
            </div>
            <div className="text-xs text-slate-600 mt-1">
              {analyses.filter((a) => !a.isTrainingBlocked).length} eligible plans ·{' '}
              {analyses.filter((a) => a.isTrainingBlocked).length} non-training blocks
            </div>
          </div>

          <div className="p-3.5 rounded border border-slate-200 bg-slate-50">
            <div className="text-xs font-mono text-teal-700 font-semibold">Stage 2 · Evidence</div>
            <div className="text-sm font-semibold text-[#0F172A] mt-1">
              Verbatim Math &amp; Equity Audit
            </div>
            <div className="text-xs text-slate-600 mt-1">
              Gap formulas, divergence flags &amp; {fairness.alertCount} parity alert(s)
            </div>
          </div>

          <div
            className={`p-3.5 rounded border ${
              isUnlocked
                ? 'border-teal-300 bg-teal-50/50'
                : 'border-amber-300 bg-amber-50/50'
            }`}
          >
            <div className="text-xs font-mono text-slate-700 font-semibold">
              Stage 3 · Human Verification
            </div>
            <div className="text-sm font-semibold text-[#0F172A] mt-1">
              {isUnlocked ? 'Verified by HRBP' : 'Awaiting HRBP Review'}
            </div>
            <div className="text-xs text-slate-600 mt-1">
              {isUnlocked ? activeSignOff?.hrbpName : 'Confirm 4 governance checks below'}
            </div>
          </div>

          <div
            className={`p-3.5 rounded border ${
              isUnlocked
                ? 'border-teal-400 bg-teal-50'
                : 'border-slate-200 bg-slate-50'
            }`}
          >
            <div className="text-xs font-mono text-slate-700 font-semibold">
              Stage 4 · Final Conclusion
            </div>
            <div className="text-sm font-semibold text-[#0F172A] mt-1">
              {isUnlocked ? activeSignOff?.decision : 'Exports Locked'}
            </div>
            <div className="text-xs text-slate-600 mt-1">
              {isUnlocked
                ? `IDP / CSV / Print unlocked (${activeSignOff?.snapshotHash})`
                : 'Complete Human HRBP Sign-Off to export'}
            </div>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Verbatim Evidence & Audit Log Panel */}
        <section className="bg-white border border-slate-200 rounded-lg p-6">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-slate-200">
            <div>
              <h2 className="text-base font-semibold text-[#0F172A]">
                Verbatim Evidence &amp; Audit Log
              </h2>
              <p className="text-xs text-slate-600 mt-0.5">
                Inspect exact gap math, TNA triage proof, sanitized payload status, and confidence score.
              </p>
            </div>
            {inspected && (
              <select
                aria-label="Select employee for audit evidence"
                value={safeIdx}
                onChange={(e) => setEvidenceIndex(Number(e.target.value))}
                className="px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-md"
              >
                {analyses.map((a, idx) => (
                  <option key={a.raw.employeeId} value={idx}>
                    {a.raw.fullName} ({a.sanitized.empToken})
                  </option>
                ))}
              </select>
            )}
          </div>

          {inspected && (
            <div className="mt-4 space-y-4">
              <div className="grid grid-cols-3 gap-3 text-xs bg-slate-50 p-3.5 rounded">
                <div>
                  <div className="text-slate-500">Payload Status</div>
                  <div className="font-mono font-semibold text-teal-800 mt-0.5">
                    PII Redacted ({inspected.sanitized.droppedFields.length} fields dropped)
                  </div>
                </div>
                <div>
                  <div className="text-slate-500">Confidence Score</div>
                  <div className="font-mono font-bold text-[#0F172A] tabular-nums mt-0.5">
                    {inspected.confidenceScore} / 100
                  </div>
                </div>
                <div>
                  <div className="text-slate-500">TNA Gate</div>
                  <div className="font-semibold text-[#0F172A] mt-0.5">
                    {inspected.tnaClassification}
                  </div>
                </div>
              </div>

              <div>
                <div className="text-xs font-semibold text-slate-700 mb-1.5">
                  Exact Gap Math &amp; Triage Proof
                </div>
                <ul className="space-y-1.5 text-xs font-mono text-slate-700 bg-slate-50 p-3.5 rounded">
                  {inspected.verbatimEvidence.map((item, i) => (
                    <li key={i} className="leading-relaxed">
                      {item}
                    </li>
                  ))}
                </ul>
              </div>

              {aiEnrichment?.employeeInsights[inspected.sanitized.empToken] && (
                <div className="p-3 bg-teal-50/50 rounded text-xs text-slate-800">
                  <strong className="text-teal-900">AI TNA &amp; Coaching Trace: </strong>
                  {aiEnrichment.employeeInsights[inspected.sanitized.empToken].tnaReasoning}
                </div>
              )}
            </div>
          )}
        </section>

        {/* Human HRBP Sign-Off Checkpoint */}
        <section className="bg-white border border-slate-200 rounded-lg p-6">
          <div className="flex items-center justify-between pb-4 border-b border-slate-200">
            <div>
              <h2 className="text-base font-semibold text-[#0F172A]">
                05. Human HRBP Approval Checkpoint
              </h2>
              <p className="text-xs text-slate-600 mt-0.5">
                Sign-off is required before unlocking IDP, CSV, or Print exports.
              </p>
            </div>
            <span
              className={`inline-flex items-center gap-1.5 text-xs font-semibold ${
                isUnlocked ? 'text-teal-700' : 'text-amber-700'
              }`}
            >
              {isUnlocked ? <Unlock className="w-4 h-4" /> : <Lock className="w-4 h-4" />}
              <span>{isUnlocked ? 'Exports Unlocked' : 'Exports Locked'}</span>
            </span>
          </div>

          <form onSubmit={handleSignOff} className="mt-4 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="hrbp-name-input" className="block text-xs font-medium text-slate-700 mb-1">
                  Reviewing HRBP Name
                </label>
                <input
                  id="hrbp-name-input"
                  type="text"
                  value={hrbpName}
                  onChange={(e) => setHrbpName(e.target.value)}
                  className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600"
                />
              </div>

              <div>
                <label htmlFor="hrbp-decision-select" className="block text-xs font-medium text-slate-700 mb-1">
                  HRBP Governance Decision
                </label>
                <select
                  id="hrbp-decision-select"
                  value={decision}
                  onChange={(e) => setDecision(e.target.value as HrbpDecisionType)}
                  className="w-full px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600"
                >
                  {DECISIONS.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label htmlFor="hrbp-notes-input" className="block text-xs font-medium text-slate-700 mb-1">
                Sign-Off Rationale &amp; Calibration Notes
              </label>
              <textarea
                id="hrbp-notes-input"
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="w-full p-2.5 text-xs border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>

            <fieldset className="space-y-2 pt-1">
              <legend className="text-xs font-semibold text-slate-700 mb-1">
                Required Human Verification Checks
              </legend>
              <label className="flex items-start gap-2 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={checks.gapMathReviewed}
                  onChange={(e) =>
                    setChecks((c) => ({ ...c, gapMathReviewed: e.target.checked }))
                  }
                  className="mt-0.5 rounded border-slate-300 text-teal-700 focus:ring-teal-600"
                />
                <span>Verified weighted skill-gap math and rater divergence alerts (|Self − Manager| &ge; 1.5).</span>
              </label>
              <label className="flex items-start gap-2 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={checks.tnaGateConfirmed}
                  onChange={(e) =>
                    setChecks((c) => ({ ...c, tnaGateConfirmed: e.target.checked }))
                  }
                  className="mt-0.5 rounded border-slate-300 text-teal-700 focus:ring-teal-600"
                />
                <span>Confirmed TNA triage blocks formal course spend for workload/SOP bottlenecks.</span>
              </label>
              <label className="flex items-start gap-2 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={checks.fairnessAuditReviewed}
                  onChange={(e) =>
                    setChecks((c) => ({ ...c, fairnessAuditReviewed: e.target.checked }))
                  }
                  className="mt-0.5 rounded border-slate-300 text-teal-700 focus:ring-teal-600"
                />
                <span>Reviewed Control-Group Equity Parity Audit and Counterfactual Invariance checks.</span>
              </label>
              <label className="flex items-start gap-2 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={checks.advisoryOnlyAcknowledged}
                  onChange={(e) =>
                    setChecks((c) => ({ ...c, advisoryOnlyAcknowledged: e.target.checked }))
                  }
                  className="mt-0.5 rounded border-slate-300 text-teal-700 focus:ring-teal-600"
                />
                <span>Confirmed Advisory Only guardrail (no automated PIPs, appraisal edits, or budget commitments).</span>
              </label>
            </fieldset>

            {formError && (
              <div className="p-2.5 text-xs bg-rose-50 border border-rose-200 text-rose-800 rounded">
                {formError}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                type="submit"
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#0F172A] rounded-md hover:bg-[#1E293B] cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4 text-teal-400" />
                <span>Human HRBP Sign-Off</span>
              </button>

              {activeSignOff && (
                <span className="text-xs font-mono text-teal-700">
                  Signed: {activeSignOff.decision} · {activeSignOff.snapshotHash}
                </span>
              )}
            </div>
          </form>

          {/* Gated Export Actions */}
          <div className="mt-6 pt-4 border-t border-slate-200">
            <div className="text-xs font-semibold text-slate-700 mb-2.5">
              Final Conclusion Deliverables {isUnlocked ? '(Unlocked)' : '(Locked Pending HRBP Sign-Off)'}
            </div>
            <div className="flex flex-wrap gap-2.5">
              <button
                type="button"
                disabled={!isUnlocked}
                onClick={handleExportIdp}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-md border border-slate-300 bg-white text-[#0F172A] hover:bg-slate-50 disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
              >
                <FileText className="w-3.5 h-3.5 text-teal-700" />
                <span>Export IDP Briefs</span>
              </button>

              <button
                type="button"
                disabled={!isUnlocked}
                onClick={handleExportCsv}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-md border border-slate-300 bg-white text-[#0F172A] hover:bg-slate-50 disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-teal-700" />
                <span>Export Signed CSV</span>
              </button>

              <button
                type="button"
                disabled={!isUnlocked}
                onClick={() => isUnlocked && window.print()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-md border border-slate-300 bg-white text-[#0F172A] hover:bg-slate-50 disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5 text-teal-700" />
                <span>Print Executive Ledger</span>
              </button>
            </div>
          </div>
        </section>
      </div>

      {/* Persistent HRBP Sign-Off Audit Ledger */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <h3 className="text-base font-semibold text-[#0F172A]">
            HRBP Sign-Off Audit Ledger
          </h3>
          <span className="text-xs font-mono text-slate-500 tabular-nums">
            {signOffLedger.length} recorded sign-off(s)
          </span>
        </div>

        {signOffLedger.length === 0 ? (
          <div className="p-6 text-sm text-slate-500">
            No HRBP sign-offs recorded for this session yet. Complete Stage 3 verification above to append an immutable audit entry.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                  <th className="py-2.5 px-4">Snapshot Hash</th>
                  <th className="py-2.5 px-4">Cohort</th>
                  <th className="py-2.5 px-4">HRBP</th>
                  <th className="py-2.5 px-4">Decision</th>
                  <th className="py-2.5 px-4">Notes</th>
                  <th className="py-2.5 px-4">Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-xs">
                {signOffLedger.map((entry) => (
                  <tr key={entry.id}>
                    <td className="py-2.5 px-4 font-mono font-semibold text-teal-800 whitespace-nowrap">
                      {entry.snapshotHash}
                    </td>
                    <td className="py-2.5 px-4 text-slate-800">{entry.cohortName}</td>
                    <td className="py-2.5 px-4 font-medium text-[#0F172A]">{entry.hrbpName}</td>
                    <td className="py-2.5 px-4 font-semibold text-teal-800 whitespace-nowrap">
                      {entry.decision}
                    </td>
                    <td className="py-2.5 px-4 text-slate-600 max-w-md">{entry.notes}</td>
                    <td className="py-2.5 px-4 font-mono text-slate-500 whitespace-nowrap">
                      {new Date(entry.signedAtIso).toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
