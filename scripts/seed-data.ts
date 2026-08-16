/**
 * Static demo roster for the seed script.
 *
 * Kept in its own module so `seed.ts` reads as pure logic, and so the names can
 * be swapped for a real institution's roster without touching the seeding code.
 */

export interface TeacherSeed {
  firstName: string;
  lastName: string;
  email: string;
  department: string;
}

export const TEACHERS: readonly TeacherSeed[] = [
  {
    firstName: 'Priya',
    lastName: 'Raman',
    email: 'priya.raman@sca.edu',
    department: 'Computer Science',
  },
  {
    firstName: 'Arjun',
    lastName: 'Menon',
    email: 'arjun.menon@sca.edu',
    department: 'Computer Science',
  },
  {
    firstName: 'Fatima',
    lastName: 'Sheikh',
    email: 'fatima.sheikh@sca.edu',
    department: 'Computer Science',
  },
  {
    firstName: 'David',
    lastName: 'Okonkwo',
    email: 'david.okonkwo@sca.edu',
    department: 'Mathematics',
  },
  {
    firstName: 'Meera',
    lastName: 'Krishnan',
    email: 'meera.krishnan@sca.edu',
    department: 'Computer Science',
  },
] as const;

/** 20 names per section — enough that analytics and the live roster look real. */
export const STUDENT_NAMES_A: readonly [string, string][] = [
  ['Aarav', 'Sharma'],
  ['Diya', 'Nair'],
  ['Rohan', 'Gupta'],
  ['Ananya', 'Iyer'],
  ['Kabir', 'Singh'],
  ['Ishita', 'Reddy'],
  ['Vihaan', 'Patel'],
  ['Sara', 'Khan'],
  ['Advait', 'Joshi'],
  ['Meher', 'Kaur'],
  ['Nikhil', 'Verma'],
  ['Tanvi', 'Desai'],
  ['Aryan', 'Bose'],
  ['Riya', 'Chandra'],
  ['Dev', 'Malhotra'],
  ['Kavya', 'Pillai'],
  ['Ayaan', 'Qureshi'],
  ['Nisha', 'Rao'],
  ['Ved', 'Kulkarni'],
  ['Zoya', 'Ahmed'],
];

export const STUDENT_NAMES_B: readonly [string, string][] = [
  ['Aditi', 'Bhat'],
  ['Karan', 'Thakur'],
  ['Sneha', 'Mishra'],
  ['Yash', 'Agarwal'],
  ['Pooja', 'Shetty'],
  ['Imran', 'Ansari'],
  ['Lakshmi', 'Venkat'],
  ['Siddharth', 'Roy'],
  ['Naina', 'Kapoor'],
  ['Farhan', 'Siddiqui'],
  ['Divya', 'Menon'],
  ['Rahul', 'Dubey'],
  ['Anjali', 'Saxena'],
  ['Manav', 'Chopra'],
  ['Tara', 'Fernandes'],
  ['Om', 'Prakash'],
  ['Sanya', 'Bajaj'],
  ['Harsh', 'Trivedi'],
  ['Neha', 'Bansal'],
  ['Ritvik', 'Salunkhe'],
];

export interface SubjectSeed {
  code: string;
  name: string;
  credits: number;
  /** Index into TEACHERS. */
  teacher: number;
}

export const SUBJECTS: readonly SubjectSeed[] = [
  { code: 'CS301', name: 'Operating Systems', credits: 4, teacher: 0 },
  { code: 'CS302', name: 'Database Management Systems', credits: 4, teacher: 1 },
  { code: 'CS303', name: 'Computer Networks', credits: 3, teacher: 2 },
  { code: 'CS304', name: 'Software Engineering', credits: 3, teacher: 4 },
  { code: 'MA301', name: 'Discrete Mathematics', credits: 4, teacher: 3 },
] as const;

/**
 * Weekly timetable pattern, indexed `[dayOfWeek - 1][periodIndex]`.
 * A `null` cell is a **free period** — no row is written for it, which is
 * exactly how the planner detects gaps.
 *
 * The gaps are placed on purpose: every weekday has at least one, and Tuesday
 * has a double free period so the planner has a long slot to fill during a demo.
 */
export const TIMETABLE_A: readonly (string | null)[][] = [
  // Mon
  ['CS301', 'CS302', 'CS303', 'CS304', null, 'MA301', null, null],
  // Tue — periods 2 and 3 are a deliberate double gap (~1h40m)
  ['CS302', 'CS301', null, null, 'CS303', 'CS304', 'MA301', null],
  // Wed
  ['CS303', 'CS304', 'MA301', 'CS301', 'CS302', null, null, null],
  // Thu
  [null, 'MA301', 'CS301', 'CS302', 'CS304', 'CS303', null, null],
  // Fri
  ['CS304', 'CS303', 'CS302', null, 'CS301', 'MA301', null, null],
];

/** Section B runs the same subjects on a rotated grid, so the two never collide. */
export const TIMETABLE_B: readonly (string | null)[][] = [
  ['CS302', 'CS303', 'CS304', null, 'CS301', null, 'MA301', null],
  ['CS301', null, 'MA301', 'CS302', null, 'CS303', 'CS304', null],
  ['CS304', 'CS301', null, 'CS303', 'MA301', 'CS302', null, null],
  ['MA301', 'CS302', 'CS303', null, null, 'CS301', 'CS304', null],
  [null, 'CS304', 'CS301', 'MA301', 'CS302', null, 'CS303', null],
];

export interface TaskSeed {
  title: string;
  kind: 'assignment' | 'revision' | 'reading' | 'project' | 'exam-prep';
  subjectCode: string | null;
  estimatedMinutes: number;
  priority: 'low' | 'medium' | 'high';
  /** Days from today; negative means already overdue. */
  dueInDays: number;
}

export const TASK_TEMPLATES: readonly TaskSeed[] = [
  {
    title: 'Finish OS scheduling problem set',
    kind: 'assignment',
    subjectCode: 'CS301',
    estimatedMinutes: 45,
    priority: 'high',
    dueInDays: 1,
  },
  {
    title: 'Normalize the library schema to BCNF',
    kind: 'assignment',
    subjectCode: 'CS302',
    estimatedMinutes: 60,
    priority: 'high',
    dueInDays: 2,
  },
  {
    title: 'Revise TCP congestion control',
    kind: 'revision',
    subjectCode: 'CS303',
    estimatedMinutes: 30,
    priority: 'medium',
    dueInDays: 4,
  },
  {
    title: 'Read chapter 7 — Agile estimation',
    kind: 'reading',
    subjectCode: 'CS304',
    estimatedMinutes: 25,
    priority: 'low',
    dueInDays: 6,
  },
  {
    title: 'Graph theory practice problems',
    kind: 'exam-prep',
    subjectCode: 'MA301',
    estimatedMinutes: 50,
    priority: 'medium',
    dueInDays: 3,
  },
  {
    title: 'Mini-project: build a shell in C',
    kind: 'project',
    subjectCode: 'CS301',
    estimatedMinutes: 90,
    priority: 'medium',
    dueInDays: 10,
  },
  {
    title: 'Quick recap of deadlock conditions',
    kind: 'revision',
    subjectCode: 'CS301',
    estimatedMinutes: 15,
    priority: 'low',
    dueInDays: 2,
  },
  {
    title: 'Draft SRS document for team project',
    kind: 'assignment',
    subjectCode: 'CS304',
    estimatedMinutes: 75,
    priority: 'high',
    dueInDays: -1, // already overdue, so the planner has something urgent to surface
  },
];
