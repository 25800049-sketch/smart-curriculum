import { Schema, model, models, type Model, type Types } from 'mongoose';
import type {
  AttendanceMethod,
  AttendanceSessionStatus,
  AttendanceStatus,
} from '@/lib/types';

export type { AttendanceMethod, AttendanceSessionStatus, AttendanceStatus };

/* ====================== ATTENDANCE SESSION ====================== */

/**
 * A single live attendance-taking window opened by a teacher for one period.
 *
 * `qrSecret` is the HMAC key behind the rotating QR code. It is generated
 * server-side and **must never be serialized to a client** — every read path
 * that returns a session to the browser explicitly projects it away.
 */
export interface IAttendanceSession {
  _id: Types.ObjectId;
  classId: Types.ObjectId;
  subjectId: Types.ObjectId;
  teacherId: Types.ObjectId;
  /** Local calendar day, normalized to midnight, used for day-grained queries. */
  date: Date;
  periodIndex: number;
  status: AttendanceSessionStatus;
  qrSecret: string;
  /** Minutes after `openedAt` past which a scan counts as "late". */
  lateAfterMinutes: number;
  openedAt: Date;
  closedAt?: Date | null;
  /** Snapshot of enrolled students at open time — the denominator for this session. */
  expectedCount: number;
  createdAt: Date;
  updatedAt: Date;
}

const AttendanceSessionSchema = new Schema<IAttendanceSession>(
  {
    classId: { type: Schema.Types.ObjectId, ref: 'Class', required: true },
    subjectId: { type: Schema.Types.ObjectId, ref: 'Subject', required: true },
    teacherId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    date: { type: Date, required: true },
    periodIndex: { type: Number, required: true },
    status: { type: String, default: 'open' },
    qrSecret: { type: String, required: true, select: false },
    lateAfterMinutes: { type: Number, default: 10 },
    openedAt: { type: Date, default: () => new Date() },
    closedAt: { type: Date, default: null },
    expectedCount: { type: Number, default: 0 },
  },
  { collection: 'sca_attendance_sessions', timestamps: true },
);

// One attendance session per class-period-day: re-opening returns the existing one
// instead of splitting the record set in two.
AttendanceSessionSchema.index(
  { classId: 1, date: 1, periodIndex: 1 },
  { unique: true },
);
AttendanceSessionSchema.index({ teacherId: 1, date: -1 });
AttendanceSessionSchema.index({ status: 1 });

export const AttendanceSession: Model<IAttendanceSession> =
  (models.AttendanceSession as Model<IAttendanceSession>) ??
  model<IAttendanceSession>('AttendanceSession', AttendanceSessionSchema);

/* ====================== ATTENDANCE RECORD ====================== */

export interface IAttendanceRecord {
  _id: Types.ObjectId;
  sessionId: Types.ObjectId;
  studentId: Types.ObjectId;
  // Denormalized for analytics — lets us aggregate attendance % per subject
  // without a $lookup back to the session on every query.
  classId: Types.ObjectId;
  subjectId: Types.ObjectId;
  date: Date;
  status: AttendanceStatus;
  method: AttendanceMethod;
  markedAt: Date;
  markedBy?: Types.ObjectId | null; // set for manual overrides
  ipAddress?: string | null;
  createdAt: Date;
  updatedAt: Date;
}

const AttendanceRecordSchema = new Schema<IAttendanceRecord>(
  {
    sessionId: {
      type: Schema.Types.ObjectId,
      ref: 'AttendanceSession',
      required: true,
    },
    studentId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    classId: { type: Schema.Types.ObjectId, ref: 'Class', required: true },
    subjectId: { type: Schema.Types.ObjectId, ref: 'Subject', required: true },
    date: { type: Date, required: true },
    status: { type: String, required: true },
    method: { type: String, default: 'qr' },
    markedAt: { type: Date, default: () => new Date() },
    markedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    ipAddress: { type: String, default: null },
  },
  { collection: 'sca_attendance_records', timestamps: true },
);

/**
 * The load-bearing index of the whole QR design: a student can hold at most one
 * record per session. Re-scanning a valid QR is therefore an idempotent no-op
 * rather than a duplicate, which is what makes replay harmless.
 */
AttendanceRecordSchema.index({ sessionId: 1, studentId: 1 }, { unique: true });
AttendanceRecordSchema.index({ studentId: 1, date: -1 });
AttendanceRecordSchema.index({ studentId: 1, subjectId: 1 });
AttendanceRecordSchema.index({ classId: 1, date: -1 });

export const AttendanceRecord: Model<IAttendanceRecord> =
  (models.AttendanceRecord as Model<IAttendanceRecord>) ??
  model<IAttendanceRecord>('AttendanceRecord', AttendanceRecordSchema);
