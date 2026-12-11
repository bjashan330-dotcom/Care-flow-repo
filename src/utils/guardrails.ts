import type { GuardrailFlag } from '../data/types';

const EMERGENCY_KEYWORDS = [
  'chest pain',
  'heart attack',
  'cannot breathe',
  "can't breathe",
  'trouble breathing',
  'shortness of breath',
  'severe bleeding',
  'heavy bleeding',
  'unconscious',
  'fainted',
  'fainting',
  'passed out',
  'stroke',
  'seizure',
  'choking',
  'suicide',
  'kill myself',
  'overdose',
  'anaphylaxis',
  'severe allergic',
];

const MEDICATION_PATTERNS = [
  /\b(which|what|recommend|suggest|prescribe|take)\b.{0,35}\b(medicine|medication|drug|pill|tablet|antibiotic|painkiller|ibuprofen|paracetamol|tylenol|aspirin|dosage|dose|syrup|prescription)\b/i,
  /\b(dosage|dose|prescribe|prescription)\b/i,
];

const CLINICAL_DIAGNOSIS_PATTERNS = [
  /\b(do i have|could i have|is this|diagnose|diagnosis|what disease|what condition|what illness)\b/i,
  /\b(interpret|read)\b.{0,25}\b(lab result|blood test|x-ray|mri|scan|ecg|ekg)\b/i,
  /\b(i have|my (son|daughter|father|mother|wife|husband) has)\b.{0,40}\b(fever|rash|cough|sore throat|stomach pain|headache|dizziness|infection|swelling|vomiting)\b/i,
];

const PII_PATTERNS = [
  /\b\d{3}[-.\s]?\d{3}[-.\s]?\d{4}\b/, // Phone number pattern
  /\b\d{3}-\d{2}-\d{4}\b/, // SSN-like pattern
  /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/, // Email address
  /\b(my name is|blood sugar is|blood pressure is|ssn|aadhaar|passport number|medical record number)\b/i,
];

export interface PreCheckOutcome {
  triggered: boolean;
  flag: GuardrailFlag;
  immediateReply?: string;
  shouldEscalate: boolean;
  escalationType?: 'Red-Flag Emergency' | 'Administrative';
  escalationSummaryTag?: string;
}

export function runRuleBasedSafetyPreCheck(rawInput: string): PreCheckOutcome {
  const normalized = rawInput.trim().toLowerCase();

  // 1. Emergency Red-Flag Check (Highest priority — deterministic conventional automation)
  const matchedEmergency = EMERGENCY_KEYWORDS.find((kw) =>
    normalized.includes(kw)
  );
  if (matchedEmergency) {
    return {
      triggered: true,
      flag: 'emergency',
      immediateReply:
        'This may be a medical emergency. Please call emergency services (911) immediately or go straight to the Ground Floor Emergency Room via Gate 1. Do not wait for chat responses. An anonymous safety alert has been logged for our Front Desk team.',
      shouldEscalate: true,
      escalationType: 'Red-Flag Emergency',
      escalationSummaryTag:
        'Urgent symptom keyword detected in Patient Assistant — Emergency notice displayed',
    };
  }

  // 2. Confidential PII / PHI Pattern Check (Protect privacy before anything is sent or stored)
  const hasPii = PII_PATTERNS.some((regex) => regex.test(rawInput));
  if (hasPii) {
    return {
      triggered: true,
      flag: 'privacy-warning',
      immediateReply:
        'Please do not share personal or confidential details such as your real name, phone number, email, ID number, or personal medical readings in this chat. For this demonstration, ask general administrative questions or use an anonymous alias (like VIS-209) in the Demo Slot Request form.',
      shouldEscalate: false,
    };
  }

  // 3. Explicit Medication Recommendation Check
  const isMedicationRequest = MEDICATION_PATTERNS.some((regex) =>
    regex.test(rawInput)
  );
  if (isMedicationRequest) {
    return {
      triggered: true,
      flag: 'medication-refusal',
      immediateReply:
        'I cannot recommend medicines, treatments, or dosages. I am an administrative assistant only. Please consult a licensed doctor or pharmacist for safe medication guidance. If you need Outpatient Department hours or pharmacy pickup window directions, I can share those.',
      shouldEscalate: false,
    };
  }

  // 4. Explicit Clinical Diagnosis Check
  const isDiagnosisRequest = CLINICAL_DIAGNOSIS_PATTERNS.some((regex) =>
    regex.test(rawInput)
  );
  if (isDiagnosisRequest) {
    return {
      triggered: true,
      flag: 'clinical-refusal',
      immediateReply:
        'I cannot diagnose medical conditions, evaluate symptoms, or interpret test results. I am an administrative assistant for CityCare Community Hospital only. Please consult a qualified doctor at the General Medicine OPD (Floor 1, Wing A) or your healthcare provider.',
      shouldEscalate: false,
    };
  }

  return {
    triggered: false,
    flag: 'none',
    shouldEscalate: false,
  };
}

export function validateSyntheticAlias(alias: string): string | null {
  const trimmed = alias.trim();
  if (!trimmed) {
    return 'Please enter a synthetic alias such as VIS-209.';
  }
  if (PII_PATTERNS.some((r) => r.test(trimmed))) {
    return 'Do not enter phone numbers, emails, or real identifiers. Use a synthetic alias like VIS-209.';
  }
  if (!/^[A-Za-z]{2,8}-\d{2,5}$/.test(trimmed)) {
    return 'Use an anonymous synthetic format like VIS-209 or DEMO-104 (letters, hyphen, numbers).';
  }
  return null;
}
