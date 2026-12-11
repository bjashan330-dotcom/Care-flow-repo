import { useState, useEffect, useMemo } from 'react';
import { Menu } from 'lucide-react';
import { Sidebar } from './components/Sidebar';
import { PatientAssistantView } from './components/PatientAssistantView';
import { ReceptionistDashboardView } from './components/ReceptionistDashboardView';
import { AdminDashboardView } from './components/AdminDashboardView';
import { KnowledgeBaseView } from './components/KnowledgeBaseView';
import { createInitialSyntheticDataset } from './data/syntheticDataset';
import { HOSPITAL_NAME } from './data/knowledgeBase';
import type {
  Appointment,
  AppointmentStatus,
  ChatMessage,
  EscalationType,
  HospitalDataset,
  RoleView,
} from './data/types';

const STORAGE_KEY = 'careflow_ops_synthetic_dataset_v1';

const INITIAL_CHAT_MESSAGES: ChatMessage[] = [
  {
    id: 'msg-welcome',
    sender: 'assistant',
    text: `Welcome to ${HOSPITAL_NAME}. I can help with visiting hours, OPD locations, required documents, parking, and billing desk hours. Please note that I provide administrative guidance only and cannot give medical advice.`,
    timestamp: '09:00 AM',
    guardrailFlag: 'none',
    technologyLabel: 'Artificial Intelligence · Grounded in Policy KB',
  },
];

function loadSavedDataset(): HospitalDataset {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as HospitalDataset;
      if (
        Array.isArray(parsed.departments) &&
        Array.isArray(parsed.appointments) &&
        Array.isArray(parsed.escalations)
      ) {
        return parsed;
      }
    }
  } catch {
    // Ignore storage read issues and fall back to fresh synthetic dataset
  }
  return createInitialSyntheticDataset();
}

const BREADCRUMB_MAP: Record<RoleView, string> = {
  patient: 'Patient Assistant',
  receptionist: 'Receptionist Desk',
  admin: 'Hospital Administrator Dashboard',
  knowledge: 'Policy Knowledge Base & Governance',
};

export default function App() {
  const [activeRole, setActiveRole] = useState<RoleView>('patient');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [dataset, setDataset] = useState<HospitalDataset>(() =>
    loadSavedDataset()
  );
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>(
    INITIAL_CHAT_MESSAGES
  );

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(dataset));
    } catch {
      // Ignore storage quota errors in demo mode
    }
  }, [dataset]);

  const todayAppointments = useMemo(
    () => dataset.appointments.filter((a) => a.dayNumber === 7),
    [dataset.appointments]
  );

  const openEscalationCount = useMemo(
    () => dataset.escalations.filter((e) => !e.reviewedByStaff).length,
    [dataset.escalations]
  );

  const waitingQueueCount = useMemo(
    () => todayAppointments.filter((a) => a.status === 'Waiting').length,
    [todayAppointments]
  );

  function handleAppendMessages(newMessages: ChatMessage[]) {
    setChatMessages((prev) => [...prev, ...newMessages]);
  }

  function handleCreateEscalation(params: {
    type: EscalationType;
    summaryTag: string;
    departmentId: string;
  }): string {
    const nextNum = 101 + dataset.escalations.length;
    const newId = `ESC-${nextNum}`;
    setDataset((prev) => ({
      ...prev,
      escalations: [
        {
          id: newId,
          type: params.type,
          summaryTag: params.summaryTag,
          departmentId: params.departmentId,
          createdMinutesAgo: 1,
          responseMinutes: null,
          reviewedByStaff: false,
          dayNumber: 7,
        },
        ...prev.escalations,
      ],
    }));
    return newId;
  }

  function handleLogAiInquiry(topic: string, departmentId: string) {
    setDataset((prev) => ({
      ...prev,
      inquiries: [
        ...prev.inquiries,
        {
          id: `INQ-${201 + prev.inquiries.length}`,
          departmentId,
          channel: 'AI Assistant',
          topic,
          resolutionMinutes: 1.2,
          resolved: true,
          dayNumber: 7,
        },
      ],
    }));
  }

  function handleSubmitSyntheticSlot(params: {
    visitorAlias: string;
    departmentId: string;
    slotTime: string;
  }): Appointment {
    const newAppointment: Appointment = {
      id: `APT-${1001 + dataset.appointments.length}`,
      visitorAlias: params.visitorAlias,
      departmentId: params.departmentId,
      dayNumber: 7,
      dayLabel: 'Day 7 (Today)',
      slotTime: params.slotTime,
      waitMinutes: 0,
      status: 'Scheduled',
    };
    setDataset((prev) => ({
      ...prev,
      appointments: [...prev.appointments, newAppointment],
    }));
    return newAppointment;
  }

  function handleUpdateAppointmentStatus(
    appointmentId: string,
    nextStatus: AppointmentStatus
  ) {
    setDataset((prev) => ({
      ...prev,
      appointments: prev.appointments.map((apt) => {
        if (apt.id !== appointmentId) return apt;
        let nextWait = apt.waitMinutes;
        if (nextStatus === 'Waiting' && apt.waitMinutes === 0) {
          nextWait = 8;
        } else if (nextStatus === 'No-Show') {
          nextWait = 0;
        }
        return {
          ...apt,
          status: nextStatus,
          waitMinutes: nextWait,
        };
      }),
    }));
  }

  function handleResolveEscalation(escalationId: string, note: string) {
    setDataset((prev) => ({
      ...prev,
      escalations: prev.escalations.map((esc) => {
        if (esc.id !== escalationId) return esc;
        return {
          ...esc,
          reviewedByStaff: true,
          responseMinutes: Math.max(1.5, Math.min(8, esc.createdMinutesAgo)),
          resolutionNote: note,
        };
      }),
    }));
  }

  function handleResetDemoData() {
    const fresh = createInitialSyntheticDataset();
    setDataset(fresh);
    setChatMessages(INITIAL_CHAT_MESSAGES);
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(fresh));
    } catch {
      // Ignore
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex">
      <Sidebar
        activeRole={activeRole}
        onSelectRole={setActiveRole}
        openEscalationCount={openEscalationCount}
        waitingQueueCount={waitingQueueCount}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="flex-1 min-w-0 flex flex-col">
        {/* Clean Workspace Top Header (SaaS Breadcrumb + Single Primary Contextual Action) */}
        <header className="sticky top-0 z-30 h-16 bg-white/95 backdrop-blur-xs border-b border-slate-200 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-6">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 -ml-2 text-slate-600 hover:text-slate-900 rounded-md focus-visible:outline-2 focus-visible:outline-teal-700"
            >
              <Menu className="w-5 h-5" />
            </button>
            <nav
              aria-label="Breadcrumb"
              className="flex items-center gap-2 text-sm min-w-0 truncate"
            >
              <span className="text-slate-500 hidden sm:inline whitespace-nowrap">
                {HOSPITAL_NAME}
              </span>
              <span
                aria-hidden="true"
                className="text-slate-300 hidden sm:inline"
              >
                /
              </span>
              <span className="font-semibold text-slate-900 truncate">
                {BREADCRUMB_MAP[activeRole]}
              </span>
            </nav>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {activeRole === 'patient' && (
              <button
                type="button"
                onClick={() => setActiveRole('receptionist')}
                className="px-3.5 py-2 text-xs font-medium text-white bg-teal-700 rounded-md hover:bg-teal-800 transition-colors whitespace-nowrap shrink-0"
              >
                Open Receptionist Desk
              </button>
            )}
            {activeRole === 'receptionist' && (
              <button
                type="button"
                onClick={() => setActiveRole('admin')}
                className="px-3.5 py-2 text-xs font-medium text-white bg-teal-700 rounded-md hover:bg-teal-800 transition-colors whitespace-nowrap shrink-0"
              >
                View 7 KPIs Dashboard
              </button>
            )}
            {activeRole === 'admin' && (
              <button
                type="button"
                onClick={() => setActiveRole('knowledge')}
                className="px-3.5 py-2 text-xs font-medium text-white bg-teal-700 rounded-md hover:bg-teal-800 transition-colors whitespace-nowrap shrink-0"
              >
                Review Policy KB
              </button>
            )}
            {activeRole === 'knowledge' && (
              <button
                type="button"
                onClick={() => setActiveRole('patient')}
                className="px-3.5 py-2 text-xs font-medium text-white bg-teal-700 rounded-md hover:bg-teal-800 transition-colors whitespace-nowrap shrink-0"
              >
                Test Patient Assistant
              </button>
            )}
          </div>
        </header>

        {/* Main Viewport Content */}
        <main className="flex-1 w-full max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 py-6">
          {activeRole === 'patient' && (
            <PatientAssistantView
              departments={dataset.departments}
              todayAppointments={todayAppointments}
              chatMessages={chatMessages}
              onAppendMessages={handleAppendMessages}
              onCreateEscalation={handleCreateEscalation}
              onLogAiInquiry={handleLogAiInquiry}
              onSubmitSyntheticSlot={handleSubmitSyntheticSlot}
            />
          )}

          {activeRole === 'receptionist' && (
            <ReceptionistDashboardView
              departments={dataset.departments}
              todayAppointments={todayAppointments}
              escalations={dataset.escalations}
              onUpdateAppointmentStatus={handleUpdateAppointmentStatus}
              onResolveEscalation={handleResolveEscalation}
            />
          )}

          {activeRole === 'admin' && (
            <AdminDashboardView
              dataset={dataset}
              onResetDemoData={handleResetDemoData}
            />
          )}

          {activeRole === 'knowledge' && <KnowledgeBaseView />}
        </main>
      </div>
    </div>
  );
}
