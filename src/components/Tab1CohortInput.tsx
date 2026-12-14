import React, { useState } from 'react';
import {
  ShieldCheck,
  Eye,
  EyeOff,
  Upload,
  Download,
  Sparkles,
  Plus,
  AlertCircle,
  CheckCircle2,
} from 'lucide-react';
import type {
  ComputedEmployeeAnalysis,
  CohortDataset,
  RawEmployeeRecord,
  RoleCriticality,
} from '../types/hr';
import { SAMPLE_COHORTS } from '../data/sampleCohorts';
import { generateCsvTemplate, parseCsvToCohort } from '../utils/analyticsEngine';
import { scrubFreeTextPII } from '../utils/piiShield';

interface Tab1Props {
  activeCohortId: string;
  cohortName: string;
  budgetCapInr: number;
  employees: RawEmployeeRecord[];
  analyses: ComputedEmployeeAnalysis[];
  onSelectSample: (sample: CohortDataset) => void;
  onUpdateBudgetCap: (cap: number) => void;
  onReplaceEmployees: (name: string, employees: RawEmployeeRecord[]) => void;
  onAddEmployee: (emp: RawEmployeeRecord) => void;
}

export const Tab1CohortInput: React.FC<Tab1Props> = ({
  activeCohortId,
  cohortName,
  budgetCapInr,
  employees,
  analyses,
  onSelectSample,
  onUpdateBudgetCap,
  onReplaceEmployees,
  onAddEmployee,
}) => {
  const [showPiiPreview, setShowPiiPreview] = useState(true);
  const [selectedTokenIndex, setSelectedTokenIndex] = useState(0);
  const [csvText, setCsvText] = useState('');
  const [csvStatus, setCsvStatus] = useState<{ type: 'error' | 'success'; msg: string } | null>(null);

  // Custom unstructured appraisal parser state
  const [appraisalName, setAppraisalName] = useState('');
  const [appraisalNote, setAppraisalNote] = useState('');
  const [isParsingAppraisal, setIsParsingAppraisal] = useState(false);
  const [appraisalError, setAppraisalError] = useState<string | null>(null);
  const [appraisalSuccess, setAppraisalSuccess] = useState<string | null>(null);

  // Manual quick-add fallback state
  const [showManualForm, setShowManualForm] = useState(false);
  const [manualName, setManualName] = useState('');
  const [manualRole, setManualRole] = useState('Account Executive');
  const [manualSkill, setManualSkill] = useState('Enterprise Consultative Selling');
  const [manualCrit, setManualCrit] = useState<RoleCriticality>('Core');
  const [manualTarget, setManualTarget] = useState(4.5);
  const [manualSelf, setManualSelf] = useState(3.5);
  const [manualMgr, setManualMgr] = useState(3.2);
  const [manualKpi, setManualKpi] = useState(4.0);
  const [manualHours, setManualHours] = useState(3.0);
  const [manualComment, setManualComment] = useState('');

  const safeIndex = Math.min(selectedTokenIndex, Math.max(0, analyses.length - 1));
  const inspectedAnalysis = analyses[safeIndex];

  const handleDownloadTemplate = () => {
    const csv = generateCsvTemplate();
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'skillorbit_cohort_template.csv';
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const content = String(reader.result || '');
      setCsvText(content);
      const { records, errors } = parseCsvToCohort(content);
      if (errors.length > 0 && records.length === 0) {
        setCsvStatus({ type: 'error', msg: errors[0] });
      } else {
        onReplaceEmployees(`Custom Upload: ${file.name.replace(/\.csv$/i, '')}`, records);
        setSelectedTokenIndex(0);
        setCsvStatus({
          type: 'success',
          msg: `Loaded ${records.length} employee records from ${file.name}.${errors.length ? ` (${errors.length} rows skipped)` : ''}`,
        });
      }
    };
    reader.readAsText(file);
  };

  const handleApplyPastedCsv = () => {
    if (!csvText.trim()) {
      setCsvStatus({ type: 'error', msg: 'Paste CSV rows or upload a .csv file first.' });
      return;
    }
    const { records, errors } = parseCsvToCohort(csvText);
    if (errors.length > 0 && records.length === 0) {
      setCsvStatus({ type: 'error', msg: errors[0] });
      return;
    }
    onReplaceEmployees('Custom Pasted Cohort', records);
    setSelectedTokenIndex(0);
    setCsvStatus({
      type: 'success',
      msg: `Loaded ${records.length} employee records into active cohort.`,
    });
  };

  const handleParseAppraisal = async (e: React.FormEvent) => {
    e.preventDefault();
    setAppraisalError(null);
    setAppraisalSuccess(null);

    if (appraisalNote.trim().length < 15) {
      setAppraisalError('Enter at least 15 characters of manager appraisal notes.');
      return;
    }

    const displayName = appraisalName.trim() || `Custom Employee ${employees.length + 1}`;
    const { sanitized } = scrubFreeTextPII(appraisalNote, displayName);
    const maskedToken = `EMP_TOKEN_${String(employees.length + 1).padStart(3, '0')}`;

    setIsParsingAppraisal(true);
    try {
      const resp = await fetch('/api/parse-appraisal', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rawText: sanitized, maskedToken }),
      });
      const json = await resp.json();
      if (!resp.ok) {
        setAppraisalError(json.error || 'Failed to parse appraisal note.');
        return;
      }

      const p = json.parsed as {
        roleTitle: string;
        department: string;
        skillName: string;
        criticality: string;
        halfLifeYears: number;
        targetProficiency: number;
        selfRating: number;
        managerRating: number;
        objectiveKpiScore: number;
        weeklyAvailabilityHours: number;
        sanitizedSummary: string;
      };

      const crit: RoleCriticality =
        p.criticality === 'Growth' || p.criticality === 'Future-Ready'
          ? p.criticality
          : 'Core';

      const newEmp: RawEmployeeRecord = {
        employeeId: `EMP-${4000 + employees.length + 1}`,
        fullName: displayName,
        email: 'custom.entry@enterprise.in',
        phone: '+91-9800000000',
        gender: 'Female',
        ageBand: '29-35',
        location: 'HQ',
        city: 'Bengaluru',
        collegeBrand: 'Enterprise University',
        ctcInr: 2000000,
        roleTitle: p.roleTitle || 'Specialist',
        roleLevel: 'IC3',
        department: p.department || 'Enterprise Operations',
        medicalLeaveNotes: 'None',
        weeklyAvailabilityHours: Math.max(1, Math.min(8, Number(p.weeklyAvailabilityHours) || 3)),
        isHiPo: false,
        skillName: p.skillName || 'Applied Role Capability',
        criticality: crit,
        halfLifeYears: Math.max(1, Math.min(5, Number(p.halfLifeYears) || 2.5)),
        targetProficiency: Math.max(1, Math.min(5, Number(p.targetProficiency) || 4.3)),
        selfRating: Math.max(1, Math.min(5, Number(p.selfRating) || 3.2)),
        managerRating: Math.max(1, Math.min(5, Number(p.managerRating) || 3.0)),
        objectiveKpiScore: Math.max(1, Math.min(5, Number(p.objectiveKpiScore) || 3.8)),
        managerComment: appraisalNote.trim(),
      };

      onAddEmployee(newEmp);
      setSelectedTokenIndex(employees.length);
      setAppraisalName('');
      setAppraisalNote('');
      setAppraisalSuccess(
        `Parsed via ${json.modelUsed} and added as ${maskedToken} (PII scrubbed before AI call).`
      );
    } catch (err) {
      setAppraisalError(err instanceof Error ? err.message : 'Network error during AI parsing.');
    } finally {
      setIsParsingAppraisal(false);
    }
  };

  const handleManualAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualName.trim() || !manualSkill.trim()) return;
    const newEmp: RawEmployeeRecord = {
      employeeId: `EMP-${4500 + employees.length + 1}`,
      fullName: manualName.trim(),
      email: 'added.manual@enterprise.in',
      phone: '+91-9811112222',
      gender: 'Male',
      ageBand: '29-35',
      location: 'Regional',
      city: 'Pune',
      collegeBrand: 'Regional Institute',
      ctcInr: 1800000,
      roleTitle: manualRole.trim(),
      roleLevel: 'IC3',
      department: 'Enterprise Team',
      medicalLeaveNotes: 'None',
      weeklyAvailabilityHours: manualHours,
      isHiPo: false,
      skillName: manualSkill.trim(),
      criticality: manualCrit,
      halfLifeYears: manualCrit === 'Future-Ready' ? 1.5 : 3.0,
      targetProficiency: manualTarget,
      selfRating: manualSelf,
      managerRating: manualMgr,
      objectiveKpiScore: manualKpi,
      managerComment:
        manualComment.trim() ||
        `${manualName.trim()} requires structured coaching on ${manualSkill.trim()}.`,
    };
    onAddEmployee(newEmp);
    setSelectedTokenIndex(employees.length);
    setManualName('');
    setManualComment('');
    setShowManualForm(false);
  };

  return (
    <div className="space-y-6">
      {/* Sample Cohort Selector + Budget Cap Bar */}
      <section className="bg-white border border-slate-200 rounded-lg p-6">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 pb-5 border-b border-slate-200">
          <div>
            <h2 className="text-lg font-semibold text-[#0F172A]">
              01. Active Cohort Selection &amp; Budget Guardrail
            </h2>
            <p className="text-sm text-slate-600 mt-1">
              Load a pre-configured anonymized Indian mid-market cohort or import custom CSV/appraisal records.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            {SAMPLE_COHORTS.map((sample) => {
              const isActive = activeCohortId === sample.id;
              return (
                <button
                  key={sample.id}
                  type="button"
                  onClick={() => {
                    onSelectSample(sample);
                    setSelectedTokenIndex(0);
                    setCsvStatus(null);
                  }}
                  className={`px-4 py-2 text-sm font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    isActive
                      ? 'bg-[#0F172A] text-white border-[#0F172A]'
                      : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  {sample.id === 'sample-a-sales'
                    ? 'Load Sample A (Sales · 12)'
                    : 'Load Sample B (Engineering · 10)'}
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 pt-5 items-end">
          <div>
            <div className="text-xs font-medium text-slate-500">Active Dataset</div>
            <div className="text-sm font-semibold text-[#0F172A] mt-1">{cohortName}</div>
            <div className="text-xs text-slate-500 mt-0.5 tabular-nums">
              {employees.length} employees · {analyses.filter((a) => a.raw.isHiPo).length} HiPo succession
            </div>
          </div>

          <div>
            <label
              htmlFor="budget-cap-input"
              className="block text-xs font-medium text-slate-700"
            >
              Per-Employee Annual L&amp;D Budget Cap (INR ₹)
            </label>
            <div className="mt-1.5 flex items-center gap-2">
              <input
                id="budget-cap-input"
                type="number"
                min={3000}
                max={150000}
                step={1000}
                value={budgetCapInr}
                onChange={(e) => {
                  const val = Number.parseInt(e.target.value, 10);
                  if (!Number.isNaN(val) && val >= 0) onUpdateBudgetCap(val);
                }}
                className="w-40 px-3 py-2 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
              <span className="text-xs text-slate-500 font-mono tabular-nums">
                Max cohort: ₹{(budgetCapInr * employees.length).toLocaleString('en-IN')}
              </span>
            </div>
          </div>

          <div className="flex md:justify-end">
            <button
              type="button"
              aria-pressed={showPiiPreview}
              onClick={() => setShowPiiPreview((prev) => !prev)}
              className={`inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                showPiiPreview
                  ? 'bg-teal-700 text-white border-teal-700 hover:bg-teal-800'
                  : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
              }`}
            >
              {showPiiPreview ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
              <span>PII Masking Preview: {showPiiPreview ? 'Visible' : 'Hidden'}</span>
            </button>
          </div>
        </div>
      </section>

      {/* PII Masking Preview Side-by-Side */}
      {showPiiPreview && inspectedAnalysis && (
        <section
          aria-label="PII Masking Preview"
          className="bg-white border border-slate-200 rounded-lg p-6"
        >
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-4 border-b border-slate-200">
            <div className="flex items-start gap-3">
              <ShieldCheck className="w-5 h-5 text-teal-700 mt-0.5 shrink-0" />
              <div>
                <h3 className="text-base font-semibold text-[#0F172A]">
                  Automatic PII Redaction Middleware Preview
                </h3>
                <p className="text-xs text-slate-600 mt-0.5">
                  Personal identifiers, contact info, demographics, CTC, college brand, and medical/leave notes are stripped before any AI prompt is built.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <label htmlFor="pii-inspect-select" className="text-xs font-medium text-slate-600">
                Inspect Record:
              </label>
              <select
                id="pii-inspect-select"
                value={safeIndex}
                onChange={(e) => setSelectedTokenIndex(Number(e.target.value))}
                className="px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600"
              >
                {analyses.map((a, idx) => (
                  <option key={a.raw.employeeId} value={idx}>
                    {a.raw.fullName} ({a.sanitized.empToken})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 pt-5">
            {/* Left: Raw HR Input */}
            <div className="rounded-md bg-slate-50 p-4">
              <div className="flex items-center justify-between pb-3 border-b border-slate-200">
                <span className="text-xs font-semibold text-slate-700">
                  Raw HRIS Input (Stays Local in Browser)
                </span>
                <span className="text-xs font-mono text-rose-700">
                  Restricted PII Present
                </span>
              </div>
              <dl className="mt-3 space-y-2 text-xs">
                <div className="grid grid-cols-3 gap-2">
                  <dt className="text-slate-500">Full Name</dt>
                  <dd className="col-span-2 font-medium text-[#0F172A]">{inspectedAnalysis.raw.fullName}</dd>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <dt className="text-slate-500">Employee ID</dt>
                  <dd className="col-span-2 font-mono">{inspectedAnalysis.raw.employeeId}</dd>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <dt className="text-slate-500">Email &amp; Phone</dt>
                  <dd className="col-span-2 font-mono text-slate-700">
                    {inspectedAnalysis.raw.email} · {inspectedAnalysis.raw.phone}
                  </dd>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <dt className="text-slate-500">Gender / Age / Loc</dt>
                  <dd className="col-span-2 text-slate-700">
                    {inspectedAnalysis.raw.gender} · {inspectedAnalysis.raw.ageBand} · {inspectedAnalysis.raw.location} ({inspectedAnalysis.raw.city})
                  </dd>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <dt className="text-slate-500">College &amp; CTC</dt>
                  <dd className="col-span-2 text-slate-700 tabular-nums">
                    {inspectedAnalysis.raw.collegeBrand} · ₹{inspectedAnalysis.raw.ctcInr.toLocaleString('en-IN')}
                  </dd>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <dt className="text-slate-500">Medical/Leave Note</dt>
                  <dd className="col-span-2 text-slate-700">{inspectedAnalysis.raw.medicalLeaveNotes}</dd>
                </div>
                <div className="pt-2 border-t border-slate-200">
                  <dt className="text-slate-500 mb-1">Raw Manager Comment</dt>
                  <dd className="text-slate-800 leading-relaxed bg-white p-2.5 rounded">
                    {inspectedAnalysis.raw.managerComment}
                  </dd>
                </div>
              </dl>
            </div>

            {/* Right: Sanitized AI Payload */}
            <div className="rounded-md bg-teal-50/50 p-4">
              <div className="flex items-center justify-between pb-3 border-b border-teal-200">
                <span className="text-xs font-semibold text-teal-900">
                  Sanitized AI Payload (Sent to Express /api/*)
                </span>
                <span className="text-xs font-mono text-teal-700">
                  0 PII Fields Exposed
                </span>
              </div>
              <dl className="mt-3 space-y-2 text-xs">
                <div className="grid grid-cols-3 gap-2">
                  <dt className="text-slate-500">Masked Token</dt>
                  <dd className="col-span-2 font-mono font-semibold text-teal-900">
                    {inspectedAnalysis.sanitized.empToken}
                  </dd>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <dt className="text-slate-500">Hashed ID</dt>
                  <dd className="col-span-2 font-mono text-slate-700">
                    {inspectedAnalysis.sanitized.hashedEmployeeId}
                  </dd>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <dt className="text-slate-500">Email &amp; Phone</dt>
                  <dd className="col-span-2 font-mono text-slate-500">[DROPPED BY MIDDLEWARE]</dd>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <dt className="text-slate-500">Demographics</dt>
                  <dd className="col-span-2 font-mono text-slate-500">
                    [HELD OUT — Fairness Audit Math Only]
                  </dd>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <dt className="text-slate-500">Role Level</dt>
                  <dd className="col-span-2 font-mono text-slate-800">
                    {inspectedAnalysis.sanitized.roleLevel} ({inspectedAnalysis.sanitized.roleTitle}) · College/CTC Dropped
                  </dd>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <dt className="text-slate-500">Study Availability</dt>
                  <dd className="col-span-2 font-mono text-teal-900 tabular-nums">
                    Weekly_Availability_Hours = {inspectedAnalysis.sanitized.weeklyAvailabilityHours} hrs/wk
                  </dd>
                </div>
                <div className="pt-2 border-t border-teal-200">
                  <dt className="text-slate-500 mb-1">Scrubbed Manager Comment</dt>
                  <dd className="text-slate-900 leading-relaxed bg-white p-2.5 rounded font-mono text-[11px]">
                    {inspectedAnalysis.sanitized.sanitizedManagerComment}
                  </dd>
                </div>
              </dl>
            </div>
          </div>
        </section>
      )}

      {/* Custom CSV Import & Unstructured Appraisal Parser */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* CSV Upload / Paste */}
        <section className="bg-white border border-slate-200 rounded-lg p-6">
          <div className="flex items-center justify-between gap-3 pb-3 border-b border-slate-200">
            <div>
              <h3 className="text-base font-semibold text-[#0F172A]">
                Custom CSV Cohort Import
              </h3>
              <p className="text-xs text-slate-600 mt-0.5">
                Upload or paste HRIS appraisal CSV rows to recompute the entire pipeline live.
              </p>
            </div>
            <button
              type="button"
              onClick={handleDownloadTemplate}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>CSV Template</span>
            </button>
          </div>

          <div className="mt-4 space-y-3">
            <div className="flex items-center gap-3">
              <label
                htmlFor="csv-file-upload"
                className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-[#0F172A] bg-slate-100 border border-slate-300 rounded-md hover:bg-slate-200 cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Upload .csv File</span>
              </label>
              <input
                id="csv-file-upload"
                type="file"
                accept=".csv,text/csv"
                onChange={handleFileUpload}
                className="sr-only"
              />
              <span className="text-xs text-slate-500">or paste CSV content below</span>
            </div>

            <textarea
              aria-label="Paste CSV cohort rows"
              rows={4}
              value={csvText}
              onChange={(e) => setCsvText(e.target.value)}
              placeholder="employeeId,fullName,email,phone,gender,ageBand,location,city,collegeBrand,ctcInr,roleTitle,roleLevel,department,medicalLeaveNotes,weeklyAvailabilityHours,isHiPo,skillName,criticality,halfLifeYears,targetProficiency,selfRating,managerRating,objectiveKpiScore,managerComment"
              className="w-full p-2.5 text-xs font-mono bg-slate-50 border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600"
            />

            <div className="flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={handleApplyPastedCsv}
                className="px-4 py-2 text-xs font-medium text-white bg-[#0F172A] rounded-md hover:bg-[#1E293B] cursor-pointer"
              >
                Apply Pasted CSV
              </button>
              <button
                type="button"
                onClick={() => setShowManualForm((prev) => !prev)}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-teal-700 hover:text-teal-900 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{showManualForm ? 'Hide Manual Row Entry' : 'Add Single Employee Manually'}</span>
              </button>
            </div>

            {csvStatus && (
              <div
                className={`flex items-start gap-2 p-2.5 text-xs rounded border ${
                  csvStatus.type === 'error'
                    ? 'bg-rose-50 border-rose-200 text-rose-800'
                    : 'bg-teal-50 border-teal-200 text-teal-900'
                }`}
              >
                {csvStatus.type === 'error' ? (
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                ) : (
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                )}
                <span>{csvStatus.msg}</span>
              </div>
            )}
          </div>
        </section>

        {/* AI Unstructured Appraisal Text Parser */}
        <section className="bg-white border border-slate-200 rounded-lg p-6">
          <div className="pb-3 border-b border-slate-200">
            <h3 className="text-base font-semibold text-[#0F172A]">
              Live Unstructured Appraisal Parser (AI)
            </h3>
            <p className="text-xs text-slate-600 mt-0.5">
              Paste raw appraisal notes; PII is masked locally before Gemini extracts skill gaps into the active cohort.
            </p>
          </div>

          <form onSubmit={handleParseAppraisal} className="mt-4 space-y-3">
            <div>
              <label htmlFor="appraisal-emp-name" className="block text-xs font-medium text-slate-700 mb-1">
                Employee Name (Masked Locally Before AI Call)
              </label>
              <input
                id="appraisal-emp-name"
                type="text"
                value={appraisalName}
                onChange={(e) => setAppraisalName(e.target.value)}
                placeholder="e.g., Sneha Lad or Harsh Rajput"
                className="w-full px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>

            <div>
              <label htmlFor="appraisal-raw-text" className="block text-xs font-medium text-slate-700 mb-1">
                Raw Manager Appraisal Note
              </label>
              <textarea
                id="appraisal-raw-text"
                rows={3}
                value={appraisalNote}
                onChange={(e) => setAppraisalNote(e.target.value)}
                placeholder="e.g., Rated 4.2 on KPIs in Q3, self-rating 4.4 vs manager 2.7 on Kubernetes FinOps. Available 3 hrs/week for structured labs."
                className="w-full p-2.5 text-xs bg-slate-50 border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>

            <button
              type="submit"
              disabled={isParsingAppraisal}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-teal-700 rounded-md hover:bg-teal-800 disabled:opacity-60 cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>{isParsingAppraisal ? 'Scrubbing PII & Parsing...' : 'Parse Appraisal & Add to Cohort'}</span>
            </button>

            {appraisalError && (
              <div className="flex items-start gap-2 p-2.5 text-xs bg-rose-50 border border-rose-200 text-rose-800 rounded">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span className="min-w-0 break-words">{appraisalError}</span>
              </div>
            )}
            {appraisalSuccess && (
              <div className="flex items-start gap-2 p-2.5 text-xs bg-teal-50 border border-teal-200 text-teal-900 rounded">
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{appraisalSuccess}</span>
              </div>
            )}
          </form>
        </section>
      </div>

      {/* Optional Manual Quick-Add Form */}
      {showManualForm && (
        <section className="bg-white border border-slate-200 rounded-lg p-6">
          <h3 className="text-base font-semibold text-[#0F172A] pb-3 border-b border-slate-200">
            Add Single Employee Record Manually
          </h3>
          <form onSubmit={handleManualAdd} className="mt-4 grid grid-cols-1 md:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Full Name</label>
              <input
                type="text"
                required
                value={manualName}
                onChange={(e) => setManualName(e.target.value)}
                placeholder="Employee full name"
                className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-md"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Role Title</label>
              <input
                type="text"
                value={manualRole}
                onChange={(e) => setManualRole(e.target.value)}
                className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-md"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Target Skill</label>
              <input
                type="text"
                required
                value={manualSkill}
                onChange={(e) => setManualSkill(e.target.value)}
                className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-md"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Criticality</label>
              <select
                value={manualCrit}
                onChange={(e) => setManualCrit(e.target.value as RoleCriticality)}
                className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-md bg-white"
              >
                <option value="Core">Core</option>
                <option value="Growth">Growth</option>
                <option value="Future-Ready">Future-Ready</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Target (1–5)</label>
              <input
                type="number"
                step="0.1"
                min={1}
                max={5}
                value={manualTarget}
                onChange={(e) => setManualTarget(Number(e.target.value))}
                className="w-full px-3 py-1.5 text-sm font-mono border border-slate-300 rounded-md"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Self Rating (1–5)</label>
              <input
                type="number"
                step="0.1"
                min={1}
                max={5}
                value={manualSelf}
                onChange={(e) => setManualSelf(Number(e.target.value))}
                className="w-full px-3 py-1.5 text-sm font-mono border border-slate-300 rounded-md"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Manager Rating (1–5)</label>
              <input
                type="number"
                step="0.1"
                min={1}
                max={5}
                value={manualMgr}
                onChange={(e) => setManualMgr(Number(e.target.value))}
                className="w-full px-3 py-1.5 text-sm font-mono border border-slate-300 rounded-md"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Objective KPI (1–5) &amp; Hrs/Wk</label>
              <div className="flex gap-2">
                <input
                  type="number"
                  step="0.1"
                  min={1}
                  max={5}
                  value={manualKpi}
                  onChange={(e) => setManualKpi(Number(e.target.value))}
                  className="w-1/2 px-2 py-1.5 text-sm font-mono border border-slate-300 rounded-md"
                />
                <input
                  type="number"
                  step="0.5"
                  min={0.5}
                  max={10}
                  value={manualHours}
                  onChange={(e) => setManualHours(Number(e.target.value))}
                  className="w-1/2 px-2 py-1.5 text-sm font-mono border border-slate-300 rounded-md"
                />
              </div>
            </div>
            <div className="md:col-span-3">
              <label className="block text-xs font-medium text-slate-700 mb-1">Manager Comment (optional)</label>
              <input
                type="text"
                value={manualComment}
                onChange={(e) => setManualComment(e.target.value)}
                placeholder="Include 'overload' or 'broken CRM / SOP' to test non-training triage blocking"
                className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-md"
              />
            </div>
            <div className="flex items-end">
              <button
                type="submit"
                className="w-full px-4 py-2 text-xs font-medium text-white bg-teal-700 rounded-md hover:bg-teal-800 cursor-pointer"
              >
                Add to Cohort
              </button>
            </div>
          </form>
        </section>
      )}

      {/* Active Cohort Roster Preview */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <h3 className="text-base font-semibold text-[#0F172A]">
            Active Cohort Roster &amp; Token Mapping
          </h3>
          <span className="text-xs text-slate-500 font-mono tabular-nums">
            {analyses.length} records loaded
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                <th className="py-2.5 px-4">Token</th>
                <th className="py-2.5 px-4">Employee (Local)</th>
                <th className="py-2.5 px-4">Role &amp; Location</th>
                <th className="py-2.5 px-4">Target Skill</th>
                <th className="py-2.5 px-4 text-right">KPI</th>
                <th className="py-2.5 px-4 text-right">Mgr / Self</th>
                <th className="py-2.5 px-4 text-right">Study Hrs/Wk</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-sm">
              {analyses.map((a, idx) => (
                <tr
                  key={a.raw.employeeId}
                  onClick={() => {
                    setSelectedTokenIndex(idx);
                    setShowPiiPreview(true);
                  }}
                  className={`hover:bg-slate-50 cursor-pointer transition-colors ${
                    idx === safeIndex && showPiiPreview ? 'bg-teal-50/40' : ''
                  }`}
                >
                  <td className="py-2.5 px-4 font-mono text-xs font-semibold text-teal-800 whitespace-nowrap">
                    {a.sanitized.empToken}
                  </td>
                  <td className="py-2.5 px-4 font-medium text-[#0F172A] whitespace-nowrap">
                    {a.raw.fullName}
                    {a.raw.isHiPo && (
                      <span className="ml-1.5 text-xs font-normal text-teal-700"> · HiPo</span>
                    )}
                  </td>
                  <td className="py-2.5 px-4 text-xs text-slate-600">
                    {a.raw.roleTitle} · {a.raw.location} ({a.raw.city})
                  </td>
                  <td className="py-2.5 px-4 text-xs text-slate-800">{a.raw.skillName}</td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums text-xs">
                    {a.raw.objectiveKpiScore.toFixed(1)}
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums text-xs">
                    {a.raw.managerRating.toFixed(1)} / {a.raw.selfRating.toFixed(1)}
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums text-xs">
                    {a.raw.weeklyAvailabilityHours.toFixed(1)}h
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
