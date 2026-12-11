export type RoleView = 'patient' | 'receptionist' | 'admin' | 'knowledge';

export type AppointmentStatus =
  | 'Scheduled'
  | 'Waiting'
  | 'In Consultation'
  | 'Completed'
  | 'No-Show';

export interface Department {
  id: string;
  name: string;
  floor: string;
  opdHours: string;
  dailySlotCapacity: number;
  availableSlots: string[];
}

export interface Appointment {
  id: string;
  visitorAlias: string;
  departmentId: string;
  dayNumber: number; // 1 through 7, where 7 is Today
  dayLabel: string;
  slotTime: string;
  waitMinutes: number;
  status: AppointmentStatus;
}

export interface Inquiry {
  id: string;
  departmentId: string;
  channel: 'AI Assistant' | 'Front Desk';
  topic: string;
  resolutionMinutes: number;
  resolved: boolean;
  dayNumber: number;
}

export type EscalationType = 'Red-Flag Emergency' | 'Administrative';

export interface Escalation {
  id: string;
  type: EscalationType;
  summaryTag: string;
  departmentId: string;
  createdMinutesAgo: number;
  responseMinutes: number | null;
  reviewedByStaff: boolean;
  resolutionNote?: string;
  dayNumber: number;
}

export interface FeedbackEntry {
  id: string;
  departmentId: string;
  csatScore: number; // 1 to 5
  adminCommentTag: string;
  dayNumber: number;
}

export interface HospitalDataset {
  departments: Department[];
  appointments: Appointment[];
  inquiries: Inquiry[];
  escalations: Escalation[];
  feedback: FeedbackEntry[];
}

export interface KnowledgeBaseModule {
  id: string;
  title: string;
  owner: string;
  lastApproved: string;
  approvedTopics: string;
  content: string;
  excludedTopics: string;
}

export type KpiStatus = 'on-target' | 'watch' | 'above-target';

export interface KpiCardMetric {
  id: string;
  number: number;
  label: string;
  valueDisplay: string;
  rawValue: number;
  unit: string;
  targetDisplay: string;
  formula: string;
  status: KpiStatus;
  statusText: string;
  businessAction: string;
}

export interface DepartmentPerformance {
  departmentId: string;
  departmentName: string;
  avgWaitMinutes: number;
  noShowRate: number;
  slotUtilizationRate: number;
  avgCsat: number;
  completedVisits: number;
  scheduledTotal: number;
}

export interface DailyTrendPoint {
  dayNumber: number;
  dayLabel: string;
  completedVisits: number;
  avgWaitMinutes: number;
  noShowRate: number;
}

export type GuardrailFlag =
  | 'none'
  | 'emergency'
  | 'clinical-refusal'
  | 'medication-refusal'
  | 'privacy-warning'
  | 'front-desk-escalation';

export interface ChatMessage {
  id: string;
  sender: 'visitor' | 'assistant';
  text: string;
  timestamp: string;
  guardrailFlag: GuardrailFlag;
  technologyLabel?: string;
  escalatedTicketId?: string;
}

export interface OperationsBrief {
  generatedAt: string;
  scopeLabel: string;
  observations: string[];
  recommendations: string[];
  disclaimer: string;
}
