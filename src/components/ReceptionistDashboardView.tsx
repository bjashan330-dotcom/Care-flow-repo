import { useState, useMemo } from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  Search,
  Sparkles,
} from 'lucide-react';
import type {
  Appointment,
  AppointmentStatus,
  Department,
  Escalation,
} from '../data/types';

interface ReceptionistDashboardViewProps {
  departments: Department[];
  todayAppointments: Appointment[];
  escalations: Escalation[];
  onUpdateAppointmentStatus: (
    appointmentId: string,
    nextStatus: AppointmentStatus
  ) => void;
  onResolveEscalation: (escalationId: string, note: string) => void;
}

const DESK_SCENARIOS = [
  'Appointment Rescheduling Confirmation',
  'Billing Counter & Duplicate Receipt Directions',
  'Printed Lab Report Pickup Instructions',
  'Polite Waiting Room Delay Update',
  'Insurance Pre-Authorization Desk Referral',
];

function getStatusTextClass(status: AppointmentStatus): string {
  switch (status) {
    case 'Completed':
      return 'text-emerald-700 font-semibold';
    case 'In Consultation':
      return 'text-teal-700 font-semibold';
    case 'Waiting':
      return 'text-amber-700 font-semibold';
    case 'No-Show':
      return 'text-red-700 font-semibold';
    default:
      return 'text-slate-600 font-medium';
  }
}

export function ReceptionistDashboardView({
  departments,
  todayAppointments,
  escalations,
  onUpdateAppointmentStatus,
  onResolveEscalation,
}: ReceptionistDashboardViewProps) {
  const [deptFilter, setDeptFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | AppointmentStatus>(
    'ALL'
  );
  const [searchQuery, setSearchQuery] = useState('');

  // Escalation notes per escalation ID
  const [resolutionNotes, setResolutionNotes] = useState<
    Record<string, string>
  >({});

  // AI Administrative Reply Helper state
  const [draftScenario, setDraftScenario] = useState(DESK_SCENARIOS[0]);
  const [draftDeptName, setDraftDeptName] = useState(
    departments[0]?.name ?? 'Cardiology'
  );
  const [draftTicketRef, setDraftTicketRef] = useState('');
  const [draftResult, setDraftResult] = useState<{
    draft: string;
    reviewNotice: string;
  } | null>(null);
  const [draftLoading, setDraftLoading] = useState(false);
  const [draftError, setDraftError] = useState<string | null>(null);
  const [copiedDraft, setCopiedDraft] = useState(false);

  const deptMap = useMemo(
    () => new Map(departments.map((d) => [d.id, d.name])),
    [departments]
  );

  // Live Front-Desk Snapshot Metrics (Data Analytics)
  const waitingNow = todayAppointments.filter(
    (a) => a.status === 'Waiting'
  ).length;
  const openEscalations = escalations.filter((e) => !e.reviewedByStaff);
  const reviewedEscalations = escalations
    .filter((e) => e.reviewedByStaff)
    .slice(0, 4);

  const seenToday = todayAppointments.filter(
    (a) =>
      a.status === 'Waiting' ||
      a.status === 'In Consultation' ||
      a.status === 'Completed'
  );
  const todayAvgWait =
    seenToday.length > 0
      ? (
          seenToday.reduce((sum, a) => sum + a.waitMinutes, 0) /
          seenToday.length
        ).toFixed(1)
      : '0.0';

  // Filtered and priority-ordered Today Queue (Waiting -> Scheduled -> In Consultation -> No-Show -> Completed)
  const statusOrder: Record<AppointmentStatus, number> = {
    Waiting: 0,
    Scheduled: 1,
    'In Consultation': 2,
    'No-Show': 3,
    Completed: 4,
  };

  const filteredQueue = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return todayAppointments
      .filter((apt) => {
        if (deptFilter !== 'ALL' && apt.departmentId !== deptFilter) {
          return false;
        }
        if (statusFilter !== 'ALL' && apt.status !== statusFilter) {
          return false;
        }
        if (
          q &&
          !apt.id.toLowerCase().includes(q) &&
          !apt.visitorAlias.toLowerCase().includes(q)
        ) {
          return false;
        }
        return true;
      })
      .sort((a, b) => {
        const orderDiff = statusOrder[a.status] - statusOrder[b.status];
        if (orderDiff !== 0) return orderDiff;
        return b.waitMinutes - a.waitMinutes;
      });
  }, [todayAppointments, deptFilter, statusFilter, searchQuery]);

  async function handleGenerateDraft() {
    setDraftLoading(true);
    setDraftError(null);
    setCopiedDraft(false);

    try {
      const response = await fetch('/api/ai/receptionist-draft', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          scenario: draftScenario,
          departmentName: draftDeptName,
          ticketRef: draftTicketRef.trim(),
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Could not generate administrative draft.');
      }
      setDraftResult({
        draft: data.draft,
        reviewNotice: data.reviewNotice,
      });
    } catch (err) {
      setDraftError(
        err instanceof Error
          ? err.message
          : 'Unable to draft response right now.'
      );
    } finally {
      setDraftLoading(false);
    }
  }

  async function handleCopyDraft() {
    if (!draftResult) return;
    try {
      await navigator.clipboard.writeText(draftResult.draft);
      setCopiedDraft(true);
      setTimeout(() => setCopiedDraft(false), 2000);
    } catch {
      setCopiedDraft(true);
    }
  }

  return (
    <div className="space-y-6">
      {/* Live Front-Desk Snapshot Strip (Data Analytics) */}
      <section
        aria-label="Live front-desk summary"
        className="grid grid-cols-1 md:grid-cols-3 gap-4"
      >
        <div className="bg-white border border-slate-200 rounded-lg px-5 py-4">
          <p className="text-xs text-slate-500">
            Patients Waiting Now · Data Analytics
          </p>
          <p className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-slate-900">
            {waitingNow}
          </p>
          <p className="mt-1 text-xs text-slate-600">
            Active check-ins awaiting consultation
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg px-5 py-4">
          <p className="text-xs text-slate-500">
            Open Escalations · Human Oversight
          </p>
          <p
            className={`mt-1.5 text-2xl font-bold font-mono tabular-nums ${
              openEscalations.length > 0 ? 'text-red-700' : 'text-emerald-700'
            }`}
          >
            {openEscalations.length}
          </p>
          <p className="mt-1 text-xs text-slate-600">
            {openEscalations.length > 0
              ? 'Requires front-desk staff review'
              : 'All flagged items reviewed'}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg px-5 py-4">
          <p className="text-xs text-slate-500">
            Today&apos;s Average Wait · Data Analytics
          </p>
          <p
            className={`mt-1.5 text-2xl font-bold font-mono tabular-nums ${
              Number(todayAvgWait) > 20 ? 'text-amber-700' : 'text-emerald-700'
            }`}
          >
            {todayAvgWait} min
          </p>
          <p className="mt-1 text-xs text-slate-600">
            Target benchmark: &lt;= 20.0 min
          </p>
        </div>
      </section>

      {/* Main Two-Column Receptionist Layout */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left: Today's Synthetic Appointment Queue (Conventional Automation) */}
        <section className="xl:col-span-8 bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h1 className="text-base font-semibold text-slate-900">
                Today&apos;s Synthetic Check-In Queue
              </h1>
              <p className="text-xs text-slate-500 mt-0.5">
                Conventional Automation · Status updates recalculate Admin KPIs
                instantly
              </p>
            </div>
            <span className="text-xs font-mono tabular-nums text-slate-500 whitespace-nowrap shrink-0">
              Showing {filteredQueue.length} of {todayAppointments.length} visits
            </span>
          </div>

          {/* Filter & Search Toolbar */}
          <div className="px-6 py-3 border-b border-slate-200 bg-slate-50/60 flex flex-wrap items-center gap-3">
            <div className="relative flex-1 min-w-[180px]">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <label htmlFor="queue-search" className="sr-only">
                Search synthetic ticket ID or alias
              </label>
              <input
                id="queue-search"
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search Ticket ID or Alias (e.g. APT-1)"
                className="w-full h-9 pl-9 pr-3 text-sm bg-white border border-slate-300 rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-teal-700"
              />
            </div>

            <select
              aria-label="Filter queue by department"
              value={deptFilter}
              onChange={(e) => setDeptFilter(e.target.value)}
              className="h-9 px-3 text-sm bg-white border border-slate-300 rounded-md text-slate-800 focus:outline-none focus:border-teal-700"
            >
              <option value="ALL">All Departments</option>
              {departments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter queue by status"
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(e.target.value as 'ALL' | AppointmentStatus)
              }
              className="h-9 px-3 text-sm bg-white border border-slate-300 rounded-md text-slate-800 focus:outline-none focus:border-teal-700"
            >
              <option value="ALL">All Statuses</option>
              <option value="Waiting">Waiting</option>
              <option value="Scheduled">Scheduled</option>
              <option value="In Consultation">In Consultation</option>
              <option value="Completed">Completed</option>
              <option value="No-Show">No-Show</option>
            </select>
          </div>

          {/* Queue Data Table */}
          <div className="overflow-x-auto max-h-[620px] overflow-y-auto">
            {filteredQueue.length === 0 ? (
              <div className="px-6 py-12 text-center">
                <p className="text-sm font-medium text-slate-700">
                  No synthetic visits match your current filter.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setDeptFilter('ALL');
                    setStatusFilter('ALL');
                    setSearchQuery('');
                  }}
                  className="mt-3 px-3.5 py-2 text-xs font-medium text-teal-800 bg-teal-50 rounded-md hover:bg-teal-100 transition-colors"
                >
                  Clear Filters
                </button>
              </div>
            ) : (
              <table className="w-full text-left border-collapse">
                <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 z-10">
                  <tr className="text-xs font-medium text-slate-600">
                    <th className="py-2.5 px-5 whitespace-nowrap">Ticket / Alias</th>
                    <th className="py-2.5 px-3 whitespace-nowrap">Department</th>
                    <th className="py-2.5 px-3 whitespace-nowrap">Slot</th>
                    <th className="py-2.5 px-3 text-right whitespace-nowrap">
                      Wait
                    </th>
                    <th className="py-2.5 px-3 whitespace-nowrap">Status</th>
                    <th className="py-2.5 px-5 text-right whitespace-nowrap">
                      Workflow Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-sm">
                  {filteredQueue.slice(0, 45).map((apt) => (
                    <tr key={apt.id} className="hover:bg-slate-50/70">
                      <td className="py-2.5 px-5 whitespace-nowrap">
                        <span className="font-mono tabular-nums font-semibold text-slate-900">
                          {apt.id}
                        </span>
                        <span className="block text-xs font-mono text-slate-500">
                          {apt.visitorAlias}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-slate-800 whitespace-nowrap">
                        {deptMap.get(apt.departmentId) ?? apt.departmentId}
                      </td>
                      <td className="py-2.5 px-3 font-mono tabular-nums text-xs text-slate-600 whitespace-nowrap">
                        {apt.slotTime}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                        <span
                          className={
                            apt.waitMinutes > 20
                              ? 'text-amber-700 font-semibold'
                              : 'text-slate-700'
                          }
                        >
                          {apt.waitMinutes > 0 ? `${apt.waitMinutes}m` : '—'}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap text-xs">
                        <span className={getStatusTextClass(apt.status)}>
                          {apt.status}
                        </span>
                      </td>
                      <td className="py-2.5 px-5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          {apt.status === 'Scheduled' && (
                            <>
                              <button
                                type="button"
                                onClick={() =>
                                  onUpdateAppointmentStatus(apt.id, 'Waiting')
                                }
                                className="px-2.5 py-1 text-xs font-medium text-white bg-teal-700 rounded hover:bg-teal-800 transition-colors whitespace-nowrap"
                              >
                                Check In
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  onUpdateAppointmentStatus(apt.id, 'No-Show')
                                }
                                className="px-2.5 py-1 text-xs font-medium text-red-700 bg-white border border-slate-200 rounded hover:border-red-300 hover:bg-red-50 transition-colors whitespace-nowrap"
                              >
                                No-Show
                              </button>
                            </>
                          )}

                          {apt.status === 'Waiting' && (
                            <>
                              <button
                                type="button"
                                onClick={() =>
                                  onUpdateAppointmentStatus(
                                    apt.id,
                                    'In Consultation'
                                  )
                                }
                                className="px-2.5 py-1 text-xs font-medium text-white bg-teal-700 rounded hover:bg-teal-800 transition-colors whitespace-nowrap"
                              >
                                Start Consult
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  onUpdateAppointmentStatus(apt.id, 'No-Show')
                                }
                                className="px-2.5 py-1 text-xs font-medium text-red-700 bg-white border border-slate-200 rounded hover:border-red-300 hover:bg-red-50 transition-colors whitespace-nowrap"
                              >
                                No-Show
                              </button>
                            </>
                          )}

                          {apt.status === 'In Consultation' && (
                            <button
                              type="button"
                              onClick={() =>
                                onUpdateAppointmentStatus(apt.id, 'Completed')
                              }
                              className="px-2.5 py-1 text-xs font-medium text-white bg-emerald-700 rounded hover:bg-emerald-800 transition-colors whitespace-nowrap"
                            >
                              Complete
                            </button>
                          )}

                          {(apt.status === 'Completed' ||
                            apt.status === 'No-Show') && (
                            <button
                              type="button"
                              onClick={() =>
                                onUpdateAppointmentStatus(apt.id, 'Waiting')
                              }
                              className="px-2.5 py-1 text-xs font-medium text-slate-600 bg-white border border-slate-200 rounded hover:text-slate-900 hover:border-slate-300 transition-colors whitespace-nowrap"
                            >
                              Reopen
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </section>

        {/* Right Column: Escalation Inbox + AI Administrative Reply Helper */}
        <div className="xl:col-span-4 space-y-6">
          {/* Flagged Escalation Inbox */}
          <section
            id="escalation-inbox"
            className="bg-white border border-slate-200 rounded-lg overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-slate-200">
              <h2 className="text-base font-semibold text-slate-900">
                Flagged Escalation Inbox
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Human Oversight · Review updates KPI #5 live
              </p>
            </div>

            <div className="divide-y divide-slate-200">
              {openEscalations.length === 0 ? (
                <div className="px-5 py-6 text-sm text-slate-600">
                  No open escalations right now. Any urgent symptom or unknown
                  policy query from the Patient Assistant will appear here.
                </div>
              ) : (
                openEscalations.map((esc) => {
                  const isRedFlag = esc.type === 'Red-Flag Emergency';
                  return (
                    <div
                      key={esc.id}
                      className={`p-5 ${
                        isRedFlag ? 'bg-red-50/40' : 'bg-white'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span
                          className={`inline-flex items-center gap-1.5 font-semibold ${
                            isRedFlag ? 'text-red-700' : 'text-amber-700'
                          }`}
                        >
                          {isRedFlag && (
                            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                          )}
                          <span>{esc.type}</span>
                        </span>
                        <span className="font-mono tabular-nums text-slate-500">
                          {esc.id} · {esc.createdMinutesAgo}m ago
                        </span>
                      </div>
                      <p className="mt-2 text-sm text-slate-800 leading-relaxed">
                        {esc.summaryTag}
                      </p>

                      <div className="mt-3 space-y-2">
                        <input
                          type="text"
                          value={resolutionNotes[esc.id] ?? ''}
                          onChange={(e) =>
                            setResolutionNotes((prev) => ({
                              ...prev,
                              [esc.id]: e.target.value,
                            }))
                          }
                          placeholder="Optional staff action note (no patient PII)..."
                          className="w-full h-9 px-3 text-xs bg-white border border-slate-300 rounded-md text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-teal-700"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            onResolveEscalation(
                              esc.id,
                              resolutionNotes[esc.id]?.trim() ||
                                'Reviewed by front-desk receptionist per hospital SOP.'
                            )
                          }
                          className="w-full h-9 px-3 text-xs font-medium text-white bg-slate-900 rounded-md hover:bg-slate-800 transition-colors whitespace-nowrap"
                        >
                          Mark Reviewed by Staff
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {reviewedEscalations.length > 0 && (
              <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50/70">
                <p className="text-xs font-medium text-slate-600 mb-2">
                  Recently Reviewed
                </p>
                <ul className="space-y-2">
                  {reviewedEscalations.map((esc) => (
                    <li
                      key={esc.id}
                      className="text-xs text-slate-600 flex items-center justify-between gap-2"
                    >
                      <span className="truncate">
                        <span className="font-mono text-slate-700">
                          {esc.id}
                        </span>{' '}
                        · {esc.type}
                      </span>
                      <span className="font-mono tabular-nums text-emerald-700 whitespace-nowrap shrink-0">
                        {esc.responseMinutes?.toFixed(1)}m resp
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </section>

          {/* AI Administrative Reply Helper */}
          <section className="bg-white border border-slate-200 rounded-lg p-5">
            <h2 className="text-base font-semibold text-slate-900">
              AI Administrative Reply Helper
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Artificial Intelligence · Drafts non-clinical desk notes for human
              approval
            </p>

            <div className="mt-4 space-y-3">
              <div>
                <label
                  htmlFor="draft-scenario"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  Administrative Scenario
                </label>
                <select
                  id="draft-scenario"
                  value={draftScenario}
                  onChange={(e) => setDraftScenario(e.target.value)}
                  className="w-full h-9 px-3 text-sm bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:border-teal-700"
                >
                  {DESK_SCENARIOS.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label
                    htmlFor="draft-dept"
                    className="block text-xs font-medium text-slate-700 mb-1"
                  >
                    Department
                  </label>
                  <select
                    id="draft-dept"
                    value={draftDeptName}
                    onChange={(e) => setDraftDeptName(e.target.value)}
                    className="w-full h-9 px-2.5 text-sm bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:border-teal-700"
                  >
                    {departments.map((d) => (
                      <option key={d.id} value={d.name}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="draft-ref"
                    className="block text-xs font-medium text-slate-700 mb-1"
                  >
                    Synthetic Ref (Optional)
                  </label>
                  <input
                    id="draft-ref"
                    type="text"
                    value={draftTicketRef}
                    onChange={(e) => setDraftTicketRef(e.target.value)}
                    placeholder="APT-1042"
                    className="w-full h-9 px-2.5 text-sm font-mono bg-white border border-slate-300 rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-teal-700"
                  />
                </div>
              </div>

              <button
                type="button"
                disabled={draftLoading}
                onClick={handleGenerateDraft}
                className="w-full h-9 px-4 inline-flex items-center justify-center gap-2 text-xs font-medium text-white bg-teal-700 rounded-md hover:bg-teal-800 transition-colors disabled:opacity-50 whitespace-nowrap"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>
                  {draftLoading ? 'Drafting Note...' : 'Draft Polite Desk Note'}
                </span>
              </button>

              {draftError && (
                <p className="text-xs text-red-700">{draftError}</p>
              )}

              {draftResult && (
                <div className="pt-3 border-t border-slate-200 space-y-2.5">
                  <p className="text-sm text-slate-800 leading-relaxed bg-slate-50 border border-slate-200 rounded-md p-3">
                    {draftResult.draft}
                  </p>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs text-amber-800">
                      {draftResult.reviewNotice}
                    </span>
                    <button
                      type="button"
                      onClick={handleCopyDraft}
                      className="px-2.5 py-1.5 inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
                    >
                      {copiedDraft ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-700" />
                          <span>Approved & Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>Approve & Copy</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
