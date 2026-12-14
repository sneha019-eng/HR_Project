import test from 'node:test';
import assert from 'node:assert/strict';
import { SAMPLE_COHORTS } from '../data/sampleCohorts';
import { redactEmployeePII, scrubFreeTextPII } from './piiShield';
import {
  computeCohortAnalyses,
  computeCohortFairnessAudit,
  parseCsvToCohort,
  generateCsvTemplate,
} from './analyticsEngine';

test('PII Shield masks names, drops demographic/medical/CTC fields, and scrubs pronouns', () => {
  const sneha = SAMPLE_COHORTS[0].employees[0];
  assert.equal(sneha.fullName, 'Sneha Lad');

  const sanitized = redactEmployeePII(sneha, 0);
  assert.equal(sanitized.empToken, 'EMP_TOKEN_001');
  assert.match(sanitized.hashedEmployeeId, /^HASH_[0-9A-F]{8}$/);
  assert.equal('fullName' in sanitized, false);
  assert.equal('email' in sanitized, false);
  assert.equal('phone' in sanitized, false);
  assert.equal('gender' in sanitized, false);
  assert.equal('ageBand' in sanitized, false);
  assert.equal('collegeBrand' in sanitized, false);
  assert.equal('ctcInr' in sanitized, false);
  assert.equal('medicalLeaveNotes' in sanitized, false);
  assert.equal(sanitized.weeklyAvailabilityHours, sneha.weeklyAvailabilityHours);
  assert.equal(sanitized.sanitizedManagerComment.includes('Sneha'), false);
  assert.equal(sanitized.sanitizedManagerComment.includes('maternity'), false);
});

test('scrubFreeTextPII removes emails, phones, names, and gendered pronouns', () => {
  const { sanitized } = scrubFreeTextPII(
    'Harsh Rajput can be reached at harsh@corp.in or 9829034512. He exceeded quota.',
    'Harsh Rajput',
    'RTU Kota'
  );
  assert.equal(sanitized.includes('Harsh'), false);
  assert.equal(sanitized.includes('harsh@corp.in'), false);
  assert.equal(sanitized.includes('9829034512'), false);
  assert.equal(/\bHe\b/i.test(sanitized), false);
});

test('Sample A detects Harsh Rajput rater divergence, blocks non-training cases, and triggers HQ vs Regional Equity Parity Alert', () => {
  const sampleA = SAMPLE_COHORTS[0];
  assert.equal(sampleA.employees.length, 12);

  const analyses = computeCohortAnalyses(sampleA.employees, sampleA.budgetCapInr);

  // Check Sneha Lad & Harsh Rajput exist
  const sneha = analyses.find((a) => a.raw.fullName === 'Sneha Lad');
  const harsh = analyses.find((a) => a.raw.fullName === 'Harsh Rajput');
  assert.ok(sneha, 'Sneha Lad should be present in Sample A');
  assert.ok(harsh, 'Harsh Rajput should be present in Sample A');

  // Harsh has Self 4.5 vs Manager 2.5 -> divergence 2.0 >= 1.5
  assert.equal(harsh.raterDivergence, 2.0);
  assert.equal(harsh.hasRaterDivergence, true);

  // Workload & Tooling cases must be blocked from course spend
  const blockedCases = analyses.filter((a) => a.isTrainingBlocked);
  assert.equal(blockedCases.length, 2);
  for (const b of blockedCases) {
    assert.equal(b.recommendedBudgetInr, 0);
    assert.equal(b.plan702010, null);
  }

  // Non-blocked cases stay strictly within budget cap and weekly hours
  for (const a of analyses) {
    assert.ok(a.recommendedBudgetInr <= sampleA.budgetCapInr);
    assert.ok(a.recommendedWeeklyHours <= a.raw.weeklyAvailabilityHours);
  }

  // Fairness audit detects HQ vs Regional disparity in Sample A and passes Counterfactual Invariance
  const fairness = computeCohortFairnessAudit(analyses, sampleA.budgetCapInr);
  const locationDim = fairness.dimensions.find((d) => d.dimension === 'Location (HQ vs. Regional)');
  assert.ok(locationDim);
  assert.equal(locationDim.hasEquityParityAlert, true);
  assert.equal(fairness.overallStatus, 'Equity Parity Alert');
  assert.ok(fairness.counterfactualChecks.every((c) => c.passed));
});

test('CSV template round-trip parses cleanly into RawEmployeeRecord array', () => {
  const csv = generateCsvTemplate();
  const { records, errors } = parseCsvToCohort(csv);
  assert.equal(errors.length, 0);
  assert.equal(records.length, 2);
  assert.equal(records[0].fullName, 'Sneha Lad');
  assert.equal(records[1].fullName, 'Harsh Rajput');
});
