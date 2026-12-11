import { useState, useMemo } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Download,
  RotateCcw,
  Sparkles,
} from 'lucide-react';
import type {
  HospitalDataset,
  KpiStatus,
  OperationsBrief,
} from '../data/types';
import {
  calculateDepartmentPerformance,
  calculateSevenDayTrend,
  calculateSevenHospitalKpis,
  exportAppointmentsToCsv,
} from '../utils/analytics';

interface AdminDashboardViewProps {
  dataset: HospitalDataset;
  onResetDemoData: () => void;
}

type ComparisonMetricKey =
  | 'avgWaitMinutes'
  | 'noShowRate'
  | 'slotUtilizationRate';

type DatasetTab = 'appointments' | 'inquiries' | 'escalations' | 'feedback';

function getKpiStatusClass(status: KpiStatus): string {
  switch (status) {
    case 'on-target':
      return 'text-emerald-700';
    case 'watch':
      return 'text-amber-700';
    case 'above-target':
      return 'text-red-700';
  }
}

export function AdminDashboardView({
  dataset,
  onResetDemoData,
}: AdminDashboardViewProps) {
  const [selectedDeptId, setSelectedDeptId] = useState<string>('ALL');
  const [comparisonMetric, setComparisonMetric] =
    useState<ComparisonMetricKey>('avgWaitMinutes');
  const [datasetTab, setDatasetTab] = useState<DatasetTab>('appointments');
  const [resetNotice, setResetNotice] = useState(false);

  // AI Operations Brief state
  const [brief, setBrief] = useState<OperationsBrief | null>(null);
  const [briefLoading, setBriefLoading] = useState(false);
  const [briefError, setBriefError] = useState<string | null>(null);

  const selectedDeptName =
    selectedDeptId === 'ALL'
      ? 'All Departments'
      : dataset.departments.find((d) => d.id === selectedDeptId)?.name ??
        'Department';

  const kpis = useMemo(
    () => calculateSevenHospitalKpis(dataset, selectedDeptId),
    [dataset, selectedDeptId]
  );

  const deptPerformance = useMemo(
    () => calculateDepartmentPerformance(dataset),
    [dataset]
  );

  const sevenDayTrend = useMemo(
    () => calculateSevenDayTrend(dataset, selectedDeptId),
    [dataset, selectedDeptId]
  );

  const deptMap = useMemo(
    () => new Map(dataset.departments.map((d) => [d.id, d.name])),
    [dataset.departments]
  );

  async function handleGenerateBrief() {
    setBriefLoading(true);
    setBriefError(null);

    try {
      const response = await fetch('/api/ai/admin-brief', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          scopeLabel: selectedDeptName,
          kpis: kpis.map((k) => ({
            kpi: k.label,
            value: k.valueDisplay,
            target: k.targetDisplay,
            status: k.statusText,
          })),
          departmentBreakdown: deptPerformance,
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Unable to generate Operations Brief.');
      }
      setBrief(data as OperationsBrief);
    } catch (err) {
      setBriefError(
        err instanceof Error
          ? err.message
          : 'Failed to generate AI Operations Brief.'
      );
    } finally {
      setBriefLoading(false);
    }
  }

  function handleExportCsv() {
    const csv = exportAppointmentsToCsv(dataset);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'citycare_synthetic_appointments.csv';
    link.click();
    URL.revokeObjectURL(url);
  }

  function handleReset() {
    onResetDemoData();
    setBrief(null);
    setResetNotice(true);
    setTimeout(() => setResetNotice(false), 3000);
  }

  const comparisonMeta: Record<
    ComparisonMetricKey,
    { label: string; unit: string; target: number; barColor: string }
  > = {
    avgWaitMinutes: {
      label: 'Average Wait Time (min)',
      unit: 'min',
      target: 20,
      barColor: '#0f766e',
    },
    noShowRate: {
      label: 'No-Show Rate (%)',
      unit: '%',
      target: 10,
      barColor: '#d97706',
    },
    slotUtilizationRate: {
      label: 'Slot Utilization (%)',
      unit: '%',
      target: 80,
      barColor: '#0f172a',
    },
  };

  const activeComp = comparisonMeta[comparisonMetric];

  return (
    <div className="space-y-6">
      {/* Workspace Filter & Action Toolbar */}
      <div className="bg-white border border-slate-200 rounded-lg px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <label
            htmlFor="admin-dept-filter"
            className="text-xs font-medium text-slate-600"
          >
            Analytics Scope
          </label>
          <select
            id="admin-dept-filter"
            value={selectedDeptId}
            onChange={(e) => {
              setSelectedDeptId(e.target.value);
              setBrief(null);
            }}
            className="h-9 px-3 text-sm bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:border-teal-700"
          >
            <option value="ALL">All Departments (Hospital-Wide)</option>
            {dataset.departments.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name} ({d.floor})
              </option>
            ))}
          </select>
          <span className="text-xs text-slate-500">
            7-Day Synthetic Window · {dataset.appointments.length} total visits
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleExportCsv}
            className="h-9 px-3 inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export Synthetic CSV</span>
          </button>
          <button
            type="button"
            onClick={handleReset}
            className="h-9 px-3 inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:border-slate-300 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset Demo Data</span>
          </button>
        </div>
      </div>

      {resetNotice && (
        <div className="px-4 py-2.5 bg-emerald-50 border border-emerald-200 rounded-md text-xs text-emerald-800 font-medium">
          Synthetic dataset restored to baseline (100% anonymized demo records).
        </div>
      )}

      {/* Seven Hospital Management KPIs */}
      <section aria-label="Seven Hospital Management KPIs" className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-1">
          <h1 className="text-base font-semibold text-slate-900">
            Seven Hospital Management KPIs — {selectedDeptName}
          </h1>
          <span className="text-xs text-slate-500">
            Data Analytics · Calculated live from synthetic records
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {kpis.map((kpi) => (
            <div
              key={kpi.id}
              className="bg-white border border-slate-200 rounded-lg p-4 flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                  <span className="font-mono tabular-nums">
                    KPI 0{kpi.number}
                  </span>
                  <span
                    className={`font-semibold whitespace-nowrap ${getKpiStatusClass(
                      kpi.status
                    )}`}
                  >
                    {kpi.statusText}
                  </span>
                </div>
                <h2 className="mt-1.5 text-sm font-medium text-slate-700">
                  {kpi.label}
                </h2>
                <p className="mt-2 text-2xl font-bold font-mono tabular-nums text-slate-900">
                  {kpi.valueDisplay}
                </p>
              </div>
              <div className="mt-3 pt-2.5 border-t border-slate-100 text-xs text-slate-500">
                <span className="font-mono tabular-nums text-slate-600">
                  {kpi.targetDisplay}
                </span>
                <p className="mt-1 text-[11px] leading-snug text-slate-500">
                  {kpi.formula}
                </p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Two Interactive Recharts Data Analytics Visualizations */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        {/* Chart 1: Department Comparison Bar Chart */}
        <section className="bg-white border border-slate-200 rounded-lg p-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Department Performance Comparison
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Data Analytics · Dashed line marks target benchmark (
                {activeComp.target}
                {activeComp.unit})
              </p>
            </div>
            <div
              role="group"
              aria-label="Comparison metric selector"
              className="inline-flex items-center p-1 bg-slate-100 rounded-md self-start"
            >
              {(
                [
                  { id: 'avgWaitMinutes', label: 'Wait Time' },
                  { id: 'noShowRate', label: 'No-Show %' },
                  { id: 'slotUtilizationRate', label: 'Slot Util %' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setComparisonMetric(tab.id)}
                  className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                    comparisonMetric === tab.id
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-4 h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={deptPerformance}
                margin={{ top: 12, right: 16, left: 0, bottom: 8 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis
                  dataKey="departmentName"
                  tick={{ fontSize: 12, fill: '#475569' }}
                  axisLine={{ stroke: '#cbd5e1' }}
                />
                <YAxis
                  tick={{ fontSize: 12, fill: '#475569' }}
                  axisLine={{ stroke: '#cbd5e1' }}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#ffffff',
                    borderColor: '#cbd5e1',
                    borderRadius: '6px',
                    fontSize: '12px',
                  }}
                />
                <ReferenceLine
                  y={activeComp.target}
                  stroke="#dc2626"
                  strokeDasharray="4 4"
                />
                <Bar
                  dataKey={comparisonMetric}
                  name={activeComp.label}
                  fill={activeComp.barColor}
                  radius={[4, 4, 0, 0]}
                  maxBarSize={44}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        {/* Chart 2: 7-Day Outpatient Throughput & Wait Trend */}
        <section className="bg-white border border-slate-200 rounded-lg p-5">
          <div className="pb-4 border-b border-slate-200">
            <h2 className="text-base font-semibold text-slate-900">
              7-Day Outpatient Throughput & Wait Trend
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Data Analytics · Completed visits vs. average wait minutes (
              {selectedDeptName})
            </p>
          </div>

          <div className="mt-4 h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart
                data={sevenDayTrend}
                margin={{ top: 12, right: 16, left: 0, bottom: 8 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis
                  dataKey="dayLabel"
                  tick={{ fontSize: 12, fill: '#475569' }}
                  axisLine={{ stroke: '#cbd5e1' }}
                />
                <YAxis
                  yAxisId="left"
                  tick={{ fontSize: 12, fill: '#475569' }}
                  axisLine={{ stroke: '#cbd5e1' }}
                />
                <YAxis
                  yAxisId="right"
                  orientation="right"
                  tick={{ fontSize: 12, fill: '#475569' }}
                  axisLine={{ stroke: '#cbd5e1' }}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#ffffff',
                    borderColor: '#cbd5e1',
                    borderRadius: '6px',
                    fontSize: '12px',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Line
                  yAxisId="left"
                  type="monotone"
                  dataKey="completedVisits"
                  name="Completed Visits"
                  stroke="#0f766e"
                  strokeWidth={2.25}
                  dot={{ r: 3.5 }}
                />
                <Line
                  yAxisId="right"
                  type="monotone"
                  dataKey="avgWaitMinutes"
                  name="Avg Wait (min)"
                  stroke="#d97706"
                  strokeWidth={2.25}
                  dot={{ r: 3.5 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>

      {/* AI Executive Operations Brief (Human Review Required) */}
      <section className="bg-white border border-slate-200 rounded-lg p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              AI Operations Brief
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Artificial Intelligence · Summarizes exact calculated KPI figures
              only · Human administrator approval required
            </p>
          </div>
          <button
            type="button"
            disabled={briefLoading}
            onClick={handleGenerateBrief}
            className="h-10 px-4 inline-flex items-center gap-2 text-sm font-medium text-white bg-teal-700 rounded-md hover:bg-teal-800 transition-colors disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <Sparkles className="w-4 h-4" />
            <span>
              {briefLoading
                ? 'Generating Brief...'
                : 'Generate Operations Brief'}
            </span>
          </button>
        </div>

        {briefError && (
          <div className="mt-4 px-4 py-3 bg-red-50 border border-red-200 rounded-md text-xs text-red-800">
            {briefError}
          </div>
        )}

        {!brief && !briefLoading && !briefError && (
          <p className="mt-4 text-sm text-slate-600 leading-relaxed">
            Click <strong>Generate Operations Brief</strong> to translate the
            seven calculated KPIs for <strong>{selectedDeptName}</strong> into
            three plain-English observations and two non-clinical staffing or
            workflow recommendations.
          </p>
        )}

        {briefLoading && (
          <div className="mt-4 space-y-2.5 text-sm text-slate-500">
            <p>Reviewing pre-calculated KPI scorecard and department comparisons...</p>
          </div>
        )}

        {brief && !briefLoading && (
          <div className="mt-5 space-y-5">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div>
                <h3 className="text-xs font-semibold text-slate-500">
                  Key Operational Observations · {brief.scopeLabel} ·{' '}
                  {brief.generatedAt}
                </h3>
                <ol className="mt-2.5 space-y-2.5 text-sm text-slate-800 list-decimal list-inside leading-relaxed">
                  {brief.observations.map((obs, idx) => (
                    <li key={idx}>{obs}</li>
                  ))}
                </ol>
              </div>
              <div>
                <h3 className="text-xs font-semibold text-slate-500">
                  Non-Clinical Administrative Recommendations
                </h3>
                <ol className="mt-2.5 space-y-2.5 text-sm text-slate-800 list-decimal list-inside leading-relaxed">
                  {brief.recommendations.map((rec, idx) => (
                    <li key={idx}>{rec}</li>
                  ))}
                </ol>
              </div>
            </div>
            <p className="pt-3 border-t border-slate-200 text-xs font-medium text-amber-800">
              {brief.disclaimer}
            </p>
          </div>
        )}
      </section>

      {/* Synthetic Dataset Inspector */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Synthetic Dataset Inspector
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              100% fictional anonymized operational records — zero confidential
              patient data
            </p>
          </div>
          <div
            role="tablist"
            aria-label="Synthetic dataset collections"
            className="inline-flex items-center p-1 bg-slate-100 rounded-md self-start"
          >
            {(
              [
                {
                  id: 'appointments',
                  label: `Appointments (${dataset.appointments.length})`,
                },
                {
                  id: 'inquiries',
                  label: `Inquiries (${dataset.inquiries.length})`,
                },
                {
                  id: 'escalations',
                  label: `Escalations (${dataset.escalations.length})`,
                },
                {
                  id: 'feedback',
                  label: `CSAT (${dataset.feedback.length})`,
                },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={datasetTab === tab.id}
                onClick={() => setDatasetTab(tab.id)}
                className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                  datasetTab === tab.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto max-h-72 overflow-y-auto">
          {datasetTab === 'appointments' && (
            <table className="w-full text-left border-collapse text-sm">
              <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 text-xs font-medium text-slate-600">
                <tr>
                  <th className="py-2.5 px-5">Ticket ID</th>
                  <th className="py-2.5 px-3">Visitor Alias</th>
                  <th className="py-2.5 px-3">Department</th>
                  <th className="py-2.5 px-3">Day</th>
                  <th className="py-2.5 px-3">Slot</th>
                  <th className="py-2.5 px-3 text-right">Wait (min)</th>
                  <th className="py-2.5 px-5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {dataset.appointments.slice(-20).reverse().map((a) => (
                  <tr key={a.id} className="hover:bg-slate-50/50">
                    <td className="py-2 px-5 font-mono tabular-nums text-xs font-medium text-slate-900">
                      {a.id}
                    </td>
                    <td className="py-2 px-3 font-mono text-xs text-slate-600">
                      {a.visitorAlias}
                    </td>
                    <td className="py-2 px-3 text-slate-700">
                      {deptMap.get(a.departmentId) ?? a.departmentId}
                    </td>
                    <td className="py-2 px-3 text-xs text-slate-600">
                      {a.dayLabel}
                    </td>
                    <td className="py-2 px-3 font-mono tabular-nums text-xs text-slate-600">
                      {a.slotTime}
                    </td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums text-xs text-slate-700">
                      {a.waitMinutes}
                    </td>
                    <td className="py-2 px-5 text-xs text-slate-700">
                      {a.status}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {datasetTab === 'inquiries' && (
            <table className="w-full text-left border-collapse text-sm">
              <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 text-xs font-medium text-slate-600">
                <tr>
                  <th className="py-2.5 px-5">Inquiry ID</th>
                  <th className="py-2.5 px-3">Channel</th>
                  <th className="py-2.5 px-3">Topic</th>
                  <th className="py-2.5 px-3">Department</th>
                  <th className="py-2.5 px-5 text-right">Resolution (min)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {dataset.inquiries.slice(-20).reverse().map((inq) => (
                  <tr key={inq.id} className="hover:bg-slate-50/50">
                    <td className="py-2 px-5 font-mono tabular-nums text-xs font-medium text-slate-900">
                      {inq.id}
                    </td>
                    <td className="py-2 px-3 text-xs text-slate-700">
                      {inq.channel}
                    </td>
                    <td className="py-2 px-3 text-slate-800">{inq.topic}</td>
                    <td className="py-2 px-3 text-xs text-slate-600">
                      {deptMap.get(inq.departmentId) ?? inq.departmentId}
                    </td>
                    <td className="py-2 px-5 text-right font-mono tabular-nums text-xs text-slate-700">
                      {inq.resolutionMinutes.toFixed(1)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {datasetTab === 'escalations' && (
            <table className="w-full text-left border-collapse text-sm">
              <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 text-xs font-medium text-slate-600">
                <tr>
                  <th className="py-2.5 px-5">Escalation ID</th>
                  <th className="py-2.5 px-3">Type</th>
                  <th className="py-2.5 px-3">Anonymous Summary Tag</th>
                  <th className="py-2.5 px-3 text-right">Resp (min)</th>
                  <th className="py-2.5 px-5">Staff Review</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {dataset.escalations.map((esc) => (
                  <tr key={esc.id} className="hover:bg-slate-50/50">
                    <td className="py-2 px-5 font-mono tabular-nums text-xs font-medium text-slate-900">
                      {esc.id}
                    </td>
                    <td className="py-2 px-3 text-xs font-medium text-slate-700 whitespace-nowrap">
                      {esc.type}
                    </td>
                    <td className="py-2 px-3 text-slate-700">
                      {esc.summaryTag}
                    </td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums text-xs text-slate-700">
                      {esc.responseMinutes !== null
                        ? esc.responseMinutes.toFixed(1)
                        : 'Pending'}
                    </td>
                    <td className="py-2 px-5 text-xs text-slate-700 whitespace-nowrap">
                      {esc.reviewedByStaff ? 'Reviewed' : 'Open'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {datasetTab === 'feedback' && (
            <table className="w-full text-left border-collapse text-sm">
              <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 text-xs font-medium text-slate-600">
                <tr>
                  <th className="py-2.5 px-5">Feedback ID</th>
                  <th className="py-2.5 px-3">Department</th>
                  <th className="py-2.5 px-3">Admin Service Tag</th>
                  <th className="py-2.5 px-5 text-right">CSAT (1–5)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {dataset.feedback.slice(-20).reverse().map((fb) => (
                  <tr key={fb.id} className="hover:bg-slate-50/50">
                    <td className="py-2 px-5 font-mono tabular-nums text-xs font-medium text-slate-900">
                      {fb.id}
                    </td>
                    <td className="py-2 px-3 text-slate-700">
                      {deptMap.get(fb.departmentId) ?? fb.departmentId}
                    </td>
                    <td className="py-2 px-3 text-xs text-slate-600">
                      {fb.adminCommentTag}
                    </td>
                    <td className="py-2 px-5 text-right font-mono tabular-nums text-xs font-semibold text-slate-900">
                      {fb.csatScore}.0 / 5.0
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </section>
    </div>
  );
}
