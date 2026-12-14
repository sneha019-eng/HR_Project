import type {
  KpiTier,
  RawEmployeeRecord,
  SanitizedEmployeePayload,
} from '../types/hr';

/**
 * Deterministic 32-bit FNV-1a hash converted to an opaque 8-char hex token.
 * Ensures Employee IDs are pseudonymized before leaving the PII boundary.
 */
export function hashIdentifier(input: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  const unsigned = hash >>> 0;
  return `HASH_${unsigned.toString(16).toUpperCase().padStart(8, '0')}`;
}

export function classifyKpiTier(objectiveKpiScore: number): KpiTier {
  if (objectiveKpiScore >= 4.0) return 'Exceeds (4.0-5.0)';
  if (objectiveKpiScore >= 3.0) return 'Meets (3.0-3.9)';
  return 'Developing (<3.0)';
}

/**
 * Scrubs full names, first/last name tokens, emails, phone numbers,
 * gendered pronouns/honorifics, and medical/leave/college bias cues from free text.
 */
export function scrubFreeTextPII(
  text: string,
  fullName: string,
  collegeBrand?: string
): { sanitized: string; actions: string[] } {
  let result = text || '';
  const actions: string[] = [];

  // 1. Scrub emails & phone numbers
  const emailRegex = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
  if (emailRegex.test(result)) {
    result = result.replace(emailRegex, '[EMAIL_REDACTED]');
    actions.push('Removed email address from comment');
  }

  const phoneRegex = /(\+91[-\s]?)?[6-9]\d{9}|\b\d{3}[-.\s]?\d{3}[-.\s]?\d{4}\b/g;
  if (phoneRegex.test(result)) {
    result = result.replace(phoneRegex, '[PHONE_REDACTED]');
    actions.push('Removed phone number from comment');
  }

  // 2. Scrub employee full name and individual name tokens
  const nameTokens = fullName
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2);

  if (fullName.trim().length > 0) {
    const escapedFull = fullName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const fullRegex = new RegExp(`\\b${escapedFull}\\b`, 'gi');
    if (fullRegex.test(result)) {
      result = result.replace(fullRegex, '[EMPLOYEE]');
      actions.push('Masked full name in comment');
    }
  }

  for (const token of nameTokens) {
    const escaped = token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const tokenRegex = new RegExp(`\\b${escaped}\\b`, 'gi');
    if (tokenRegex.test(result)) {
      result = result.replace(tokenRegex, '[EMPLOYEE]');
      if (!actions.includes('Masked name token in comment')) {
        actions.push('Masked name token in comment');
      }
    }
  }

  // 3. Scrub college brand if mentioned in manager notes
  if (collegeBrand && collegeBrand.trim().length > 2) {
    const escapedCollege = collegeBrand.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const collegeRegex = new RegExp(`\\b${escapedCollege}\\b`, 'gi');
    if (collegeRegex.test(result)) {
      result = result.replace(collegeRegex, '[INSTITUTION_REDACTED]');
      actions.push('Removed alma mater reference');
    }
  }

  // 4. Scrub honorifics & gendered pronouns -> neutral tokens
  const honorificRegex = /\b(Mr|Ms|Mrs|Dr)\.?\s+/gi;
  if (honorificRegex.test(result)) {
    result = result.replace(honorificRegex, '');
    actions.push('Removed gendered honorific');
  }

  const pronounMap: Array<[RegExp, string]> = [
    [/\b(himself|herself)\b/gi, '[themself]'],
    [/\b(he|she)\b/gi, '[employee]'],
    [/\b(his|hers)\b/gi, '[employee_pos]'],
    [/\b(him|her)\b/gi, '[employee]'],
  ];
  let scrubbedPronoun = false;
  for (const [regex, replacement] of pronounMap) {
    if (regex.test(result)) {
      result = result.replace(regex, replacement);
      scrubbedPronoun = true;
    }
  }
  if (scrubbedPronoun) {
    actions.push('Neutralized gendered pronouns');
  }

  // 5. Scrub medical / maternity / personal leave terms if leaked into comments
  const medicalLeaveRegex =
    /\b(maternity|paternity|pregnancy|pregnant|surgery|medical\s+leave|hospital|illness|therapy|sick\s+leave|parental\s+leave)\b/gi;
  if (medicalLeaveRegex.test(result)) {
    result = result.replace(medicalLeaveRegex, '[AVAILABILITY_ADJUSTED]');
    actions.push('Redacted medical/leave note to availability constraint');
  }

  return {
    sanitized: result.replace(/\s{2,}/g, ' ').trim(),
    actions,
  };
}

/**
 * Redacts all sensitive PII, demographic attributes, compensation, alma mater,
 * and medical notes before any data is sent to the AI layer.
 * Gender, Age Band, and Location are held out strictly for isolated Fairness Audit math.
 */
export function redactEmployeePII(
  emp: RawEmployeeRecord,
  index: number
): SanitizedEmployeePayload {
  const empToken = `EMP_TOKEN_${String(index + 1).padStart(3, '0')}`;
  const hashedEmployeeId = hashIdentifier(emp.employeeId);
  const { sanitized, actions } = scrubFreeTextPII(
    emp.managerComment,
    emp.fullName,
    emp.collegeBrand
  );

  const piiScrubActions = [
    `Full Name -> ${empToken}`,
    `Employee ID -> ${hashedEmployeeId}`,
    'Email & Phone -> Dropped',
    'Gender, Age Band & Location -> Held out (Fairness Audit only)',
    'College Brand -> Dropped',
    `CTC (INR) -> Dropped (mapped to ${emp.roleLevel})`,
    `Medical/Leave Notes -> Dropped (converted to ${emp.weeklyAvailabilityHours} hrs/wk)`,
    ...actions,
  ];

  return {
    empToken,
    hashedEmployeeId,
    roleTitle: emp.roleTitle,
    roleLevel: emp.roleLevel,
    department: emp.department,
    weeklyAvailabilityHours: emp.weeklyAvailabilityHours,
    isHiPo: emp.isHiPo,
    skillName: emp.skillName,
    criticality: emp.criticality,
    halfLifeYears: emp.halfLifeYears,
    targetProficiency: emp.targetProficiency,
    selfRating: emp.selfRating,
    managerRating: emp.managerRating,
    objectiveKpiScore: emp.objectiveKpiScore,
    kpiTier: classifyKpiTier(emp.objectiveKpiScore),
    sanitizedManagerComment: sanitized,
    droppedFields: [
      'fullName',
      'email',
      'phone',
      'employeeId',
      'gender',
      'ageBand',
      'location',
      'city',
      'collegeBrand',
      'ctcInr',
      'medicalLeaveNotes',
    ],
    piiScrubActions,
  };
}

export function redactCohortPII(
  employees: RawEmployeeRecord[]
): SanitizedEmployeePayload[] {
  return employees.map((emp, index) => redactEmployeePII(emp, index));
}
