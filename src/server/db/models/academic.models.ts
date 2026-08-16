import { Schema, model, models, type Model, type Types } from 'mongoose';
import type { TaskKind, TaskPriority, TaskStatus } from '@/lib/types';

export type { TaskKind, TaskPriority, TaskStatus };

/* ============================== CLASS ============================== */

export interface IClass {
  _id: Types.ObjectId;
  code: string; // "CSE-3A"
  name: string; // "Computer Science — Year 3, Section A"
  department: string;
  academicYear: string; // "2025-2026"
  semester: number;
  advisorId?: Types.ObjectId | null; // class teacher
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const ClassSchema = new Schema<IClass>(
  {
    code: { type: String, required: true, unique: true, trim: true },
    name: { type: String, required: true, trim: true },
    department: { type: String, required: true, trim: true },
    academicYear: { type: String, required: true, trim: true },
    semester: { type: Number, required: true },
    advisorId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    isActive: { type: Boolean, default: true },
  },
  { collection: 'sca_classes', timestamps: true },
);

export const Class: Model<IClass> =
  (models.Class as Model<IClass>) ?? model<IClass>('Class', ClassSchema);

/* ============================= SUBJECT ============================= */

export interface ISubject {
  _id: Types.ObjectId;
  code: string; // "CS301"
  name: string; // "Operating Systems"
  credits: number;
  classId: Types.ObjectId;
  teacherId: Types.ObjectId;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const SubjectSchema = new Schema<ISubject>(
  {
    code: { type: String, required: true, trim: true },
    name: { type: String, required: true, trim: true },
    credits: { type: Number, default: 3 },
    classId: { type: Schema.Types.ObjectId, ref: 'Class', required: true },
    teacherId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    isActive: { type: Boolean, default: true },
  },
  { collection: 'sca_subjects', timestamps: true },
);

// The same subject code can exist for different classes (CS301 for 3A and 3B),
// but not twice within one class.
SubjectSchema.index({ classId: 1, code: 1 }, { unique: true });
SubjectSchema.index({ teacherId: 1 });

export const Subject: Model<ISubject> =
  (models.Subject as Model<ISubject>) ??
  model<ISubject>('Subject', SubjectSchema);

/* ========================= TIMETABLE SLOT ========================= */

/**
 * One scheduled period. A **free period is the absence of a row** for a given
 * (classId, dayOfWeek, periodIndex) — we never store "free" explicitly, so the
 * timetable and the planner can never disagree with each other.
 *
 * dayOfWeek follows JS `Date#getDay()`: 0 = Sunday … 6 = Saturday.
 */
export interface ITimetableSlot {
  _id: Types.ObjectId;
  classId: Types.ObjectId;
  subjectId: Types.ObjectId;
  teacherId: Types.ObjectId;
  dayOfWeek: number;
  periodIndex: number; // index into the institution period grid (see config/periods.ts)
  room?: string | null;
  createdAt: Date;
  updatedAt: Date;
}

const TimetableSlotSchema = new Schema<ITimetableSlot>(
  {
    classId: { type: Schema.Types.ObjectId, ref: 'Class', required: true },
    subjectId: { type: Schema.Types.ObjectId, ref: 'Subject', required: true },
    teacherId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    dayOfWeek: { type: Number, required: true, min: 0, max: 6 },
    periodIndex: { type: Number, required: true, min: 0 },
    room: { type: String, default: null, trim: true },
  },
  { collection: 'sca_timetable_slots', timestamps: true },
);

// A class can only be in one place at one time.
TimetableSlotSchema.index(
  { classId: 1, dayOfWeek: 1, periodIndex: 1 },
  { unique: true },
);
// Powers "what am I teaching today?" for teachers.
TimetableSlotSchema.index({ teacherId: 1, dayOfWeek: 1, periodIndex: 1 });

export const TimetableSlot: Model<ITimetableSlot> =
  (models.TimetableSlot as Model<ITimetableSlot>) ??
  model<ITimetableSlot>('TimetableSlot', TimetableSlotSchema);

/* ============================== TASK ============================== */

export interface ITask {
  _id: Types.ObjectId;
  studentId: Types.ObjectId;
  title: string;
  description?: string | null;
  subjectId?: Types.ObjectId | null;
  kind: TaskKind;
  dueDate?: Date | null;
  estimatedMinutes: number;
  priority: TaskPriority;
  status: TaskStatus;
  completedAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const TaskSchema = new Schema<ITask>(
  {
    studentId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    title: { type: String, required: true, trim: true },
    description: { type: String, default: null, trim: true },
    subjectId: { type: Schema.Types.ObjectId, ref: 'Subject', default: null },
    kind: { type: String, default: 'revision' },
    dueDate: { type: Date, default: null },
    estimatedMinutes: { type: Number, default: 30 },
    priority: { type: String, default: 'medium' },
    status: { type: String, default: 'open' },
    completedAt: { type: Date, default: null },
  },
  { collection: 'sca_tasks', timestamps: true },
);

TaskSchema.index({ studentId: 1, status: 1, dueDate: 1 });

export const Task: Model<ITask> =
  (models.Task as Model<ITask>) ?? model<ITask>('Task', TaskSchema);
