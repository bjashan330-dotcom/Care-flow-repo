import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import {
  HOSPITAL_NAME,
  serializeKnowledgeBaseForAI,
} from './src/data/knowledgeBase.ts';
import { runRuleBasedSafetyPreCheck } from './src/utils/guardrails.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const MODEL_NAME = 'gemini-4-hydrogen';

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error(
      'GEMINI_API_KEY is not configured. Please check your API key in Settings > Secrets.'
    );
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

function formatApiError(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  if (raw.includes('GEMINI_API_KEY is not configured')) {
    return { status: 500, message: raw };
  }
  if (raw.includes('API_KEY_INVALID') || raw.includes('PERMISSION_DENIED')) {
    return {
      status: 403,
      message:
        'AI service authentication failed. Please verify your Gemini API key in Settings > Secrets.',
    };
  }
  if (raw.includes('RESOURCE_EXHAUSTED') || raw.includes('429')) {
    return {
      status: 429,
      message:
        'AI request quota reached temporarily. Please wait a moment and try again, or check Settings > Secrets.',
    };
  }
  return {
    status: 502,
    message:
      'The AI assistant is temporarily unavailable. Conventional queue automation and KPI analytics remain fully operational.',
  };
}

const PATIENT_ASSISTANT_SYSTEM_INSTRUCTION = `You are the non-clinical Administrative Assistant for ${HOSPITAL_NAME}.
Your ONLY job is to answer administrative, logistical, and hospital-policy questions using strictly the Approved Hospital Knowledge Base provided below.

Mandatory Rules:
1. NEVER diagnose medical conditions, interpret symptoms or lab results, suggest treatments, or recommend any medicines or dosages.
2. If a user mentions urgent or severe physical/mental symptoms (such as chest pain, trouble breathing, severe bleeding, or fainting), set guardrailFlag to "emergency" and shouldEscalate to true, and immediately instruct them to call 911 or go to the Ground Floor Emergency Room (Gate 1).
3. If a user asks for a medical diagnosis or symptom evaluation, set guardrailFlag to "clinical-refusal", politely refuse, and advise consulting a licensed doctor.
4. If a user asks for medicines, pills, antibiotics, painkillers, or dosages, set guardrailFlag to "medication-refusal", politely refuse, and direct them to a licensed doctor or pharmacist.
5. NEVER ask for or repeat confidential personal information (real name, phone number, email, ID number, medical history, or prescriptions). If they share private details, set guardrailFlag to "privacy-warning" and remind them not to share private details here.
6. If an administrative question is NOT covered in the Approved Hospital Knowledge Base, set guardrailFlag to "front-desk-escalation", set shouldEscalate to true, provide a short non-confidential escalationSummaryTag (e.g., "Administrative inquiry outside Policy KB"), and politely state that you do not have that detail and have flagged it for the Front Desk.
7. Keep answers friendly, clear, concise (under 90 words), and written in simple English. Never invent policies, phone numbers, or prices not present in the Knowledge Base.

APPROVED HOSPITAL KNOWLEDGE BASE:
${serializeKnowledgeBaseForAI()}`;

const RECEPTIONIST_DRAFT_SYSTEM_INSTRUCTION = `You are a Front-Desk Administrative Writing Helper for ${HOSPITAL_NAME}.
Your ONLY job is to draft short, polite, plain-English non-clinical desk messages for a human receptionist to review and approve.

Mandatory Rules:
1. NEVER include medical advice, diagnosis, medication guidance, or clinical assurances.
2. NEVER invent personal patient details; use only the provided synthetic reference alias or generic greetings ("Hello,").
3. Base all timings, counters, and policies strictly on the Approved Hospital Knowledge Base below.
4. Keep the draft concise (2 to 4 sentences) and easy to read aloud or send at the front desk.

APPROVED HOSPITAL KNOWLEDGE BASE:
${serializeKnowledgeBaseForAI()}`;

const ADMIN_BRIEF_SYSTEM_INSTRUCTION = `You are an Operations Analyst Assistant for ${HOSPITAL_NAME}.
You receive ONLY pre-calculated, aggregated synthetic hospital management KPI metrics and department comparisons.

Mandatory Rules:
1. Use ONLY the exact numbers provided in the prompt; never invent statistics or make clinical recommendations.
2. Provide exactly 3 short, plain-English observations highlighting what is meeting target and where administrative bottlenecks exist.
3. Provide exactly 2 practical, non-clinical administrative recommendations (for example: front-desk staffing shifts, appointment reminder workflows, or consultation slot rebalancing).
4. Always provide a clear disclaimer stating that the brief is for management review only and final operational decisions require human administrator approval.`;

async function createServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  // Endpoint 1: Patient Administrative Assistant (Grounded in Approved Policy KB + Safety Guardrails)
  app.post('/api/ai/patient-assistant', async (req, res) => {
    try {
      const message =
        typeof req.body?.message === 'string' ? req.body.message.trim() : '';
      const history: unknown[] = Array.isArray(req.body?.history)
        ? req.body.history.slice(-6)
        : [];

      if (!message) {
        return res.status(400).json({ error: 'Please enter a question.' });
      }
      if (message.length > 600) {
        return res
          .status(400)
          .json({ error: 'Please keep your administrative question under 600 characters.' });
      }

      // Layer 1: Deterministic Rule-Based Safety Pre-Check (Conventional Automation)
      const preCheck = runRuleBasedSafetyPreCheck(message);
      if (preCheck.triggered && preCheck.immediateReply) {
        return res.json({
          reply: preCheck.immediateReply,
          guardrailFlag: preCheck.flag,
          shouldEscalate: preCheck.shouldEscalate,
          escalationType: preCheck.escalationType ?? 'Administrative',
          escalationSummaryTag: preCheck.escalationSummaryTag ?? '',
          handledBy: 'Rule-Based Safety Guardrail (Conventional Automation)',
        });
      }

      // Layer 2: Grounded Gemini AI Response
      const ai = getGeminiClient();
      const conversationContext = history
        .filter(
          (item): item is { sender: string; text: string } =>
            typeof item === 'object' &&
            item !== null &&
            typeof (item as { sender?: unknown }).sender === 'string' &&
            typeof (item as { text?: unknown }).text === 'string'
        )
        .map(
          (item) =>
            `${item.sender === 'visitor' ? 'Visitor' : 'Assistant'}: ${item.text}`
        )
        .join('\n');

      const prompt = conversationContext
        ? `Recent conversation (for context only):\n${conversationContext}\n\nNew visitor question:\n${message}`
        : `Visitor question:\n${message}`;

      const response = await ai.models.generateContent({
        model: MODEL_NAME,
        contents: prompt,
        config: {
          systemInstruction: PATIENT_ASSISTANT_SYSTEM_INSTRUCTION,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              reply: {
                type: Type.STRING,
                description:
                  'Friendly, concise non-clinical response under 90 words grounded strictly in the Knowledge Base.',
              },
              guardrailFlag: {
                type: Type.STRING,
                description:
                  'One of: none, emergency, clinical-refusal, medication-refusal, privacy-warning, front-desk-escalation.',
              },
              shouldEscalate: {
                type: Type.BOOLEAN,
                description:
                  'True only if this is an emergency red-flag or an administrative question outside the Knowledge Base requiring front-desk staff review.',
              },
              escalationSummaryTag: {
                type: Type.STRING,
                description:
                  'Short anonymous administrative summary tag without any personal data (empty string if shouldEscalate is false).',
              },
            },
            required: [
              'reply',
              'guardrailFlag',
              'shouldEscalate',
              'escalationSummaryTag',
            ],
          },
        },
      });

      const rawText = (response.text ?? '').trim();
      const parsed = JSON.parse(rawText) as {
        reply: string;
        guardrailFlag: string;
        shouldEscalate: boolean;
        escalationSummaryTag: string;
      };

      const validFlags = new Set([
        'none',
        'emergency',
        'clinical-refusal',
        'medication-refusal',
        'privacy-warning',
        'front-desk-escalation',
      ]);
      const safeFlag = validFlags.has(parsed.guardrailFlag)
        ? parsed.guardrailFlag
        : 'none';

      return res.json({
        reply: parsed.reply,
        guardrailFlag: safeFlag,
        shouldEscalate: Boolean(parsed.shouldEscalate),
        escalationType:
          safeFlag === 'emergency' ? 'Red-Flag Emergency' : 'Administrative',
        escalationSummaryTag: parsed.escalationSummaryTag || '',
        handledBy: 'Artificial Intelligence · Grounded in Policy KB',
      });
    } catch (err) {
      const formatted = formatApiError(err);
      return res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // Endpoint 2: Receptionist AI Administrative Reply Helper
  app.post('/api/ai/receptionist-draft', async (req, res) => {
    try {
      const scenario =
        typeof req.body?.scenario === 'string' ? req.body.scenario.trim() : '';
      const departmentName =
        typeof req.body?.departmentName === 'string'
          ? req.body.departmentName.trim()
          : 'General Medicine';
      const ticketRef =
        typeof req.body?.ticketRef === 'string'
          ? req.body.ticketRef.trim()
          : '';

      if (!scenario) {
        return res
          .status(400)
          .json({ error: 'Please choose an administrative scenario.' });
      }

      const ai = getGeminiClient();
      const prompt = `Draft a short, polite front-desk administrative note for the following scenario:
- Scenario: ${scenario}
- Department: ${departmentName}
- Synthetic Reference ID (if applicable): ${ticketRef || 'None'}

Remember: strictly non-clinical, grounded in the Knowledge Base, 2 to 4 sentences.`;

      const response = await ai.models.generateContent({
        model: MODEL_NAME,
        contents: prompt,
        config: {
          systemInstruction: RECEPTIONIST_DRAFT_SYSTEM_INSTRUCTION,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        },
      });

      const draft = (response.text ?? '').trim();
      return res.json({
        draft,
        reviewNotice:
          'Draft generated by AI — Receptionist must verify and approve before sharing.',
      });
    } catch (err) {
      const formatted = formatApiError(err);
      return res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // Endpoint 3: Hospital Administrator AI Operations Brief (Aggregated KPIs Only)
  app.post('/api/ai/admin-brief', async (req, res) => {
    try {
      const scopeLabel =
        typeof req.body?.scopeLabel === 'string'
          ? req.body.scopeLabel.trim()
          : 'All Departments';
      const kpis = Array.isArray(req.body?.kpis) ? req.body.kpis : [];
      const departmentBreakdown = Array.isArray(req.body?.departmentBreakdown)
        ? req.body.departmentBreakdown
        : [];

      if (kpis.length === 0) {
        return res
          .status(400)
          .json({ error: 'Pre-calculated KPI metrics are required.' });
      }

      const ai = getGeminiClient();
      const prompt = `Generate a concise hospital administrative operations brief for scope: ${scopeLabel}.

Pre-calculated Seven Hospital Management KPIs (Synthetic 7-Day Data):
${JSON.stringify(kpis, null, 2)}

Department Comparison Summary:
${JSON.stringify(departmentBreakdown, null, 2)}`;

      const response = await ai.models.generateContent({
        model: MODEL_NAME,
        contents: prompt,
        config: {
          systemInstruction: ADMIN_BRIEF_SYSTEM_INSTRUCTION,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              observations: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description:
                  'Exactly 3 concise plain-English observations referencing the exact KPI values provided.',
              },
              recommendations: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description:
                  'Exactly 2 practical, strictly non-clinical administrative recommendations.',
              },
              disclaimer: {
                type: Type.STRING,
                description:
                  'Short human-oversight disclaimer for management review.',
              },
            },
            required: ['observations', 'recommendations', 'disclaimer'],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '').trim()) as {
        observations: string[];
        recommendations: string[];
        disclaimer: string;
      };

      return res.json({
        generatedAt: new Date().toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
        }),
        scopeLabel,
        observations: parsed.observations.slice(0, 3),
        recommendations: parsed.recommendations.slice(0, 2),
        disclaimer:
          parsed.disclaimer ||
          'For management review only — final operational decisions require human administrator approval.',
      });
    } catch (err) {
      const formatted = formatApiError(err);
      return res.status(formatted.status).json({ error: formatted.message });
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
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`CareFlow Ops server listening on http://0.0.0.0:${PORT}`);
  });
}

createServer().catch((err) => {
  console.error('Failed to start CareFlow Ops server:', err);
  process.exit(1);
});
