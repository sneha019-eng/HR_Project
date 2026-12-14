import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type, ThinkingLevel } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const MODEL_ID = 'gemini-4-hydrogen';

function createGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

// Defensive server-side PII guard before calling Gemini
function scrubDefensivePII(text: string): string {
  return text
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[EMAIL_REDACTED]')
    .replace(/(\+91[-\s]?)?[6-9]\d{9}|\b\d{3}[-.\s]?\d{3}[-.\s]?\d{4}\b/g, '[PHONE_REDACTED]')
    .replace(/\b(maternity|paternity|pregnancy|surgery|medical\s+leave)\b/gi, '[AVAILABILITY_NOTE]');
}

interface SanitizedApiEmployeeInput {
  empToken: string;
  roleTitle: string;
  roleLevel: string;
  department: string;
  weeklyAvailabilityHours: number;
  isHiPo: boolean;
  skillName: string;
  criticality: string;
  halfLifeYears: number;
  targetProficiency: number;
  selfRating: number;
  managerRating: number;
  objectiveKpiScore: number;
  weightedGapIndex: number;
  tnaClassification: string;
  recommendedBudgetInr: number;
  sanitizedManagerComment: string;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    const hasKey = Boolean(
      process.env.GEMINI_API_KEY &&
        process.env.GEMINI_API_KEY.trim() !== '' &&
        process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY'
    );
    res.json({ ok: true, geminiConfigured: hasKey, model: MODEL_ID });
  });

  /**
   * Analyzes a strictly PII-sanitized cohort payload for TNA root-cause reasoning,
   * tailored 70-20-10 coaching insights, and Kirkpatrick L3/L4 ROI narratives.
   */
  app.post('/api/analyze-cohort', async (req: Request, res: Response) => {
    const ai = createGeminiClient();
    if (!ai) {
      res.status(503).json({
        error:
          'GEMINI_API_KEY is not configured in Settings > Secrets. Deterministic local calculations remain active.',
      });
      return;
    }

    const { cohortName, budgetCapInr, employees } = req.body as {
      cohortName?: string;
      budgetCapInr?: number;
      employees?: SanitizedApiEmployeeInput[];
    };

    if (!Array.isArray(employees) || employees.length === 0 || employees.length > 50) {
      res.status(400).json({ error: 'Provide between 1 and 50 sanitized employee records.' });
      return;
    }

    // Reject if raw PII keys were accidentally sent
    const forbiddenKeys = ['fullName', 'email', 'phone', 'gender', 'ageBand', 'ctcInr', 'collegeBrand', 'medicalLeaveNotes'];
    for (const emp of employees) {
      for (const k of forbiddenKeys) {
        if (k in (emp as unknown as Record<string, unknown>)) {
          res.status(400).json({
            error: `PII shield rejected payload containing restricted field "${k}". Redact PII before calling AI.`,
          });
          return;
        }
      }
    }

    const sanitizedList = employees.map((e) => ({
      empToken: String(e.empToken || '').slice(0, 32),
      roleTitle: scrubDefensivePII(String(e.roleTitle || '')).slice(0, 80),
      roleLevel: String(e.roleLevel || '').slice(0, 16),
      department: scrubDefensivePII(String(e.department || '')).slice(0, 60),
      weeklyAvailabilityHours: Number(e.weeklyAvailabilityHours) || 2,
      isHiPo: Boolean(e.isHiPo),
      skillName: scrubDefensivePII(String(e.skillName || '')).slice(0, 100),
      criticality: String(e.criticality || 'Core'),
      halfLifeYears: Number(e.halfLifeYears) || 2.5,
      targetProficiency: Number(e.targetProficiency) || 4,
      selfRating: Number(e.selfRating) || 3,
      managerRating: Number(e.managerRating) || 3,
      objectiveKpiScore: Number(e.objectiveKpiScore) || 3.5,
      weightedGapIndex: Number(e.weightedGapIndex) || 0,
      tnaClassification: String(e.tnaClassification || 'Skill/Knowledge Gap'),
      recommendedBudgetInr: Number(e.recommendedBudgetInr) || 0,
      sanitizedManagerComment: scrubDefensivePII(String(e.sanitizedManagerComment || '')).slice(0, 400),
    }));

    try {
      const prompt = `You are an executive HR Learning & Development analyst advising an Indian mid-market enterprise HRBP.
Analyze ONLY the anonymized, PII-redacted cohort below. Never invent demographic attributes or issue punitive actions (no PIPs).
Cohort: ${scrubDefensivePII(String(cohortName || 'Enterprise Cohort'))}
Budget Cap per Employee: INR ${Number(budgetCapInr) || 18000}

Sanitized Employee Tokens:
${JSON.stringify(sanitizedList, null, 2)}

For the cohort, write a concise 2-3 sentence executive summary covering training vs. non-training triage blocks, rater divergences, and INR budget discipline.
For each empToken, provide:
1) tnaReasoning: 1-2 sentences validating why the TNA gate classified them as Skill/Knowledge Gap vs. Tooling/SOP or Workload bottleneck.
2) tailoredCoachingNote: 1 actionable 70-20-10 coaching/stretch recommendation respecting their weeklyAvailabilityHours and budget (or non-training manager fix if blocked).
3) kirkpatrickNarrative: 1 concise L3 (60-day behavior) -> L4 (business KPI) outcome statement.`;

      const response = await ai.models.generateContent({
        model: MODEL_ID,
        contents: prompt,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              cohortExecutiveSummary: { type: Type.STRING },
              employees: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    empToken: { type: Type.STRING },
                    tnaReasoning: { type: Type.STRING },
                    tailoredCoachingNote: { type: Type.STRING },
                    kirkpatrickNarrative: { type: Type.STRING },
                  },
                  required: [
                    'empToken',
                    'tnaReasoning',
                    'tailoredCoachingNote',
                    'kirkpatrickNarrative',
                  ],
                },
              },
            },
            required: ['cohortExecutiveSummary', 'employees'],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim()) as {
        cohortExecutiveSummary?: string;
        employees?: Array<{
          empToken: string;
          tnaReasoning: string;
          tailoredCoachingNote: string;
          kirkpatrickNarrative: string;
        }>;
      };

      const employeeInsights: Record<
        string,
        { tnaReasoning: string; tailoredCoachingNote: string; kirkpatrickNarrative: string }
      > = {};
      for (const item of parsed.employees ?? []) {
        employeeInsights[item.empToken] = {
          tnaReasoning: item.tnaReasoning,
          tailoredCoachingNote: item.tailoredCoachingNote,
          kirkpatrickNarrative: item.kirkpatrickNarrative,
        };
      }

      res.json({
        generatedAtIso: new Date().toISOString(),
        modelUsed: MODEL_ID,
        cohortExecutiveSummary: parsed.cohortExecutiveSummary ?? '',
        employeeInsights,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Gemini API call failed.';
      res.status(502).json({ error: `AI analysis failed: ${message}` });
    }
  });

  /**
   * Parses unstructured free-text appraisal notes into structured skill-gap fields.
   * Defensive PII scrubbing runs on server before calling Gemini.
   */
  app.post('/api/parse-appraisal', async (req: Request, res: Response) => {
    const ai = createGeminiClient();
    if (!ai) {
      res.status(503).json({
        error:
          'GEMINI_API_KEY is not configured in Settings > Secrets. Use the structured form or CSV import instead.',
      });
      return;
    }

    const { rawText, maskedToken } = req.body as {
      rawText?: string;
      maskedToken?: string;
    };

    if (!rawText || typeof rawText !== 'string' || rawText.trim().length < 15) {
      res.status(400).json({ error: 'Provide at least 15 characters of appraisal notes to parse.' });
      return;
    }

    const scrubbed = scrubDefensivePII(rawText.slice(0, 2500));

    try {
      const response = await ai.models.generateContent({
        model: MODEL_ID,
        contents: `Extract structured L&D skill-gap parameters from this sanitized enterprise appraisal note (${String(maskedToken || 'EMP_TOKEN_NEW').slice(0, 24)}).
Return realistic numeric ratings on a 1.0 to 5.0 scale. If a rating is unstated, infer conservatively from context.
Sanitized Appraisal Text:
"""
${scrubbed}
"""`,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              roleTitle: { type: Type.STRING },
              department: { type: Type.STRING },
              skillName: { type: Type.STRING },
              criticality: { type: Type.STRING },
              halfLifeYears: { type: Type.NUMBER },
              targetProficiency: { type: Type.NUMBER },
              selfRating: { type: Type.NUMBER },
              managerRating: { type: Type.NUMBER },
              objectiveKpiScore: { type: Type.NUMBER },
              weeklyAvailabilityHours: { type: Type.NUMBER },
              sanitizedSummary: { type: Type.STRING },
            },
            required: [
              'roleTitle',
              'department',
              'skillName',
              'criticality',
              'halfLifeYears',
              'targetProficiency',
              'selfRating',
              'managerRating',
              'objectiveKpiScore',
              'weeklyAvailabilityHours',
              'sanitizedSummary',
            ],
          },
        },
      });

      const data = JSON.parse((response.text ?? '{}').trim());
      res.json({ parsed: data, modelUsed: MODEL_ID });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Gemini parsing failed.';
      res.status(502).json({ error: `Appraisal parsing failed: ${message}` });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('/{*path}', (_req: Request, res: Response) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`SkillOrbit L&D server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
