import type {
  Appointment,
  AppointmentStatus,
  Department,
  Escalation,
  FeedbackEntry,
  HospitalDataset,
  Inquiry,
} from './types';

export const DEPARTMENTS: Department[] = [
  {
    id: 'D-01',
    name: 'Cardiology',
    floor: 'Floor 2, Wing B',
    opdHours: '09:00 – 14:00',
    dailySlotCapacity: 28,
    availableSlots: ['09:30 AM', '10:30 AM', '11:30 AM', '12:30 PM', '01:30 PM'],
  },
  {
    id: 'D-02',
    name: 'Pediatrics',
    floor: 'Floor 1, Wing C',
    opdHours: '09:00 – 16:00',
    dailySlotCapacity: 34,
    availableSlots: ['09:30 AM', '10:30 AM', '11:30 AM', '02:00 PM', '03:00 PM'],
  },
  {
    id: 'D-03',
    name: 'Orthopedics',
    floor: 'Floor 2, Wing A',
    opdHours: '10:00 – 15:00',
    dailySlotCapacity: 30,
    availableSlots: ['10:00 AM', '11:00 AM', '12:00 PM', '01:30 PM', '02:30 PM'],
  },
  {
    id: 'D-04',
    name: 'Dermatology',
    floor: 'Floor 3, Wing B',
    opdHours: '11:00 – 16:00',
    dailySlotCapacity: 26,
    availableSlots: ['11:00 AM', '12:00 PM', '01:30 PM', '02:30 PM', '03:30 PM'],
  },
  {
    id: 'D-05',
    name: 'General Medicine',
    floor: 'Floor 1, Wing A',
    opdHours: '08:30 – 17:00',
    dailySlotCapacity: 46,
    availableSlots: ['09:00 AM', '10:00 AM', '11:30 AM', '02:00 PM', '04:00 PM'],
  },
];

const DAY_LABELS = [
  'Day 1 (Mon)',
  'Day 2 (Tue)',
  'Day 3 (Wed)',
  'Day 4 (Thu)',
  'Day 5 (Fri)',
  'Day 6 (Sat)',
  'Day 7 (Today)',
];

// Deterministic pseudo-random helper so every reset produces clean, consistent numbers
function createSeededRandom(seed: number) {
  let state = seed;
  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296;
    return state / 4294967296;
  };
}

export function createInitialSyntheticDataset(): HospitalDataset {
  const rand = createSeededRandom(20261210);
  const appointments: Appointment[] = [];
  const inquiries: Inquiry[] = [];
  const feedback: FeedbackEntry[] = [];

  // Department operational profiles (Cardiology & Orthopedics have higher wait/no-show to give realistic MBA insights)
  const deptProfiles: Record<
    string,
    {
      bookingsPerDay: number;
      baseWait: number;
      noShowChance: number;
      baseCsat: number;
    }
  > = {
    'D-01': { bookingsPerDay: 25, baseWait: 30, noShowChance: 0.13, baseCsat: 4.0 },
    'D-02': { bookingsPerDay: 28, baseWait: 16, noShowChance: 0.08, baseCsat: 4.6 },
    'D-03': { bookingsPerDay: 26, baseWait: 24, noShowChance: 0.12, baseCsat: 4.2 },
    'D-04': { bookingsPerDay: 21, baseWait: 15, noShowChance: 0.09, baseCsat: 4.5 },
    'D-05': { bookingsPerDay: 41, baseWait: 18, noShowChance: 0.09, baseCsat: 4.4 },
  };

  let aptCounter = 1001;
  let visCounter = 101;

  // Days 1 through 6: Historical completed & no-show visits (builds realistic 7-day throughput ~140+ visits/day)
  // For clean UI readability while keeping accurate 7-KPI volumes, generate realistic daily appointments
  for (let day = 1; day <= 6; day++) {
    const dayMultiplier = day === 1 ? 1.04 : day === 6 ? 0.92 : 1.0;

    for (const dept of DEPARTMENTS) {
      const profile = deptProfiles[dept.id];
      const count = Math.round(profile.bookingsPerDay * dayMultiplier);

      for (let i = 0; i < count; i++) {
        const isNoShow = rand() < profile.noShowChance;
        const waitVariance = Math.round((rand() - 0.45) * 14);
        const waitMinutes = isNoShow ? 0 : Math.max(6, profile.baseWait + waitVariance);
        const slotTime = dept.availableSlots[i % dept.availableSlots.length];

        appointments.push({
          id: `APT-${aptCounter++}`,
          visitorAlias: `VIS-${visCounter++}`,
          departmentId: dept.id,
          dayNumber: day,
          dayLabel: DAY_LABELS[day - 1],
          slotTime,
          waitMinutes,
          status: isNoShow ? 'No-Show' : 'Completed',
        });
      }
    }
  }

  // Day 7 (Today): Mix of Completed, In Consultation, Waiting, Scheduled, and No-Show
  // Designed so Receptionist Queue is richly populated and immediately interactive
  const todayQueueTemplates: Array<{
    deptId: string;
    slotTime: string;
    waitMinutes: number;
    status: AppointmentStatus;
  }> = [
    { deptId: 'D-01', slotTime: '09:30 AM', waitMinutes: 32, status: 'Waiting' },
    { deptId: 'D-01', slotTime: '10:30 AM', waitMinutes: 27, status: 'Waiting' },
    { deptId: 'D-03', slotTime: '10:00 AM', waitMinutes: 25, status: 'Waiting' },
    { deptId: 'D-05', slotTime: '09:00 AM', waitMinutes: 19, status: 'Waiting' },
    { deptId: 'D-02', slotTime: '09:30 AM', waitMinutes: 14, status: 'Waiting' },
    { deptId: 'D-04', slotTime: '11:00 AM', waitMinutes: 12, status: 'Waiting' },
    { deptId: 'D-01', slotTime: '09:30 AM', waitMinutes: 29, status: 'In Consultation' },
    { deptId: 'D-05', slotTime: '09:00 AM', waitMinutes: 16, status: 'In Consultation' },
    { deptId: 'D-02', slotTime: '10:30 AM', waitMinutes: 15, status: 'In Consultation' },
    { deptId: 'D-03', slotTime: '11:00 AM', waitMinutes: 0, status: 'Scheduled' },
    { deptId: 'D-01', slotTime: '11:30 AM', waitMinutes: 0, status: 'Scheduled' },
    { deptId: 'D-05', slotTime: '11:30 AM', waitMinutes: 0, status: 'Scheduled' },
    { deptId: 'D-02', slotTime: '02:00 PM', waitMinutes: 0, status: 'Scheduled' },
    { deptId: 'D-04', slotTime: '01:30 PM', waitMinutes: 0, status: 'Scheduled' },
    { deptId: 'D-03', slotTime: '12:00 PM', waitMinutes: 0, status: 'Scheduled' },
    { deptId: 'D-01', slotTime: '09:30 AM', waitMinutes: 0, status: 'No-Show' },
    { deptId: 'D-03', slotTime: '10:00 AM', waitMinutes: 0, status: 'No-Show' },
    { deptId: 'D-05', slotTime: '09:00 AM', waitMinutes: 0, status: 'No-Show' },
  ];

  // Add earlier today completed visits so Day 7 throughput looks realistic
  for (const dept of DEPARTMENTS) {
    const profile = deptProfiles[dept.id];
    const completedToday = Math.round(profile.bookingsPerDay * 0.78);
    for (let i = 0; i < completedToday; i++) {
      const waitVariance = Math.round((rand() - 0.45) * 12);
      appointments.push({
        id: `APT-${aptCounter++}`,
        visitorAlias: `VIS-${visCounter++}`,
        departmentId: dept.id,
        dayNumber: 7,
        dayLabel: DAY_LABELS[6],
        slotTime: dept.availableSlots[i % dept.availableSlots.length],
        waitMinutes: Math.max(8, profile.baseWait + waitVariance),
        status: 'Completed',
      });
    }
  }

  for (const tpl of todayQueueTemplates) {
    appointments.push({
      id: `APT-${aptCounter++}`,
      visitorAlias: `VIS-${visCounter++}`,
      departmentId: tpl.deptId,
      dayNumber: 7,
      dayLabel: DAY_LABELS[6],
      slotTime: tpl.slotTime,
      waitMinutes: tpl.waitMinutes,
      status: tpl.status,
    });
  }

  // 60 Synthetic Administrative Inquiries across AI Assistant and Front Desk
  const inquiryTopics = [
    'Visiting Hours',
    'OPD Department Location',
    'Documents Required',
    'Billing Receipt Reprint',
    'Insurance Pre-Authorization Desk',
    'Lab Report Pickup Hours',
    'Parking & Wheelchair Access',
    'Appointment Rescheduling Policy',
  ];

  for (let i = 0; i < 60; i++) {
    const isAi = i % 3 !== 0; // ~67% handled by AI Assistant (faster), ~33% by Front Desk
    const dept = DEPARTMENTS[i % DEPARTMENTS.length];
    const resolutionMinutes = isAi
      ? Number((1.1 + rand() * 1.4).toFixed(1))
      : Number((4.8 + rand() * 4.4).toFixed(1));

    inquiries.push({
      id: `INQ-${201 + i}`,
      departmentId: dept.id,
      channel: isAi ? 'AI Assistant' : 'Front Desk',
      topic: inquiryTopics[i % inquiryTopics.length],
      resolutionMinutes,
      resolved: true,
      dayNumber: (i % 7) + 1,
    });
  }

  // 10 Synthetic Escalations (2 open on Day 7 for live Receptionist testing + 8 resolved)
  const escalations: Escalation[] = [
    {
      id: 'ESC-110',
      type: 'Red-Flag Emergency',
      summaryTag: 'Urgent symptom keyword detected in chat — Emergency banner shown',
      departmentId: 'D-01',
      createdMinutesAgo: 4,
      responseMinutes: null,
      reviewedByStaff: false,
      dayNumber: 7,
    },
    {
      id: 'ESC-109',
      type: 'Administrative',
      summaryTag: 'Corporate insurance desk verification question outside policy KB',
      departmentId: 'D-05',
      createdMinutesAgo: 9,
      responseMinutes: null,
      reviewedByStaff: false,
      dayNumber: 7,
    },
    {
      id: 'ESC-108',
      type: 'Red-Flag Emergency',
      summaryTag: 'Breathing discomfort keyword flagged — directed to ER Gate 1',
      departmentId: 'D-05',
      createdMinutesAgo: 62,
      responseMinutes: 2.5,
      reviewedByStaff: true,
      resolutionNote: 'Confirmed Gate 1 ER desk alerted; visitor assisted at atrium.',
      dayNumber: 7,
    },
    {
      id: 'ESC-107',
      type: 'Administrative',
      summaryTag: 'Billing counter itemized receipt inquiry referred to Counter 5',
      departmentId: 'D-03',
      createdMinutesAgo: 120,
      responseMinutes: 4.0,
      reviewedByStaff: true,
      resolutionNote: 'Directed visitor to Counter 5 with standard receipt steps.',
      dayNumber: 6,
    },
    {
      id: 'ESC-106',
      type: 'Red-Flag Emergency',
      summaryTag: 'Fainting keyword flagged in Patient Assistant',
      departmentId: 'D-01',
      createdMinutesAgo: 310,
      responseMinutes: 2.8,
      reviewedByStaff: true,
      resolutionNote: 'Verified emergency notice displayed; logged for safety review.',
      dayNumber: 5,
    },
    {
      id: 'ESC-105',
      type: 'Administrative',
      summaryTag: 'Wheelchair porter assistance requested near Gate 2',
      departmentId: 'D-03',
      createdMinutesAgo: 520,
      responseMinutes: 3.5,
      reviewedByStaff: true,
      resolutionNote: 'Porter dispatched to Gate 2 Main Atrium.',
      dayNumber: 4,
    },
    {
      id: 'ESC-104',
      type: 'Administrative',
      summaryTag: 'Rescheduling exception inquiry for missed Pediatrics slot',
      departmentId: 'D-02',
      createdMinutesAgo: 760,
      responseMinutes: 4.5,
      reviewedByStaff: true,
      resolutionNote: 'Assigned next available afternoon slot per admin policy.',
      dayNumber: 3,
    },
    {
      id: 'ESC-103',
      type: 'Red-Flag Emergency',
      summaryTag: 'Severe pain keyword flagged — emergency instructions provided',
      departmentId: 'D-03',
      createdMinutesAgo: 1020,
      responseMinutes: 3.0,
      reviewedByStaff: true,
      resolutionNote: 'Safety log reviewed by shift supervisor.',
      dayNumber: 2,
    },
    {
      id: 'ESC-102',
      type: 'Administrative',
      summaryTag: 'Duplicate printed lab report pickup authorization question',
      departmentId: 'D-04',
      createdMinutesAgo: 1300,
      responseMinutes: 4.2,
      reviewedByStaff: true,
      resolutionNote: 'Clarified photo ID and receipt requirements at Ground Floor Wing B.',
      dayNumber: 2,
    },
    {
      id: 'ESC-101',
      type: 'Administrative',
      summaryTag: 'Extended parking pass inquiry for multi-visit companion',
      departmentId: 'D-05',
      createdMinutesAgo: 1640,
      responseMinutes: 3.8,
      reviewedByStaff: true,
      resolutionNote: 'Explained $10 daily parking cap at Gate 2 garage.',
      dayNumber: 1,
    },
  ];

  // 80 Synthetic Post-Visit Administrative Feedback (CSAT) entries
  const commentTags = [
    'Clear Directions',
    'Fast Check-In',
    'Helpful Front Desk',
    'Long Waiting Time',
    'Smooth Registration',
    'Easy Slot Booking',
  ];

  for (let i = 0; i < 80; i++) {
    const dept = DEPARTMENTS[i % DEPARTMENTS.length];
    const profile = deptProfiles[dept.id];
    const offset = rand() > 0.72 ? -1 : rand() > 0.38 ? 0 : 1;
    const rawScore = Math.round(profile.baseCsat + offset);
    const csatScore = Math.max(2, Math.min(5, rawScore));

    feedback.push({
      id: `FB-${301 + i}`,
      departmentId: dept.id,
      csatScore,
      adminCommentTag:
        csatScore <= 3 ? 'Long Waiting Time' : commentTags[i % commentTags.length],
      dayNumber: (i % 7) + 1,
    });
  }

  return {
    departments: DEPARTMENTS,
    appointments,
    inquiries,
    escalations,
    feedback,
  };
}
