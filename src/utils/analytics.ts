import type {
  DailyTrendPoint,
  DepartmentPerformance,
  HospitalDataset,
  KpiCardMetric,
  KpiStatus,
} from '../data/types';

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

function getLowerIsBetterStatus(value: number, target: number): {
  status: KpiStatus;
  text: string;
} {
  if (value <= target) return { status: 'on-target', text: 'On target' };
  if (value <= target * 1.15) return { status: 'watch', text: 'Watch' };
  return { status: 'above-target', text: 'Above target' };
}

function getHigherIsBetterStatus(value: number, target: number): {
  status: KpiStatus;
  text: string;
} {
  if (value >= target) return { status: 'on-target', text: 'On target' };
  if (value >= target * 0.9) return { status: 'watch', text: 'Watch' };
  return { status: 'above-target', text: 'Below target' };
}

export function calculateSevenHospitalKpis(
  dataset: HospitalDataset,
  selectedDepartmentId: string = 'ALL'
): KpiCardMetric[] {
  const isAll = selectedDepartmentId === 'ALL';

  const appointments = isAll
    ? dataset.appointments
    : dataset.appointments.filter((a) => a.departmentId === selectedDepartmentId);

  const inquiries = isAll
    ? dataset.inquiries
    : dataset.inquiries.filter((inq) => inq.departmentId === selectedDepartmentId);

  const escalations = isAll
    ? dataset.escalations
    : dataset.escalations.filter((e) => e.departmentId === selectedDepartmentId);

  const feedback = isAll
    ? dataset.feedback
    : dataset.feedback.filter((f) => f.departmentId === selectedDepartmentId);

  const activeDepartments = isAll
    ? dataset.departments
    : dataset.departments.filter((d) => d.id === selectedDepartmentId);

  // KPI 1: Average Patient Waiting Time (Minutes)
  const seenVisits = appointments.filter(
    (a) => a.status === 'Completed' || a.status === 'In Consultation' || a.status === 'Waiting'
  );
  const avgWait =
    seenVisits.length > 0
      ? round1(
          seenVisits.reduce((sum, a) => sum + a.waitMinutes, 0) / seenVisits.length
        )
      : 0;
  const waitState = getLowerIsBetterStatus(avgWait, 20);

  // KPI 2: Appointment No-Show Rate (%)
  const closedOrNoShow = appointments.filter(
    (a) => a.status !== 'Scheduled'
  );
  const noShowCount = appointments.filter((a) => a.status === 'No-Show').length;
  const noShowRate =
    closedOrNoShow.length > 0
      ? round1((noShowCount / closedOrNoShow.length) * 100)
      : 0;
  const noShowState = getLowerIsBetterStatus(noShowRate, 10);

  // KPI 3: OPD Slot Utilization Rate (%)
  const totalCapacity7Days = activeDepartments.reduce(
    (sum, d) => sum + d.dailySlotCapacity * 7,
    0
  );
  const bookedSlots = appointments.length;
  const utilizationRate =
    totalCapacity7Days > 0
      ? Math.min(100, round1((bookedSlots / totalCapacity7Days) * 100))
      : 0;
  const utilState = getHigherIsBetterStatus(utilizationRate, 80);

  // KPI 4: Front-Desk Inquiry Resolution Time (Minutes)
  const resolvedInquiries = inquiries.filter((i) => i.resolved);
  const avgInquiryTime =
    resolvedInquiries.length > 0
      ? round1(
          resolvedInquiries.reduce((sum, i) => sum + i.resolutionMinutes, 0) /
            resolvedInquiries.length
        )
      : 0;
  const inquiryState = getLowerIsBetterStatus(avgInquiryTime, 5);

  // KPI 5: Priority Escalation Response Time (Minutes)
  const reviewedEscalations = escalations.filter(
    (e) => e.reviewedByStaff && e.responseMinutes !== null
  );
  const avgEscalationResp =
    reviewedEscalations.length > 0
      ? round1(
          reviewedEscalations.reduce(
            (sum, e) => sum + (e.responseMinutes ?? 0),
            0
          ) / reviewedEscalations.length
        )
      : 0;
  const escState = getLowerIsBetterStatus(avgEscalationResp, 5);

  // KPI 6: Patient Satisfaction Score (CSAT, 1-5)
  const avgCsat =
    feedback.length > 0
      ? round1(
          feedback.reduce((sum, f) => sum + f.csatScore, 0) / feedback.length
        )
      : 0;
  const csatState = getHigherIsBetterStatus(avgCsat, 4.2);

  // KPI 7: Daily Outpatient Throughput (Completed Visits / Day across 7 days)
  const completedCount = appointments.filter(
    (a) => a.status === 'Completed'
  ).length;
  const dailyThroughput = round1(completedCount / 7);
  const throughputTarget = isAll
    ? 120
    : Math.round(
        activeDepartments.reduce((sum, d) => sum + d.dailySlotCapacity * 0.72, 0)
      );
  const throughputState = getHigherIsBetterStatus(
    dailyThroughput,
    throughputTarget
  );

  return [
    {
      id: 'kpi-wait-time',
      number: 1,
      label: 'Average Patient Waiting Time',
      valueDisplay: `${avgWait.toFixed(1)} min`,
      rawValue: avgWait,
      unit: 'min',
      targetDisplay: 'Target <= 20 min',
      formula: 'Sum(Wait minutes of seen visits) / Total seen visits',
      status: waitState.status,
      statusText: waitState.text,
      businessAction: 'Rebalance front-desk check-in staffing during congested OPD peaks.',
    },
    {
      id: 'kpi-no-show',
      number: 2,
      label: 'Appointment No-Show Rate',
      valueDisplay: `${noShowRate.toFixed(1)}%`,
      rawValue: noShowRate,
      unit: '%',
      targetDisplay: 'Target <= 10%',
      formula: '(No-Show appointments / Resolved scheduled visits) x 100',
      status: noShowState.status,
      statusText: noShowState.text,
      businessAction: 'Target administrative reminder calls toward high no-show clinics.',
    },
    {
      id: 'kpi-slot-utilization',
      number: 3,
      label: 'OPD Slot Utilization Rate',
      valueDisplay: `${utilizationRate.toFixed(1)}%`,
      rawValue: utilizationRate,
      unit: '%',
      targetDisplay: 'Target >= 80%',
      formula: '(Booked slots / Total 7-day OPD capacity) x 100',
      status: utilState.status,
      statusText: utilState.text,
      businessAction: 'Reallocate unused consultation rooms or adjust clinic hours.',
    },
    {
      id: 'kpi-inquiry-resolution',
      number: 4,
      label: 'Front-Desk Inquiry Resolution',
      valueDisplay: `${avgInquiryTime.toFixed(1)} min`,
      rawValue: avgInquiryTime,
      unit: 'min',
      targetDisplay: 'Target <= 5.0 min',
      formula: 'Sum(Minutes to resolve admin inquiries) / Resolved inquiries',
      status: inquiryState.status,
      statusText: inquiryState.text,
      businessAction: 'Measure how effectively Patient Assistant deflects routine questions.',
    },
    {
      id: 'kpi-escalation-response',
      number: 5,
      label: 'Priority Escalation Response',
      valueDisplay: `${avgEscalationResp.toFixed(1)} min`,
      rawValue: avgEscalationResp,
      unit: 'min',
      targetDisplay: 'Target <= 5.0 min',
      formula: 'Sum(Minutes to staff review) / Reviewed escalations',
      status: escState.status,
      statusText: escState.text,
      businessAction: 'Ensure reception staff review urgent AI flags promptly.',
    },
    {
      id: 'kpi-csat',
      number: 6,
      label: 'Patient Satisfaction (CSAT)',
      valueDisplay: `${avgCsat.toFixed(1)} / 5.0`,
      rawValue: avgCsat,
      unit: '/ 5.0',
      targetDisplay: 'Target >= 4.2',
      formula: 'Sum(1-5 administrative ratings) / Total survey responses',
      status: csatState.status,
      statusText: csatState.text,
      businessAction: 'Track administrative service quality relative to wait times.',
    },
    {
      id: 'kpi-throughput',
      number: 7,
      label: 'Daily Outpatient Throughput',
      valueDisplay: `${dailyThroughput.toFixed(1)} / day`,
      rawValue: dailyThroughput,
      unit: 'visits/day',
      targetDisplay: `Target >= ${throughputTarget}/day`,
      formula: 'Total completed outpatient visits / 7 operating days',
      status: throughputState.status,
      statusText: throughputState.text,
      businessAction: 'Monitor overall outpatient flow and daily hospital capacity.',
    },
  ];
}

export function calculateDepartmentPerformance(
  dataset: HospitalDataset
): DepartmentPerformance[] {
  return dataset.departments.map((dept) => {
    const deptApts = dataset.appointments.filter(
      (a) => a.departmentId === dept.id
    );
    const seen = deptApts.filter(
      (a) => a.status === 'Completed' || a.status === 'In Consultation' || a.status === 'Waiting'
    );
    const closedOrNoShow = deptApts.filter((a) => a.status !== 'Scheduled');
    const noShows = deptApts.filter((a) => a.status === 'No-Show').length;
    const completed = deptApts.filter((a) => a.status === 'Completed').length;

    const deptFeedback = dataset.feedback.filter(
      (f) => f.departmentId === dept.id
    );

    return {
      departmentId: dept.id,
      departmentName: dept.name,
      avgWaitMinutes:
        seen.length > 0
          ? round1(seen.reduce((s, a) => s + a.waitMinutes, 0) / seen.length)
          : 0,
      noShowRate:
        closedOrNoShow.length > 0
          ? round1((noShows / closedOrNoShow.length) * 100)
          : 0,
      slotUtilizationRate: Math.min(
        100,
        round1((deptApts.length / (dept.dailySlotCapacity * 7)) * 100)
      ),
      avgCsat:
        deptFeedback.length > 0
          ? round1(
              deptFeedback.reduce((s, f) => s + f.csatScore, 0) /
                deptFeedback.length
            )
          : 0,
      completedVisits: completed,
      scheduledTotal: deptApts.length,
    };
  });
}

export function calculateSevenDayTrend(
  dataset: HospitalDataset,
  selectedDepartmentId: string = 'ALL'
): DailyTrendPoint[] {
  const shortLabels = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Today'];
  const filtered =
    selectedDepartmentId === 'ALL'
      ? dataset.appointments
      : dataset.appointments.filter(
          (a) => a.departmentId === selectedDepartmentId
        );

  return [1, 2, 3, 4, 5, 6, 7].map((dayNum) => {
    const dayApts = filtered.filter((a) => a.dayNumber === dayNum);
    const completed = dayApts.filter((a) => a.status === 'Completed');
    const seen = dayApts.filter(
      (a) => a.status === 'Completed' || a.status === 'In Consultation' || a.status === 'Waiting'
    );
    const resolvedOrNoShow = dayApts.filter((a) => a.status !== 'Scheduled');
    const noShows = dayApts.filter((a) => a.status === 'No-Show').length;

    return {
      dayNumber: dayNum,
      dayLabel: shortLabels[dayNum - 1],
      completedVisits: completed.length,
      avgWaitMinutes:
        seen.length > 0
          ? round1(seen.reduce((s, a) => s + a.waitMinutes, 0) / seen.length)
          : 0,
      noShowRate:
        resolvedOrNoShow.length > 0
          ? round1((noShows / resolvedOrNoShow.length) * 100)
          : 0,
    };
  });
}

export function exportAppointmentsToCsv(dataset: HospitalDataset): string {
  const deptMap = new Map(dataset.departments.map((d) => [d.id, d.name]));
  const header = [
    'AppointmentID',
    'VisitorAlias',
    'Department',
    'Day',
    'SlotTime',
    'WaitMinutes',
    'Status',
  ];
  const rows = dataset.appointments.map((apt) => [
    apt.id,
    apt.visitorAlias,
    `"${deptMap.get(apt.departmentId) ?? apt.departmentId}"`,
    `"${apt.dayLabel}"`,
    `"${apt.slotTime}"`,
    String(apt.waitMinutes),
    apt.status,
  ]);
  return [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
}
