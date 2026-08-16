/**
 * Seed the Smart Curriculum database with a complete demo institution.
 *
 *   npm run seed
 *
 * Destructive: every `sca_*` collection is dropped and rebuilt. The script is
 * fully deterministic — a fixed-seed PRNG replaces `Math.random()` — so two runs
 * produce byte-identical data. That matters for a demo: the attendance numbers
 * you rehearse with are the ones you present.
 */
import { loadEnvConfig } from '@next/env';
import mongoose, { Types } from 'mongoose';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';

loadEnvConfig(process.cwd());

import {
  Role,
  Permission,
  RolePermission,
  User,
  Session,
  PasswordToken,
  AuthAuditLog,
  Class,
  Subject,
  TimetableSlot,
  Task,
  AttendanceSession,
  AttendanceRecord,
  TestAnnouncement,
} from '../src/server/db/models';
import {
  PERMISSION_CATALOG,
  ROLE_GRANTS,
  ROLE_DEFINITIONS,
} from '../src/config/permissions';
import { PERIOD_GRID } from '../src/config/periods';
import {
  TEACHERS,
  STUDENT_NAMES_A,
  STUDENT_NAMES_B,
  SUBJECTS,
  TIMETABLE_A,
  TIMETABLE_B,
  TASK_TEMPLATES,
} from './seed-data';

/* ========================= deterministic RNG ========================= */

/**
 * mulberry32 — a tiny seeded PRNG. Using this instead of `Math.random()` means
 * the generated attendance history is reproducible across runs and machines.
 */
function makeRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const rng = makeRng(20260816);

/* ============================== helpers ============================== */

const WEEKS_OF_HISTORY = 3;

/** Midnight local time — the day-grain key used by attendance queries. */
function startOfDay(d: Date): Date {
  const copy = new Date(d);
  copy.setHours(0, 0, 0, 0);
  return copy;
}

function addDays(d: Date, days: number): Date {
  const copy = new Date(d);
  copy.setDate(copy.getDate() + days);
  return copy;
}

/** "HH:mm" on a given day, as a Date. */
function atTime(day: Date, hhmm: string): Date {
  const [h, m] = hhmm.split(':').map(Number);
  const copy = new Date(day);
  copy.setHours(h, m, 0, 0);
  return copy;
}

function log(step: string, detail = ''): void {
  console.log(`  ✓ ${step}${detail ? ` — ${detail}` : ''}`);
}

/** Bring every collection's indexes in line with the schemas, dropping stale ones. */
function syncAllIndexes(): Promise<unknown> {
  return Promise.all([
    Role.syncIndexes(),
    Permission.syncIndexes(),
    RolePermission.syncIndexes(),
    User.syncIndexes(),
    Session.syncIndexes(),
    PasswordToken.syncIndexes(),
    AuthAuditLog.syncIndexes(),
    Class.syncIndexes(),
    Subject.syncIndexes(),
    TimetableSlot.syncIndexes(),
    Task.syncIndexes(),
    AttendanceSession.syncIndexes(),
    AttendanceRecord.syncIndexes(),
    TestAnnouncement.syncIndexes(),
  ]);
}

/* ================================ seed ================================ */

async function seed(): Promise<void> {
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error('MONGODB_URI is not set — check .env.local');

  const password = process.env.SEED_DEFAULT_PASSWORD || 'Passw0rd!';
  const adminPassword = 'Admin@2026';

  console.log('\n📚 Smart Curriculum — database seed\n');

  await mongoose.connect(uri, {
    dbName: process.env.MONGODB_DB || 'smart_curriculum',
  });
  log('Connected', mongoose.connection.name);

  // ---- 1. Wipe -------------------------------------------------------
  await Promise.all([
    Role.deleteMany({}),
    Permission.deleteMany({}),
    RolePermission.deleteMany({}),
    User.deleteMany({}),
    Session.deleteMany({}),
    PasswordToken.deleteMany({}),
    AuthAuditLog.deleteMany({}),
    Class.deleteMany({}),
    Subject.deleteMany({}),
    TimetableSlot.deleteMany({}),
    Task.deleteMany({}),
    AttendanceSession.deleteMany({}),
    AttendanceRecord.deleteMany({}),
    TestAnnouncement.deleteMany({}),
  ]);
  log('Cleared existing sca_* collections');

  // ---- 1b. Sync indexes BEFORE inserting ------------------------------
  // Order matters: syncIndexes drops indexes that no longer match the schema.
  // Running it first means a stale index left by an earlier schema version
  // cannot reject the inserts below — and the unique constraint that makes QR
  // marking idempotent is in place before any data exists.
  await syncAllIndexes();
  log('Indexes synced');

  // ---- 2. Roles ------------------------------------------------------
  const roleDocs = await Role.insertMany(
    ROLE_DEFINITIONS.map((r) => ({ ...r, isSystem: true })),
  );
  const roleByCode = new Map(roleDocs.map((r) => [r.roleCode, r]));
  log('Roles', roleDocs.map((r) => r.roleCode).join(', '));

  // ---- 3. Permissions + grants ---------------------------------------
  const permissionDocs = await Permission.insertMany([...PERMISSION_CATALOG]);
  const permissionByCode = new Map(permissionDocs.map((p) => [p.code, p]));
  log('Permissions', `${permissionDocs.length} codes`);

  const grantRows = Object.entries(ROLE_GRANTS).flatMap(([roleCode, codes]) => {
    const role = roleByCode.get(roleCode as never);
    if (!role) return [];
    return codes.map((code) => {
      const permission = permissionByCode.get(code);
      if (!permission) throw new Error(`Unknown permission in grants: ${code}`);
      return { roleId: role._id, permissionId: permission._id };
    });
  });
  await RolePermission.insertMany(grantRows);
  log('Role grants', `${grantRows.length} rows`);

  // Hash once per credential — bcrypt is intentionally slow, and all teachers
  // and students share the configurable demo password.
  const passwordHash = await bcrypt.hash(password, 10);
  const adminPasswordHash = await bcrypt.hash(adminPassword, 10);

  // ---- 4. Admin ------------------------------------------------------
  const admin = await User.create({
    email: 'admin@gmail.com',
    passwordHash: adminPasswordHash,
    firstName: 'Admin',
    lastName: '',
    roleId: roleByCode.get('ADMIN')!._id,
    department: 'Administration',
    isActive: true,
  });
  log('Admin', admin.email);

  // ---- 5. Teachers ---------------------------------------------------
  const teacherDocs = await User.insertMany(
    TEACHERS.map((t) => ({
      ...t,
      passwordHash,
      roleId: roleByCode.get('TEACHER')!._id,
      isActive: true,
    })),
  );
  log('Teachers', `${teacherDocs.length} accounts`);

  // ---- 6. Classes ----------------------------------------------------
  const [classA, classB] = await Class.insertMany([
    {
      code: 'CSE-3A',
      name: 'Computer Science — Year 3, Section A',
      department: 'Computer Science',
      academicYear: '2025-2026',
      semester: 5,
      advisorId: teacherDocs[0]._id,
    },
    {
      code: 'CSE-3B',
      name: 'Computer Science — Year 3, Section B',
      department: 'Computer Science',
      academicYear: '2025-2026',
      semester: 5,
      advisorId: teacherDocs[1]._id,
    },
  ]);
  log('Classes', `${classA.code}, ${classB.code}`);

  // ---- 7. Students ---------------------------------------------------
  function studentRows(
    names: readonly (readonly [string, string])[],
    classId: Types.ObjectId,
    sectionTag: string,
  ) {
    return names.map(([firstName, lastName], i) => ({
      email: `${firstName}.${lastName}`.toLowerCase() + '@sca.edu',
      passwordHash,
      firstName,
      lastName,
      roleId: roleByCode.get('STUDENT')!._id,
      classId,
      rollNumber: `22${sectionTag}${String(i + 1).padStart(2, '0')}`,
      isActive: true,
    }));
  }

  const studentsA = await User.insertMany(
    studentRows(STUDENT_NAMES_A, classA._id, 'CS3A'),
  );
  const studentsB = await User.insertMany(
    studentRows(STUDENT_NAMES_B, classB._id, 'CS3B'),
  );
  log('Students', `${studentsA.length + studentsB.length} accounts`);

  // ---- 8. Subjects ---------------------------------------------------
  async function makeSubjects(classId: Types.ObjectId) {
    const docs = await Subject.insertMany(
      SUBJECTS.map((s) => ({
        code: s.code,
        name: s.name,
        credits: s.credits,
        classId,
        teacherId: teacherDocs[s.teacher]._id,
      })),
    );
    return new Map(docs.map((d) => [d.code, d]));
  }

  const subjectsA = await makeSubjects(classA._id);
  const subjectsB = await makeSubjects(classB._id);
  log('Subjects', `${subjectsA.size * 2} rows across both sections`);

  // ---- 9. Timetable ---------------------------------------------------
  // Only non-null cells become rows; the nulls ARE the free periods.
  function timetableRows(
    grid: readonly (string | null)[][],
    classId: Types.ObjectId,
    subjectMap: Map<string, { _id: Types.ObjectId; teacherId: Types.ObjectId }>,
  ) {
    const rows: Record<string, unknown>[] = [];
    grid.forEach((day, dayIdx) => {
      day.forEach((code, periodIndex) => {
        if (!code) return; // free period — deliberately no row
        const subject = subjectMap.get(code);
        if (!subject) throw new Error(`Unknown subject in timetable: ${code}`);
        rows.push({
          classId,
          subjectId: subject._id,
          teacherId: subject.teacherId,
          dayOfWeek: dayIdx + 1, // grid index 0 = Monday = getDay() 1
          periodIndex,
          room: `Block ${code.startsWith('MA') ? 'B' : 'A'}-${201 + periodIndex}`,
        });
      });
    });
    return rows;
  }

  const slotRows = [
    ...timetableRows(TIMETABLE_A, classA._id, subjectsA),
    ...timetableRows(TIMETABLE_B, classB._id, subjectsB),
  ];
  await TimetableSlot.insertMany(slotRows);

  const freeCells =
    TIMETABLE_A.flat().filter((c) => c === null).length +
    TIMETABLE_B.flat().filter((c) => c === null).length;
  log('Timetable', `${slotRows.length} scheduled slots, ${freeCells} free periods`);

  // ---- 10. Attendance history -----------------------------------------
  /**
   * Each student gets a fixed "reliability" — the probability they attend any
   * given period. Spreading these deliberately (rather than sampling uniformly)
   * guarantees the analytics dashboard has all three bands to show: strong
   * attenders, a middle mass, and a few genuinely at-risk students below 75%.
   */
  function reliabilityFor(index: number): number {
    if (index % 10 === 0) return 0.58; // at-risk
    if (index % 10 === 1) return 0.68; // borderline
    if (index % 5 === 0) return 0.8;
    if (index % 3 === 0) return 0.88;
    return 0.94;
  }

  const today = startOfDay(new Date());
  const sessionRows: Record<string, unknown>[] = [];
  const recordRows: Record<string, unknown>[] = [];

  const sections = [
    { klass: classA, grid: TIMETABLE_A, subjects: subjectsA, students: studentsA },
    { klass: classB, grid: TIMETABLE_B, subjects: subjectsB, students: studentsB },
  ];

  // Walk backwards over calendar days, skipping weekends, until we have
  // WEEKS_OF_HISTORY * 5 teaching days. Yesterday is the most recent — today is
  // left empty so the demo can open the first live session of the day.
  const teachingDays: Date[] = [];
  for (let back = 1; teachingDays.length < WEEKS_OF_HISTORY * 5; back++) {
    const day = addDays(today, -back);
    const dow = day.getDay();
    if (dow >= 1 && dow <= 5) teachingDays.push(day);
  }

  for (const day of teachingDays) {
    const dayIdx = day.getDay() - 1; // 0 = Monday

    for (const section of sections) {
      const row = section.grid[dayIdx];

      row.forEach((code, periodIndex) => {
        if (!code) return; // free period — no class, so no attendance

        const subject = section.subjects.get(code)!;
        const period = PERIOD_GRID[periodIndex];
        const openedAt = atTime(day, period.start);

        const sessionId = new Types.ObjectId();

        sessionRows.push({
          _id: sessionId,
          classId: section.klass._id,
          subjectId: subject._id,
          teacherId: subject.teacherId,
          date: day,
          periodIndex,
          status: 'closed',
          qrSecret: crypto.randomBytes(32).toString('hex'),
          lateAfterMinutes: 10,
          openedAt,
          closedAt: atTime(day, period.end),
          expectedCount: section.students.length,
        });

        section.students.forEach((student, studentIdx) => {
          const reliability = reliabilityFor(studentIdx);
          const roll = rng();

          let status: 'present' | 'late' | 'absent';
          if (roll < reliability - 0.08) status = 'present';
          else if (roll < reliability) status = 'late';
          else status = 'absent';

          // Absentees still get a row. Storing the absence explicitly means the
          // attendance denominator is a simple count of records, with no need to
          // reconstruct "who should have been there" at query time.
          recordRows.push({
            sessionId,
            studentId: student._id,
            classId: section.klass._id,
            subjectId: subject._id,
            date: day,
            status,
            method: 'qr',
            markedAt:
              status === 'absent'
                ? atTime(day, period.end)
                : new Date(
                    openedAt.getTime() +
                      (status === 'late' ? 11 : 2) * 60_000 +
                      Math.floor(rng() * 120_000),
                  ),
          });
        });
      });
    }
  }

  await AttendanceSession.insertMany(sessionRows);
  // Chunked: a single 15k-document insert can exceed Mongo's 16MB command limit.
  for (let i = 0; i < recordRows.length; i += 2000) {
    await AttendanceRecord.insertMany(recordRows.slice(i, i + 2000));
  }
  log(
    'Attendance history',
    `${sessionRows.length} sessions, ${recordRows.length} records over ${teachingDays.length} teaching days`,
  );

  // ---- 11. Study tasks -------------------------------------------------
  const taskRows = [...studentsA, ...studentsB].flatMap((student, idx) => {
    const subjectMap = idx < studentsA.length ? subjectsA : subjectsB;
    // Rotate the template list so students don't all share an identical planner.
    const count = 4 + (idx % 3);
    return Array.from({ length: count }, (_, k) => {
      const template = TASK_TEMPLATES[(idx + k) % TASK_TEMPLATES.length];
      return {
        studentId: student._id,
        title: template.title,
        subjectId: template.subjectCode
          ? subjectMap.get(template.subjectCode)?._id ?? null
          : null,
        kind: template.kind,
        estimatedMinutes: template.estimatedMinutes,
        priority: template.priority,
        status: 'open',
        dueDate: addDays(today, template.dueInDays),
      };
    });
  });
  await Task.insertMany(taskRows);
  log('Study tasks', `${taskRows.length} open tasks`);

  // ---- Summary ----------------------------------------------------------
  console.log('\n────────────────────────────────────────────');
  console.log('  Demo credentials:');
  console.log(`    Admin     admin@gmail.com   (${adminPassword})`);
  console.log(`    Others    ${password}\n`);
  console.log(`    Teacher   ${TEACHERS[0].email}   (${TEACHERS[0].firstName} ${TEACHERS[0].lastName})`);
  console.log(`    Teacher   ${TEACHERS[1].email}`);
  console.log(`    Student   ${studentsA[0].email}   (${studentsA[0].rollNumber}, CSE-3A) — at-risk, ~58%`);
  console.log(`    Student   ${studentsA[1].email}   (${studentsA[1].rollNumber}, CSE-3A) — borderline, ~68%`);
  console.log(`    Student   ${studentsA[2].email}   (${studentsA[2].rollNumber}, CSE-3A) — healthy, ~94%`);
  console.log(`    Student   ${studentsB[0].email}   (${studentsB[0].rollNumber}, CSE-3B) — at-risk, ~58%`);
  console.log('────────────────────────────────────────────\n');

  await mongoose.disconnect();
}

seed()
  .then(() => {
    console.log('✅ Seed complete.\n');
    process.exit(0);
  })
  .catch((err) => {
    console.error('\n❌ Seed failed:', err);
    process.exit(1);
  });
