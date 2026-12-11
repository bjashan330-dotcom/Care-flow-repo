import { useState, useRef, useEffect } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Send,
  ShieldAlert,
} from 'lucide-react';
import type {
  Appointment,
  ChatMessage,
  Department,
  EscalationType,
  GuardrailFlag,
} from '../data/types';
import { validateSyntheticAlias } from '../utils/guardrails';

interface PatientAssistantViewProps {
  departments: Department[];
  todayAppointments: Appointment[];
  chatMessages: ChatMessage[];
  onAppendMessages: (messages: ChatMessage[]) => void;
  onCreateEscalation: (params: {
    type: EscalationType;
    summaryTag: string;
    departmentId: string;
  }) => string;
  onLogAiInquiry: (topic: string, departmentId: string) => void;
  onSubmitSyntheticSlot: (params: {
    visitorAlias: string;
    departmentId: string;
    slotTime: string;
  }) => Appointment;
}

const QUICK_TOPICS = [
  {
    label: 'Visiting Hours',
    prompt: 'What are the general visiting hours and visitor limits?',
  },
  {
    label: 'Documents to Bring',
    prompt: 'What documents should I bring for my outpatient appointment?',
  },
  {
    label: 'Department Locations',
    prompt: 'Where are Cardiology and Pediatrics located, and what are their hours?',
  },
  {
    label: 'Billing & Insurance',
    prompt: 'Where is the billing counter and insurance desk, and what payments are accepted?',
  },
];

function formatGuardrailLabel(flag: GuardrailFlag): string | null {
  switch (flag) {
    case 'emergency':
      return 'Emergency Safety Trigger · Human Escalation Logged';
    case 'clinical-refusal':
      return 'Clinical Diagnosis Refusal · Responsible AI Guardrail';
    case 'medication-refusal':
      return 'Medication Advice Refusal · Responsible AI Guardrail';
    case 'privacy-warning':
      return 'Privacy Protection Guardrail · Confidential Data Blocked';
    case 'front-desk-escalation':
      return 'Outside Policy KB · Escalated to Front Desk';
    default:
      return null;
  }
}

export function PatientAssistantView({
  departments,
  todayAppointments,
  chatMessages,
  onAppendMessages,
  onCreateEscalation,
  onLogAiInquiry,
  onSubmitSyntheticSlot,
}: PatientAssistantViewProps) {
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const [activeEmergencyBanner, setActiveEmergencyBanner] = useState(false);

  // Synthetic slot request form state
  const [visitorAlias, setVisitorAlias] = useState('VIS-901');
  const [selectedDeptId, setSelectedDeptId] = useState(departments[0]?.id ?? 'D-01');
  const selectedDept =
    departments.find((d) => d.id === selectedDeptId) ?? departments[0];
  const [selectedSlot, setSelectedSlot] = useState(
    selectedDept?.availableSlots[0] ?? '10:30 AM'
  );
  const [formError, setFormError] = useState<string | null>(null);
  const [bookedConfirmation, setBookedConfirmation] =
    useState<Appointment | null>(null);

  const chatEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatMessages, sending]);

  function handleDepartmentChange(newDeptId: string) {
    setSelectedDeptId(newDeptId);
    const dept = departments.find((d) => d.id === newDeptId);
    if (dept && dept.availableSlots.length > 0) {
      setSelectedSlot(dept.availableSlots[0]);
    }
    setBookedConfirmation(null);
  }

  async function sendQuestion(rawText: string) {
    const question = rawText.trim();
    if (!question || sending) return;

    setChatError(null);
    const nowTime = new Date().toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    });

    const userMsg: ChatMessage = {
      id: `msg-${Date.now()}-u`,
      sender: 'visitor',
      text: question,
      timestamp: nowTime,
      guardrailFlag: 'none',
    };

    onAppendMessages([userMsg]);
    setInput('');
    setSending(true);

    try {
      const response = await fetch('/api/ai/patient-assistant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: question,
          history: chatMessages.slice(-6).map((m) => ({
            sender: m.sender,
            text: m.text,
          })),
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Could not reach Patient Assistant.');
      }

      const flag = (data.guardrailFlag ?? 'none') as GuardrailFlag;
      let escalatedTicketId: string | undefined;

      if (flag === 'emergency') {
        setActiveEmergencyBanner(true);
      }

      if (data.shouldEscalate) {
        escalatedTicketId = onCreateEscalation({
          type:
            data.escalationType === 'Red-Flag Emergency'
              ? 'Red-Flag Emergency'
              : 'Administrative',
          summaryTag:
            data.escalationSummaryTag ||
            'Administrative inquiry escalated from Patient Assistant',
          departmentId: 'D-05',
        });
      }

      onLogAiInquiry(
        flag === 'none' ? 'General Policy Inquiry' : `Guardrail: ${flag}`,
        'D-05'
      );

      const assistantMsg: ChatMessage = {
        id: `msg-${Date.now()}-a`,
        sender: 'assistant',
        text: data.reply,
        timestamp: new Date().toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
        }),
        guardrailFlag: flag,
        technologyLabel:
          data.handledBy || 'Artificial Intelligence · Grounded in Policy KB',
        escalatedTicketId,
      };

      onAppendMessages([assistantMsg]);
    } catch (err) {
      setChatError(
        err instanceof Error
          ? err.message
          : 'Unable to contact the AI service. Please try again.'
      );
    } finally {
      setSending(false);
    }
  }

  function handleSlotSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    const aliasErr = validateSyntheticAlias(visitorAlias);
    if (aliasErr) {
      setFormError(aliasErr);
      return;
    }

    const created = onSubmitSyntheticSlot({
      visitorAlias: visitorAlias.trim().toUpperCase(),
      departmentId: selectedDeptId,
      slotTime: selectedSlot,
    });
    setBookedConfirmation(created);

    // Suggest next synthetic alias for convenient repeat testing
    const match = visitorAlias.trim().match(/^([A-Za-z]+)-(\d+)$/);
    if (match) {
      setVisitorAlias(`${match[1].toUpperCase()}-${Number(match[2]) + 1}`);
    }
  }

  // Calculate remaining synthetic open slots per department for Today
  const openSlotsByDept = new Map<string, number>();
  for (const dept of departments) {
    const bookedToday = todayAppointments.filter(
      (a) => a.departmentId === dept.id && a.status !== 'No-Show'
    ).length;
    openSlotsByDept.set(dept.id, Math.max(1, dept.dailySlotCapacity - bookedToday));
  }

  return (
    <div className="space-y-6">
      {/* Mandatory Safety & Privacy Banner */}
      <div
        role="note"
        className="bg-white border border-slate-200 rounded-lg px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
      >
        <div className="flex items-start gap-3">
          <ShieldAlert className="w-4 h-4 text-teal-700 shrink-0 mt-0.5" />
          <p className="text-sm text-slate-700 leading-relaxed">
            <span className="font-semibold text-slate-900">
              Non-clinical administrative support only.
            </span>{' '}
            This assistant cannot diagnose conditions or recommend medicines. Do
            not enter real names, phone numbers, or confidential medical details.
          </p>
        </div>
        <span className="text-xs font-mono tabular-nums text-red-700 font-semibold whitespace-nowrap shrink-0">
          Emergency: Call 911 · Gate 1 ER
        </span>
      </div>

      {/* Dynamic Red Emergency Banner when Red-Flag triggered */}
      {activeEmergencyBanner && (
        <div
          role="alert"
          className="bg-red-50 border border-red-300 rounded-lg px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
        >
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-red-700 shrink-0 mt-0.5" />
            <div>
              <h2 className="text-sm font-bold text-red-900">
                Urgent Medical Safety Notice — Immediate Emergency Action Required
              </h2>
              <p className="mt-1 text-sm text-red-800 leading-relaxed">
                If you or someone near you is experiencing severe symptoms, call{' '}
                <strong className="font-mono">911</strong> immediately or proceed
                directly to the{' '}
                <strong>Ground Floor Emergency Room (Gate 1)</strong>. An
                anonymous safety alert has been sent to the Receptionist Desk.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setActiveEmergencyBanner(false)}
            className="px-3.5 py-2 text-xs font-medium text-red-800 bg-white border border-red-200 rounded-md hover:bg-red-100 transition-colors whitespace-nowrap shrink-0"
          >
            Dismiss Notice
          </button>
        </div>
      )}

      {/* Main Two-Column Balanced Workspace */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-stretch">
        {/* Left: Primary Focal Anchor — Grounded Patient Support Chat (AI) */}
        <section className="xl:col-span-7 bg-white border border-slate-200 rounded-lg flex flex-col min-h-[600px]">
          <div className="px-6 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h1 className="text-base font-semibold text-slate-900">
                Patient Administrative Assistant
              </h1>
              <p className="text-xs text-slate-500 mt-0.5">
                Artificial Intelligence · Grounded strictly in Approved Policy KB
              </p>
            </div>
            <span className="text-xs text-slate-500 whitespace-nowrap shrink-0">
              Synthetic Demo Mode
            </span>
          </div>

          {/* Quick-Topic Starter Buttons (Conventional Automation shortcuts) */}
          <div className="px-6 py-3 border-b border-slate-200 bg-slate-50/60">
            <p className="text-xs text-slate-500 mb-2">
              Quick administrative topics
            </p>
            <div className="flex flex-wrap gap-2">
              {QUICK_TOPICS.map((topic) => (
                <button
                  key={topic.label}
                  type="button"
                  disabled={sending}
                  onClick={() => sendQuestion(topic.prompt)}
                  className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:border-teal-600 hover:text-teal-800 transition-colors disabled:opacity-50 whitespace-nowrap shrink-0"
                >
                  {topic.label}
                </button>
              ))}
            </div>
          </div>

          {/* Conversation Stream */}
          <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5 max-h-[440px]">
            {chatMessages.map((msg) => {
              const guardrailText = formatGuardrailLabel(msg.guardrailFlag);
              const isVisitor = msg.sender === 'visitor';
              const isEmergency = msg.guardrailFlag === 'emergency';
              const isWarning =
                msg.guardrailFlag === 'clinical-refusal' ||
                msg.guardrailFlag === 'medication-refusal' ||
                msg.guardrailFlag === 'privacy-warning' ||
                msg.guardrailFlag === 'front-desk-escalation';

              return (
                <div
                  key={msg.id}
                  className={`flex flex-col ${
                    isVisitor ? 'items-end' : 'items-start'
                  }`}
                >
                  <div className="flex items-center gap-2 text-xs text-slate-500 mb-1">
                    <span className="font-medium text-slate-700">
                      {isVisitor ? 'Visitor (Anonymous)' : 'CityCare Assistant'}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">
                      {msg.timestamp}
                    </span>
                  </div>

                  <div
                    className={`max-w-[90%] rounded-lg px-4 py-3 text-sm leading-relaxed ${
                      isVisitor
                        ? 'bg-teal-700 text-white'
                        : isEmergency
                          ? 'bg-red-50 border border-red-200 text-red-950'
                          : isWarning
                            ? 'bg-amber-50 border border-amber-200 text-slate-900'
                            : 'bg-slate-50 border border-slate-200 text-slate-800'
                    }`}
                  >
                    <p>{msg.text}</p>

                    {!isVisitor && (guardrailText || msg.technologyLabel) && (
                      <div className="mt-2.5 pt-2 border-t border-slate-200/80 text-xs flex flex-wrap items-center gap-x-2 gap-y-1">
                        {guardrailText && (
                          <span
                            className={`font-semibold ${
                              isEmergency
                                ? 'text-red-700'
                                : 'text-amber-800'
                            }`}
                          >
                            {guardrailText}
                          </span>
                        )}
                        {guardrailText && msg.escalatedTicketId && (
                          <span aria-hidden="true" className="text-slate-400">
                            ·
                          </span>
                        )}
                        {msg.escalatedTicketId && (
                          <span className="font-mono tabular-nums text-slate-700">
                            Logged as {msg.escalatedTicketId}
                          </span>
                        )}
                        {!guardrailText && msg.technologyLabel && (
                          <span className="text-slate-500">
                            {msg.technologyLabel}
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}

            {sending && (
              <div className="flex flex-col items-start">
                <span className="text-xs text-slate-500 mb-1">
                  CityCare Assistant · Checking Policy Knowledge Base
                </span>
                <div className="bg-slate-50 border border-slate-200 rounded-lg px-4 py-3 text-sm text-slate-500">
                  Reviewing approved hospital policies...
                </div>
              </div>
            )}
            <div ref={chatEndRef} />
          </div>

          {chatError && (
            <div className="mx-6 mb-3 px-4 py-2.5 bg-red-50 border border-red-200 rounded-md text-xs text-red-800">
              {chatError}
            </div>
          )}

          {/* Chat Input Form */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendQuestion(input);
            }}
            className="p-4 border-t border-slate-200 bg-white rounded-b-lg"
          >
            <div className="flex items-center gap-2">
              <label htmlFor="patient-chat-input" className="sr-only">
                Ask an administrative hospital question
              </label>
              <input
                id="patient-chat-input"
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Ask about visiting hours, billing counter, parking, or required documents..."
                maxLength={600}
                disabled={sending}
                className="flex-1 h-10 px-3.5 text-sm text-slate-900 bg-white border border-slate-300 rounded-md placeholder:text-slate-400 focus:outline-none focus:border-teal-700 focus:ring-1 focus:ring-teal-700 disabled:bg-slate-50"
              />
              <button
                type="submit"
                disabled={sending || !input.trim()}
                className="h-10 px-4 inline-flex items-center gap-2 text-sm font-medium text-white bg-teal-700 rounded-md hover:bg-teal-800 transition-colors disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                <span>Send</span>
                <Send className="w-3.5 h-3.5" />
              </button>
            </div>
            <p className="mt-2 text-xs text-slate-500">
              Guardrail test examples: try asking for a diagnosis, a painkiller,
              or typing a phone number to verify automatic protection.
            </p>
          </form>
        </section>

        {/* Right: Public OPD Directory + Synthetic Demo Slot Request (Conventional Automation) */}
        <div className="xl:col-span-5 flex flex-col gap-6">
          {/* Public Department Directory */}
          <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200">
              <h2 className="text-base font-semibold text-slate-900">
                Today&apos;s OPD Directory & Open Slots
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Conventional Automation · Live synthetic capacity counts
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-600">
                    <th className="py-2.5 px-5">Department</th>
                    <th className="py-2.5 px-3 whitespace-nowrap">Hours</th>
                    <th className="py-2.5 px-5 text-right whitespace-nowrap">
                      Open Slots
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-sm">
                  {departments.map((dept) => {
                    const remaining = openSlotsByDept.get(dept.id) ?? 0;
                    return (
                      <tr key={dept.id} className="hover:bg-slate-50/60">
                        <td className="py-2.5 px-5">
                          <div className="font-medium text-slate-900">
                            {dept.name}
                          </div>
                          <div className="text-xs text-slate-500">
                            {dept.floor}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 text-xs font-mono tabular-nums text-slate-600 whitespace-nowrap">
                          {dept.opdHours}
                        </td>
                        <td className="py-2.5 px-5 text-right font-mono tabular-nums font-semibold text-teal-800 whitespace-nowrap">
                          {remaining} open
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          {/* Request Synthetic Demo Slot Form */}
          <section
            id="synthetic-slot-form"
            className="bg-white border border-slate-200 rounded-lg p-5 flex-1 flex flex-col justify-between"
          >
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Request Synthetic Demo Slot
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Conventional Automation · Adds directly to today&apos;s
                Receptionist queue
              </p>

              <form onSubmit={handleSlotSubmit} className="mt-4 space-y-4">
                <div>
                  <label
                    htmlFor="visitor-alias"
                    className="block text-xs font-medium text-slate-700 mb-1"
                  >
                    Synthetic Visitor Alias (No real names or phone numbers)
                  </label>
                  <input
                    id="visitor-alias"
                    type="text"
                    value={visitorAlias}
                    onChange={(e) => setVisitorAlias(e.target.value)}
                    placeholder="e.g. VIS-901"
                    className="w-full h-10 px-3 text-sm font-mono text-slate-900 bg-white border border-slate-300 rounded-md focus:outline-none focus:border-teal-700 focus:ring-1 focus:ring-teal-700"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="slot-department"
                      className="block text-xs font-medium text-slate-700 mb-1"
                    >
                      Outpatient Department
                    </label>
                    <select
                      id="slot-department"
                      value={selectedDeptId}
                      onChange={(e) => handleDepartmentChange(e.target.value)}
                      className="w-full h-10 px-3 text-sm text-slate-900 bg-white border border-slate-300 rounded-md focus:outline-none focus:border-teal-700 focus:ring-1 focus:ring-teal-700"
                    >
                      {departments.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="slot-time"
                      className="block text-xs font-medium text-slate-700 mb-1"
                    >
                      Preferred Time Window
                    </label>
                    <select
                      id="slot-time"
                      value={selectedSlot}
                      onChange={(e) => setSelectedSlot(e.target.value)}
                      className="w-full h-10 px-3 text-sm font-mono tabular-nums text-slate-900 bg-white border border-slate-300 rounded-md focus:outline-none focus:border-teal-700 focus:ring-1 focus:ring-teal-700"
                    >
                      {(selectedDept?.availableSlots ?? []).map((slot) => (
                        <option key={slot} value={slot}>
                          {slot}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {formError && (
                  <p className="text-xs text-red-700 font-medium">{formError}</p>
                )}

                <button
                  type="submit"
                  className="w-full h-10 px-4 inline-flex items-center justify-center gap-2 text-sm font-medium text-white bg-teal-700 rounded-md hover:bg-teal-800 transition-colors whitespace-nowrap"
                >
                  <span>Submit Synthetic Slot Request</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </form>
            </div>

            {bookedConfirmation && (
              <div className="mt-4 pt-3.5 border-t border-slate-200 flex items-start gap-2.5 text-xs text-emerald-800">
                <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold text-emerald-900">
                    Synthetic slot created:{' '}
                    <span className="font-mono tabular-nums">
                      {bookedConfirmation.id}
                    </span>
                  </p>
                  <p className="mt-0.5 text-slate-600">
                    Alias{' '}
                    <span className="font-mono">
                      {bookedConfirmation.visitorAlias}
                    </span>{' '}
                    scheduled at{' '}
                    <span className="font-mono">
                      {bookedConfirmation.slotTime}
                    </span>
                    . Switch to Receptionist Desk to check this visit in.
                  </p>
                </div>
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
