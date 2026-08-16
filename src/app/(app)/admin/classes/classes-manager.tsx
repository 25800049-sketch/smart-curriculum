'use client';

import { useState } from 'react';
import { MoreHorizontal, Plus } from 'lucide-react';
import { type ColumnDef } from '@tanstack/react-table';
import { api, ApiClientError } from '@/lib/api-client';
import { Button, Card, CardHeader, ErrorNote, Field, Input, Stat } from '@/components/ui';
import { DataTable } from '@/components/ui/data-table';
import { SelectField } from '@/components/ui/select-field';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';

interface ClassRow {
  id: string;
  code: string;
  name: string;
  department: string;
  academicYear: string;
  semester: number;
  studentCount: number;
  advisorName: string | null;
}

interface SubjectRow {
  id: string;
  code: string;
  name: string;
  credits: number;
  classId: string;
  classCode: string;
  teacherId: string;
  teacherName: string;
}

interface ClassDetail {
  id: string;
  code: string;
  name: string;
  department: string;
  academicYear: string;
  semester: number;
  studentCount: number;
  subjects: {
    id: string;
    code: string;
    name: string;
    credits: number;
    teacherId: string;
    teacherName: string;
  }[];
}

/**
 * Classes — the one table an admin sees by default.
 *
 * Subjects used to have their own permanent table on this page, but a subject
 * is only ever meaningful in the context of *some* class, so it now only
 * appears where that context is explicit: inside a class's own View and Edit
 * dialogs, reached from the row's overflow menu.
 */
export function ClassesManager({
  initialClasses,
  initialSubjects,
  teachers,
}: {
  initialClasses: ClassRow[];
  initialSubjects: SubjectRow[];
  teachers: { id: string; name: string }[];
}) {
  const [classes, setClasses] = useState(initialClasses);
  const [subjects, setSubjects] = useState(initialSubjects);
  const [addingClass, setAddingClass] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [viewing, setViewing] = useState<ClassRow | null>(null);
  const [editing, setEditing] = useState<ClassRow | null>(null);
  const [deleting, setDeleting] = useState<ClassRow | null>(null);

  async function reload() {
    try {
      const data = await api.get<{ classes: ClassRow[]; subjects: SubjectRow[] }>(
        '/api/admin/classes',
      );
      setClasses(data.classes);
      setSubjects(data.subjects);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Could not reload');
    }
  }

  const totalStudents = classes.reduce((sum, c) => sum + c.studentCount, 0);
  const avgClassSize = classes.length ? Math.round(totalStudents / classes.length) : 0;

  const columns: ColumnDef<ClassRow>[] = [
    {
      accessorKey: 'code',
      header: 'Code',
      cell: ({ row }) => (
        <span className="font-mono text-[12px] font-medium text-ink">
          {row.original.code}
        </span>
      ),
    },
    {
      accessorKey: 'name',
      header: 'Name',
      cell: ({ row }) => <span className="text-ink">{row.original.name}</span>,
    },
    {
      accessorKey: 'department',
      header: 'Department',
      cell: ({ row }) => (
        <span className="text-[13px] text-ink-2">{row.original.department}</span>
      ),
    },
    {
      accessorKey: 'academicYear',
      header: 'Year',
      cell: ({ row }) => (
        <span className="font-mono text-[12px]">{row.original.academicYear}</span>
      ),
    },
    {
      accessorKey: 'semester',
      header: 'Sem',
      cell: ({ row }) => <span className="font-mono text-[12px]">{row.original.semester}</span>,
    },
    {
      accessorKey: 'studentCount',
      header: 'Students',
      cell: ({ row }) => (
        <span className="font-mono text-[12px] tabular-nums">{row.original.studentCount}</span>
      ),
    },
    {
      id: 'options',
      header: '',
      enableSorting: false,
      cell: ({ row }) => (
        <DropdownMenu>
          <DropdownMenuTrigger
            aria-label={`Options for ${row.original.code}`}
            className="grid size-7 place-items-center rounded-sm text-ink-3 transition-colors hover:bg-rule-soft hover:text-ink"
          >
            <MoreHorizontal className="size-4" strokeWidth={1.75} />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onClick={() => setViewing(row.original)}>View</DropdownMenuItem>
            <DropdownMenuItem onClick={() => setEditing(row.original)}>Edit</DropdownMenuItem>
            <DropdownMenuItem
              variant="destructive"
              onClick={() => setDeleting(row.original)}
            >
              Delete
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      {error ? <ErrorNote>{error}</ErrorNote> : null}

      <Card>
        <div className="grid grid-cols-2 divide-y divide-rule sm:grid-cols-4 sm:divide-x sm:divide-y-0">
          <Stat label="Classes" value={`${classes.length}`} />
          <Stat label="Students" value={`${totalStudents}`} sub="Across all classes" />
          <Stat label="Subjects" value={`${subjects.length}`} />
          <Stat label="Avg. class size" value={`${avgClassSize}`} />
        </div>
      </Card>

      <Card>
        <CardHeader
          eyebrow="Cohorts"
          title="Classes"
          action={
            <Button size="sm" variant="secondary" onClick={() => setAddingClass((v) => !v)}>
              <Plus className="size-3.5" />
              Add class
            </Button>
          }
        />

        {addingClass ? (
          <AddClassForm
            onDone={() => {
              setAddingClass(false);
              reload();
            }}
            onCancel={() => setAddingClass(false)}
          />
        ) : null}

        <DataTable columns={columns} data={classes} getRowId={(c) => c.id} pageSize={10} />
      </Card>

      <ViewClassDialog classRow={viewing} onClose={() => setViewing(null)} />

      <EditClassDialog
        classRow={editing}
        allClasses={classes}
        allSubjects={subjects}
        teachers={teachers}
        onClose={() => setEditing(null)}
        onChanged={reload}
      />

      <DeleteClassDialog
        classRow={deleting}
        onClose={() => setDeleting(null)}
        onDeleted={() => {
          setDeleting(null);
          reload();
        }}
      />
    </div>
  );
}

/* ============================ VIEW DIALOG ============================ */

function ViewClassDialog({
  classRow,
  onClose,
}: {
  classRow: ClassRow | null;
  onClose: () => void;
}) {
  const [detail, setDetail] = useState<ClassDetail | null>(null);
  const [error, setError] = useState<string | null>(null);

  const open = classRow !== null;

  // Fetch fresh on open rather than reusing the row's cached fields — the
  // subject list is only available from this endpoint, and the row it was
  // opened from could be a render behind the latest edit.
  if (open && detail?.id !== classRow.id) {
    api
      .get<ClassDetail>(`/api/admin/classes/${classRow.id}`)
      .then(setDetail)
      .catch((err) =>
        setError(err instanceof ApiClientError ? err.message : 'Could not load'),
      );
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) {
          onClose();
          setDetail(null);
          setError(null);
        }
      }}
    >
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{classRow?.code}</DialogTitle>
          <DialogDescription>{classRow?.name}</DialogDescription>
        </DialogHeader>

        {error ? <ErrorNote>{error}</ErrorNote> : null}

        {!detail ? (
          <div className="space-y-2 py-2">
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-8 animate-pulse rounded-xs bg-rule-soft" />
            ))}
          </div>
        ) : (
          <div className="mt-1 space-y-4">
            <dl className="grid grid-cols-2 gap-x-4 gap-y-2 rounded-sm border border-rule px-3 py-3 sm:grid-cols-4">
              <DetailField label="Department" value={detail.department} />
              <DetailField label="Year" value={detail.academicYear} />
              <DetailField label="Semester" value={String(detail.semester)} />
              <DetailField label="Students" value={String(detail.studentCount)} />
            </dl>

            <div>
              <p className="eyebrow mb-2">
                Subjects · {detail.subjects.length}
              </p>
              {detail.subjects.length === 0 ? (
                <p className="text-[13px] text-ink-3">
                  No subjects assigned to this class yet.
                </p>
              ) : (
                <ul className="divide-y divide-rule-soft rounded-sm border border-rule">
                  {detail.subjects.map((s) => (
                    <li
                      key={s.id}
                      className="flex items-center justify-between gap-3 px-3 py-2.5"
                    >
                      <span className="min-w-0">
                        <span className="font-mono text-[11px] text-ink-3">{s.code}</span>
                        <span className="ml-2 text-[13px] text-ink">{s.name}</span>
                      </span>
                      <span className="shrink-0 text-[12px] text-ink-3">
                        {s.teacherName}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}

        <DialogFooter className="mt-2">
          <Button type="button" onClick={onClose}>
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function DetailField({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div className="eyebrow">{label}</div>
      <div className="mt-0.5 text-[13px] font-medium text-ink">{value}</div>
    </div>
  );
}

/* ============================ EDIT DIALOG ============================ */

type AddMode = 'none' | 'new' | 'copy';

function EditClassDialog({
  classRow,
  allClasses,
  allSubjects,
  teachers,
  onClose,
  onChanged,
}: {
  classRow: ClassRow | null;
  allClasses: ClassRow[];
  allSubjects: SubjectRow[];
  teachers: { id: string; name: string }[];
  onClose: () => void;
  onChanged: () => void;
}) {
  const [addMode, setAddMode] = useState<AddMode>('none');
  const [error, setError] = useState<string | null>(null);
  const [removing, setRemoving] = useState<SubjectRow | null>(null);

  const open = classRow !== null;
  const subjectsHere = classRow
    ? allSubjects.filter((s) => s.classId === classRow.id)
    : [];

  function reset() {
    setAddMode('none');
    setError(null);
    setRemoving(null);
  }

  return (
    <>
      <Dialog
        open={open}
        onOpenChange={(next) => {
          if (!next) {
            onClose();
            reset();
          }
        }}
      >
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Edit {classRow?.code}</DialogTitle>
            <DialogDescription>
              Add or remove subjects for this class.
            </DialogDescription>
          </DialogHeader>

          {error ? <ErrorNote>{error}</ErrorNote> : null}

          <div className="space-y-1">
            <p className="eyebrow mb-1.5">Subjects in this class</p>
            {subjectsHere.length === 0 ? (
              <p className="rounded-sm border border-dashed border-rule px-3 py-3 text-[13px] text-ink-3">
                None yet — add one below.
              </p>
            ) : (
              <ul className="divide-y divide-rule-soft rounded-sm border border-rule">
                {subjectsHere.map((s) => (
                  <li
                    key={s.id}
                    className="flex items-center justify-between gap-3 px-3 py-2"
                  >
                    <span className="min-w-0 truncate">
                      <span className="font-mono text-[11px] text-ink-3">{s.code}</span>
                      <span className="ml-2 text-[13px] text-ink">{s.name}</span>
                      <span className="ml-2 text-[12px] text-ink-3">— {s.teacherName}</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => setRemoving(s)}
                      className="shrink-0 text-[12px] text-ink-3 underline-offset-4 hover:text-live hover:underline"
                    >
                      Remove
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {addMode === 'none' ? (
            <div className="flex gap-2 border-t border-rule-soft pt-4">
              <Button size="sm" variant="secondary" onClick={() => setAddMode('new')}>
                <Plus className="size-3.5" />
                New subject
              </Button>
              <Button size="sm" variant="secondary" onClick={() => setAddMode('copy')}>
                Copy from another class
              </Button>
            </div>
          ) : addMode === 'new' ? (
            <NewSubjectPanel
              classId={classRow?.id ?? ''}
              teachers={teachers}
              onCancel={() => setAddMode('none')}
              onDone={() => {
                setAddMode('none');
                onChanged();
              }}
            />
          ) : (
            <CopySubjectPanel
              targetClassId={classRow?.id ?? ''}
              otherClasses={allClasses.filter((c) => c.id !== classRow?.id)}
              allSubjects={allSubjects}
              teachers={teachers}
              onCancel={() => setAddMode('none')}
              onDone={() => {
                setAddMode('none');
                onChanged();
              }}
            />
          )}

          <DialogFooter className="mt-3">
            <Button type="button" variant="ghost" onClick={onClose}>
              Done
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <RemoveSubjectDialog
        subject={removing}
        onClose={() => setRemoving(null)}
        onRemoved={() => {
          setRemoving(null);
          onChanged();
        }}
      />
    </>
  );
}

function NewSubjectPanel({
  classId,
  teachers,
  onCancel,
  onDone,
}: {
  classId: string;
  teachers: { id: string; name: string }[];
  onCancel: () => void;
  onDone: () => void;
}) {
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [credits, setCredits] = useState('3');
  const [teacherId, setTeacherId] = useState(teachers[0]?.id ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api.post('/api/admin/classes', {
        kind: 'subject',
        code,
        name,
        credits: Number(credits),
        classId,
        teacherId,
      });
      onDone();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Could not add');
      setBusy(false);
    }
  }

  if (teachers.length === 0) {
    return (
      <p className="border-t border-rule-soft pt-4 text-[13px] text-ink-3">
        Add a teacher first — every subject needs one.
      </p>
    );
  }

  return (
    <form onSubmit={submit} className="space-y-3 border-t border-rule-soft pt-4">
      {error ? <ErrorNote>{error}</ErrorNote> : null}

      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Code" hint="e.g. CS301">
          <Input required autoFocus value={code} onChange={(e) => setCode(e.target.value)} />
        </Field>
        <Field label="Subject name">
          <Input required value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Teacher">
          <SelectField
            value={teacherId}
            onValueChange={setTeacherId}
            options={teachers.map((t) => ({ value: t.id, label: t.name }))}
          />
        </Field>
        <Field label="Credits">
          <Input
            type="number"
            min={1}
            max={10}
            value={credits}
            onChange={(e) => setCredits(e.target.value)}
          />
        </Field>
      </div>

      <div className="flex gap-2">
        <Button type="submit" size="sm" loading={busy}>
          Add subject
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

/**
 * "Copy from another class" — reuses a subject already taught elsewhere.
 *
 * A `Subject` document belongs to exactly one class (its timetable slots and
 * attendance sessions are scoped that way), so the same subject taught to two
 * sections is genuinely two documents. This panel is what makes setting up
 * the second one fast: pick the class that already has it, pick the subject,
 * pick who teaches *this* section — code/name/credits carry over untyped.
 */
function CopySubjectPanel({
  targetClassId,
  otherClasses,
  allSubjects,
  teachers,
  onCancel,
  onDone,
}: {
  targetClassId: string;
  otherClasses: ClassRow[];
  allSubjects: SubjectRow[];
  teachers: { id: string; name: string }[];
  onCancel: () => void;
  onDone: () => void;
}) {
  const [sourceClassId, setSourceClassId] = useState(otherClasses[0]?.id ?? '');
  const sourceSubjects = allSubjects.filter((s) => s.classId === sourceClassId);

  const [sourceSubjectId, setSourceSubjectId] = useState(sourceSubjects[0]?.id ?? '');
  const [teacherId, setTeacherId] = useState(teachers[0]?.id ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function changeSourceClass(id: string) {
    setSourceClassId(id);
    const first = allSubjects.find((s) => s.classId === id);
    setSourceSubjectId(first?.id ?? '');
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!sourceSubjectId) {
      setError('That class has no subjects to copy.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await api.post('/api/admin/subjects/copy', {
        sourceSubjectId,
        targetClassId,
        teacherId,
      });
      onDone();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Could not copy');
      setBusy(false);
    }
  }

  if (otherClasses.length === 0) {
    return (
      <p className="border-t border-rule-soft pt-4 text-[13px] text-ink-3">
        There&apos;s no other class to copy a subject from yet.
      </p>
    );
  }

  return (
    <form onSubmit={submit} className="space-y-3 border-t border-rule-soft pt-4">
      {error ? <ErrorNote>{error}</ErrorNote> : null}

      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="From class">
          <SelectField
            value={sourceClassId}
            onValueChange={changeSourceClass}
            options={otherClasses.map((c) => ({ value: c.id, label: c.code }))}
          />
        </Field>
        <Field label="Subject">
          {sourceSubjects.length === 0 ? (
            <p className="flex h-10 items-center text-[13px] text-ink-3">
              No subjects in that class
            </p>
          ) : (
            <SelectField
              value={sourceSubjectId}
              onValueChange={setSourceSubjectId}
              options={sourceSubjects.map((s) => ({
                value: s.id,
                label: `${s.code} · ${s.name}`,
              }))}
            />
          )}
        </Field>
      </div>

      <Field label="Teacher for this class" hint="Can be a different teacher than the source class.">
        <SelectField
          value={teacherId}
          onValueChange={setTeacherId}
          options={teachers.map((t) => ({ value: t.id, label: t.name }))}
        />
      </Field>

      <div className="flex gap-2">
        <Button type="submit" size="sm" loading={busy} disabled={sourceSubjects.length === 0}>
          Copy subject
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

/* =========================== ADD CLASS FORM =========================== */

function AddClassForm({
  onDone,
  onCancel,
}: {
  onDone: () => void;
  onCancel: () => void;
}) {
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [department, setDepartment] = useState('');
  const [academicYear, setAcademicYear] = useState('2025-2026');
  const [semester, setSemester] = useState('5');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api.post('/api/admin/classes', {
        kind: 'class',
        code,
        name,
        department,
        academicYear,
        semester: Number(semester),
      });
      onDone();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Could not create');
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-3 border-b border-rule bg-paper px-5 py-4">
      {error ? <ErrorNote>{error}</ErrorNote> : null}

      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Code" hint="Short identifier, e.g. CSE-3A">
          <Input required value={code} onChange={(e) => setCode(e.target.value)} />
        </Field>
        <Field label="Name">
          <Input
            required
            placeholder="Computer Science — Year 3, Section A"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </Field>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="Department">
          <Input
            required
            value={department}
            onChange={(e) => setDepartment(e.target.value)}
          />
        </Field>
        <Field label="Academic year">
          <Input
            required
            value={academicYear}
            onChange={(e) => setAcademicYear(e.target.value)}
          />
        </Field>
        <Field label="Semester">
          <Input
            type="number"
            min={1}
            max={12}
            required
            value={semester}
            onChange={(e) => setSemester(e.target.value)}
          />
        </Field>
      </div>

      <div className="flex gap-2">
        <Button type="submit" size="sm" loading={busy}>
          Create class
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

/* ========================= DELETE CONFIRMATIONS ========================= */

function DeleteClassDialog({
  classRow,
  onClose,
  onDeleted,
}: {
  classRow: ClassRow | null;
  onClose: () => void;
  onDeleted: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function confirm() {
    if (!classRow) return;
    setBusy(true);
    setError(null);
    try {
      await api.delete(`/api/admin/classes/${classRow.id}`);
      onDeleted();
    } catch (err) {
      // Shown inline rather than closing — this is almost always the "still
      // has students/subjects" guard, and the admin needs to read it.
      setError(err instanceof ApiClientError ? err.message : 'Could not delete');
      setBusy(false);
    }
  }

  return (
    <AlertDialog
      open={classRow !== null}
      onOpenChange={(next) => {
        if (!next) {
          onClose();
          setError(null);
        }
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete {classRow?.code}?</AlertDialogTitle>
          <AlertDialogDescription>
            This can&apos;t be undone. It only succeeds if the class has no
            students and no subjects left.
          </AlertDialogDescription>
        </AlertDialogHeader>

        {error ? <ErrorNote>{error}</ErrorNote> : null}

        <AlertDialogFooter>
          <AlertDialogCancel disabled={busy}>Cancel</AlertDialogCancel>
          <AlertDialogAction
            onClick={(e) => {
              e.preventDefault();
              confirm();
            }}
            disabled={busy}
            className="bg-live text-white hover:bg-live/90"
          >
            {busy ? 'Deleting…' : 'Delete class'}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

function RemoveSubjectDialog({
  subject,
  onClose,
  onRemoved,
}: {
  subject: SubjectRow | null;
  onClose: () => void;
  onRemoved: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function confirm() {
    if (!subject) return;
    setBusy(true);
    setError(null);
    try {
      await api.delete(`/api/admin/subjects/${subject.id}`);
      onRemoved();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Could not remove');
      setBusy(false);
    }
  }

  return (
    <AlertDialog
      open={subject !== null}
      onOpenChange={(next) => {
        if (!next) {
          onClose();
          setError(null);
        }
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Remove {subject?.code}?</AlertDialogTitle>
          <AlertDialogDescription>
            Only works if it&apos;s not on the timetable and has no attendance
            history yet — otherwise there&apos;s real data attached to it.
          </AlertDialogDescription>
        </AlertDialogHeader>

        {error ? <ErrorNote>{error}</ErrorNote> : null}

        <AlertDialogFooter>
          <AlertDialogCancel disabled={busy}>Cancel</AlertDialogCancel>
          <AlertDialogAction
            onClick={(e) => {
              e.preventDefault();
              confirm();
            }}
            disabled={busy}
            className="bg-live text-white hover:bg-live/90"
          >
            {busy ? 'Removing…' : 'Remove subject'}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
