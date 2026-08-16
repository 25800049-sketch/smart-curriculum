import { Schema, model, models, type Model, type Types } from 'mongoose';

/**
 * A test a teacher has announced to one of their classes.
 *
 * `emailsSent` is a snapshot written once, right after the announcement fans
 * out — it is not kept in sync with the class roster afterward, the same way
 * `AttendanceSession.expectedCount` snapshots enrollment at open time rather
 * than tracking it live.
 */
export interface ITestAnnouncement {
  _id: Types.ObjectId;
  classId: Types.ObjectId;
  subjectId: Types.ObjectId;
  teacherId: Types.ObjectId;
  title: string;
  description?: string | null;
  testDate: Date;
  durationMinutes?: number | null;
  maxMarks?: number | null;
  emailsSent: number;
  createdAt: Date;
  updatedAt: Date;
}

const TestAnnouncementSchema = new Schema<ITestAnnouncement>(
  {
    classId: { type: Schema.Types.ObjectId, ref: 'Class', required: true },
    subjectId: { type: Schema.Types.ObjectId, ref: 'Subject', required: true },
    teacherId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    title: { type: String, required: true, trim: true },
    description: { type: String, trim: true, default: null },
    testDate: { type: Date, required: true },
    durationMinutes: { type: Number, default: null },
    maxMarks: { type: Number, default: null },
    emailsSent: { type: Number, default: 0 },
  },
  { collection: 'sca_test_announcements', timestamps: true },
);

// Powers "tests for my class" (student view).
TestAnnouncementSchema.index({ classId: 1, testDate: -1 });
// Powers "tests I've announced" (teacher view).
TestAnnouncementSchema.index({ teacherId: 1, createdAt: -1 });

export const TestAnnouncement: Model<ITestAnnouncement> =
  (models.TestAnnouncement as Model<ITestAnnouncement>) ??
  model<ITestAnnouncement>('TestAnnouncement', TestAnnouncementSchema);
