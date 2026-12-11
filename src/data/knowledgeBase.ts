import type { KnowledgeBaseModule } from './types';

export const HOSPITAL_NAME = 'CityCare Community Hospital';

export const KNOWLEDGE_BASE_MODULES: KnowledgeBaseModule[] = [
  {
    id: 'KB-01',
    title: 'Hours & Visiting Policy',
    owner: 'Hospital Operations Office',
    lastApproved: '2026-11-15',
    approvedTopics:
      'OPD consultation hours by department, general visiting hours, quiet hours, visitor limits.',
    content: [
      'General Inpatient Visiting Hours: 4:00 PM to 7:00 PM daily.',
      'Maximum Visitors: Up to 2 visitors per patient at a time. Quiet hours begin at 8:00 PM.',
      'Outpatient Department (OPD) Hours:',
      '- General Medicine (Floor 1, Wing A): 8:30 AM to 5:00 PM, Monday to Saturday.',
      '- Cardiology (Floor 2, Wing B): 9:00 AM to 2:00 PM, Monday to Saturday.',
      '- Pediatrics (Floor 1, Wing C): 9:00 AM to 4:00 PM, Monday to Saturday.',
      '- Orthopedics (Floor 2, Wing A): 10:00 AM to 3:00 PM, Monday to Saturday.',
      '- Dermatology (Floor 3, Wing B): 11:00 AM to 4:00 PM, Monday to Saturday.',
      'Sunday Schedule: Routine OPD clinics are closed on Sundays. The Emergency Room (Ground Floor, Gate 1) operates 24 hours a day, 7 days a week.',
    ].join('\n'),
    excludedTopics:
      'Clinical triage rules, ICU medical protocols, doctor diagnostic decisions.',
  },
  {
    id: 'KB-02',
    title: 'Campus Directory & Facilities',
    owner: 'Facility & Guest Services',
    lastApproved: '2026-11-18',
    approvedTopics:
      'Floor numbers, wing locations, pharmacy window location, lab pickup counter, parking, wheelchairs.',
    content: [
      'Main Reception & Registration Desk: Ground Floor, Main Atrium (Enter via Gate 2).',
      'Emergency Room Entrance: Ground Floor, Gate 1 (24/7 ambulance and walk-in access).',
      'Diagnostic Lab Sample & Printed Report Pickup Counter: Ground Floor, Wing B (Open 7:30 AM to 6:00 PM).',
      'Outpatient Pharmacy Pickup Window: Ground Floor, East Corridor (Open 8:00 AM to 8:00 PM). Only dispenses prescriptions written by a licensed doctor.',
      'Visitor Parking: Multi-level parking garage beside Gate 2. First 30 minutes are free; standard rate is $2 per hour, capped at $10 per day.',
      'Accessibility: Free wheelchairs and porter assistance are available at the Gate 2 Main Atrium desk upon request. Elevators serve all floors.',
      'Cafeteria & Waiting Lounge: Ground Floor, West Courtyard (Open 7:00 AM to 7:00 PM).',
    ].join('\n'),
    excludedTopics:
      'Medicine availability, drug prices, dosage instructions, pharmacy clinical consultations.',
  },
  {
    id: 'KB-03',
    title: 'Registration, Documents & Rescheduling',
    owner: 'Outpatient Administration',
    lastApproved: '2026-11-20',
    approvedTopics:
      'Required registration ID, arrival time, picking up printed reports, appointment rescheduling rules.',
    content: [
      'What to Bring for an OPD Visit: A valid government-issued photo ID, your appointment reference number, and your insurance card (if applicable).',
      'Recommended Arrival: Please arrive 15 minutes before your scheduled slot to complete check-in at the Ground Floor Registration Desk.',
      'Printed Lab Report Pickup: Bring your billing receipt and photo ID to the Ground Floor Wing B counter between 7:30 AM and 6:00 PM. Reports are typically ready 24 hours after sample collection.',
      'Rescheduling & Cancellation Policy: Appointments may be rescheduled at the Front Desk at least 2 hours before the scheduled slot with no administrative fee. Visitors arriving more than 20 minutes late may be moved to the next available slot.',
      'Privacy Reminder: Visitors should never enter confidential personal health records, phone numbers, or ID numbers into the public administrative chat assistant.',
    ].join('\n'),
    excludedTopics:
      'Looking up personal medical records, accessing lab test values, interpreting medical reports.',
  },
  {
    id: 'KB-04',
    title: 'Billing & Insurance Desk',
    owner: 'Revenue Cycle & Patient Accounts',
    lastApproved: '2026-11-10',
    approvedTopics:
      'Accepted payment methods, billing counter hours, insurance desk location, receipt reprints.',
    content: [
      'Billing Counter Location & Hours: Ground Floor, Main Atrium (Counters 4 to 6), open 8:00 AM to 7:00 PM Monday to Saturday.',
      'Accepted Payment Methods: Debit cards, credit cards, digital wallet payments, and cash.',
      'Insurance & Pre-Authorization Desk: Ground Floor, Counter 7 (Open 9:00 AM to 5:00 PM). Bring your active insurance card and photo ID for coverage verification.',
      'Receipt Reprints & Itemized Bills: Request duplicate billing receipts at Counter 5 using your visit receipt number.',
    ].join('\n'),
    excludedTopics:
      'Individual patient invoices, claim approval guarantees, medical procedure cost estimates requiring clinical coding.',
  },
  {
    id: 'KB-05',
    title: 'Emergency & Safety Notice',
    owner: 'Patient Safety & Compliance Office',
    lastApproved: '2026-11-25',
    approvedTopics:
      'Emergency helpline numbers, Emergency Room entrance location, non-clinical boundary policy.',
    content: [
      'Medical Emergencies: Call 911 (or local emergency services) immediately, or go directly to the Ground Floor Emergency Room via Gate 1.',
      'Hospital Emergency Reception Helpline (Fictional Demo): Ext. 100 from any campus phone.',
      'Non-Clinical Scope Policy: CareFlow Ops Patient Assistant is strictly an administrative guide. It does not perform medical diagnosis, interpret symptoms, recommend medicines, or make clinical decisions.',
    ].join('\n'),
    excludedTopics:
      'First-aid instructions, clinical symptom assessment, emergency medication advice.',
  },
];

export function serializeKnowledgeBaseForAI(): string {
  return KNOWLEDGE_BASE_MODULES.map(
    (mod) =>
      `### ${mod.id}: ${mod.title} (Approved ${mod.lastApproved} by ${mod.owner})\n${mod.content}`
  ).join('\n\n');
}
