# Database schema

MongoDB (Atlas). Thirteen collections, all prefixed `sca_` so the app can share a
cluster with other databases without collision.

Defined with Mongoose in [`src/server/db/models/`](../src/server/db/models/).

```
        ┌──────────────┐         ┌───────────────────┐
        │  sca_roles   │────────<│ sca_role_perms    │>────┐
        └──────┬───────┘         └───────────────────┘     │
               │                                    ┌──────┴────────┐
               │                                    │ sca_perms     │
               │                                    └───────────────┘
        ┌──────┴───────┐
        │  sca_users   │──┐
        └──────┬───────┘  │  ┌── sca_sessions        (refresh tokens)
               │          ├──┼── sca_password_tokens (reset links)
               │          └──┴── sca_auth_audit_logs
      classId  │
        ┌──────┴───────┐
        │ sca_classes  │───────┬──────────────┐
        └──────────────┘       │              │
                        ┌──────┴──────┐  ┌────┴──────────────┐
                        │sca_subjects │──│sca_timetable_slots│
                        └──────┬──────┘  └───────────────────┘
                               │
                   ┌───────────┴──────────────┐
                   │ sca_attendance_sessions  │
                   └───────────┬──────────────┘
                               │
                   ┌───────────┴──────────────┐        ┌───────────┐
                   │ sca_attendance_records   │        │ sca_tasks │
                   └──────────────────────────┘        └───────────┘
```

---

## Authentication & RBAC

### `sca_roles`
| Field | Type | Notes |
|---|---|---|
| `roleCode` | string, **unique** | `ADMIN` · `TEACHER` · `STUDENT` |
| `roleName` | string | Display name |
| `isSystem` | boolean | Seeded roles |

### `sca_permissions`
| Field | Type | Notes |
|---|---|---|
| `code` | string, **unique** | Dot-delimited, e.g. `attendance.session.create` |
| `resource`, `action` | string | Split form of the code |
| `groupName` | string | Groups the permission matrix in the UI |

29 codes seeded. `*` exists as a real permission row and is what `ADMIN` holds.

### `sca_role_permissions`
Join table. **Unique on `{roleId, permissionId}`** — a permission is granted at
most once per role.

### `sca_users`
| Field | Type | Notes |
|---|---|---|
| `email` | string, **unique**, lowercased | The only login identifier |
| `passwordHash` | string | bcrypt, 10 rounds |
| `firstName`, `lastName` | string | |
| `roleId` | ObjectId → `sca_roles` | Drives every permission decision |
| `rollNumber` | string \| null | **Students only** |
| `classId` | ObjectId \| null → `sca_classes` | **Students only** |
| `department` | string \| null | Teachers and admins |
| `isActive`, `isDeleted` | boolean | Deactivate, never hard-delete |
| `failedLoginAttempts` | number | Lockout counter |
| `accountLockedUntil` | Date \| null | Set after 10 failures |
| `lastLoginAt`, `lastLoginIp`, `passwordChangedAt` | | |

**Indexes**
- `{roleId, isDeleted}`, `{classId, isDeleted}`
- `{rollNumber}` unique, **partial** on `{rollNumber: {$type: 'string'}}`

> Why partial and not sparse: a sparse index skips documents where the field is
> *absent*, but this schema defaults `rollNumber` to `null`, and an explicit null
> is a value. Every teacher would collide with every other teacher on `null`.
> The partial filter says exactly what we mean — roll numbers are unique among
> the people who have one.

### `sca_sessions`
One row per issued refresh token.

| Field | Type | Notes |
|---|---|---|
| `userId` | ObjectId → `sca_users` | |
| `refreshTokenHash` | string, **unique** | **SHA-256 only** — the token itself is never stored |
| `expiresAt` | Date | |
| `revokedAt` | Date \| null | |
| `revokeReason` | string \| null | `user_logout` · `token_rotated` · `password_changed` · `logout_all` · `session_limit_exceeded` |
| `ipAddress`, `userAgent` | string \| null | Shown on the settings page |

**Indexes** — `{userId, revokedAt}`; TTL on `{expiresAt}` at 30 days.

> The TTL lag is deliberate: revoked rows stay readable for a while so the audit
> trail isn't erased the moment a session ends.

### `sca_password_tokens`
Reset and activation links. Stores `tokenHash` (SHA-256), `type`, `expiresAt`,
`usedAt`. Indexed on `{tokenHash}` and `{userId, usedAt}`.

### `sca_auth_audit_logs`
`event`, `userId`, `ipAddress`, `userAgent`, `metadata`. Indexed on
`{userId, createdAt:-1}` and `{event, createdAt:-1}`.

---

## Academic structure

### `sca_classes`
`code` (unique, e.g. `CSE-3A`), `name`, `department`, `academicYear`,
`semester`, `advisorId`, `isActive`.

### `sca_subjects`
`code`, `name`, `credits`, `classId`, `teacherId`, `isActive`.

**Indexes** — `{classId, code}` unique, `{teacherId}`.

> Unique per *class*, not globally: `CS301` can legitimately exist for both
> section A and section B, taught by different people.

### `sca_timetable_slots`
| Field | Type | Notes |
|---|---|---|
| `classId`, `subjectId`, `teacherId` | ObjectId | `teacherId` is derived from the subject, never sent by a client |
| `dayOfWeek` | 0–6 | JS `Date#getDay()`; 0 = Sunday |
| `periodIndex` | number | Index into the grid in `src/config/periods.ts` |
| `room` | string \| null | |

**Indexes** — `{classId, dayOfWeek, periodIndex}` unique (a class can only be in
one place at a time); `{teacherId, dayOfWeek, periodIndex}`.

> **A free period is the absence of a row.** Nothing is stored for a gap. This is
> the single most important schema decision in the project: it means the
> timetable and the planner can never disagree, and clearing a cell in the admin
> editor *is* how a free period gets created.
>
> Teacher clashes span classes, so no index can catch them — they're checked in
> `upsertSlot()`.

---

## Attendance

### `sca_attendance_sessions`
| Field | Type | Notes |
|---|---|---|
| `classId`, `subjectId`, `teacherId` | ObjectId | |
| `date` | Date | Normalized to local midnight — the day-grain query key |
| `periodIndex` | number | |
| `status` | `open` \| `closed` | |
| `qrSecret` | string, **`select: false`** | HMAC key for the rotating QR |
| `lateAfterMinutes` | number | Default 10 |
| `openedAt`, `closedAt` | Date | |
| `expectedCount` | number | Enrolment snapshot at open time |

**Indexes** — `{classId, date, periodIndex}` unique; `{teacherId, date:-1}`;
`{status}`.

> `qrSecret` is `select: false`, so it must be requested explicitly. A read path
> that forgets to project it away *cannot* leak it — the default is safe.
>
> The unique index makes re-opening idempotent: a teacher who reloads the page or
> opens the session on a second device gets the same session back, rather than a
> second one that would split the roster and corrupt the day's numbers.

### `sca_attendance_records`
| Field | Type | Notes |
|---|---|---|
| `sessionId`, `studentId` | ObjectId | |
| `classId`, `subjectId`, `date` | | **Denormalized** from the session |
| `status` | `present` \| `late` \| `absent` \| `excused` | |
| `method` | `qr` \| `manual` | |
| `markedAt` | Date | |
| `markedBy` | ObjectId \| null | Set on manual overrides — an override is always attributable |
| `ipAddress` | string \| null | |

**Indexes**
- **`{sessionId, studentId}` unique** ← the load-bearing one
- `{studentId, date:-1}`, `{studentId, subjectId}`, `{classId, date:-1}`

> The unique index is what makes the whole QR design safe: a student can hold at
> most one record per session, so re-scanning a still-valid code is an idempotent
> no-op rather than a duplicate. Replay gains an attacker nothing.
>
> `classId`/`subjectId`/`date` are denormalized so analytics can aggregate
> per-subject attendance without a `$lookup` back to the session on every query.
>
> Absentees get an **explicit row** when a session closes. Storing the absence
> means every later query is a straight count, with no need to reconstruct who
> was expected from the timetable at read time.

### `sca_tasks`
`studentId`, `title`, `description`, `subjectId`, `kind`, `dueDate`,
`estimatedMinutes`, `priority`, `status`, `completedAt`.

**Index** — `{studentId, status, dueDate}`.

Feeds the planner. `estimatedMinutes` is what the fit calculation matches against
a gap's length.

---

## Seeded volumes

`npm run seed` produces:

| Collection | Rows |
|---|---|
| roles / permissions / grants | 3 / 29 / 23 |
| users | 46 (1 admin, 5 teachers, 40 students) |
| classes / subjects | 2 / 10 |
| timetable slots | 50 scheduled, **30 free periods** |
| attendance sessions | 150 across 15 teaching days |
| attendance records | 3,000 |
| tasks | 199 |

Attendance is spread deliberately so the analytics dashboard has all three bands
to show: **8 of 40 students below 75%**, ranging from 57% to 100%.
