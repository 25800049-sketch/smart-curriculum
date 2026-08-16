'use client';

import { useState } from 'react';
import { Check, Pencil, Plus, Search } from 'lucide-react';
import { type ColumnDef } from '@tanstack/react-table';
import { api, ApiClientError } from '@/lib/api-client';
import {
  Badge,
  Button,
  EmptyState,
  ErrorNote,
  Field,
  Input,
} from '@/components/ui';
import { DataTable } from '@/components/ui/data-table';
import { SelectField } from '@/components/ui/select-field';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import type { RoleCode } from '@/lib/types';

interface Person {
  id: string;
  name: string;
  email: string;
  roleCode: RoleCode;
  roleName: string;
  rollNumber: string | null;
  classCode: string | null;
  department: string | null;
  isActive: boolean;
}

interface CreatePersonResult {
  id: string;
  emailSent: boolean;
  rollNumber?: string;
  devSetPasswordLink?: string;
}

const ROLE_FILTER_OPTIONS = [
  { value: '', label: 'All roles' },
  { value: 'STUDENT', label: 'Students' },
  { value: 'TEACHER', label: 'Teachers' },
];

/**
 * Account management.
 *
 * Filtering happens client-side over an already-loaded list. That is the right
 * call at institution scale (hundreds, not millions): it makes search instant
 * with no request per keystroke. The server route accepts the same filters for
 * when a list outgrows this.
 */
export function PeopleManager({
  initialPeople,
  classes,
}: {
  initialPeople: Person[];
  classes: { id: string; code: string }[];
}) {
  const [people, setPeople] = useState(initialPeople);
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<'' | RoleCode>('');
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Person | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function reload() {
    try {
      setPeople(await api.get<Person[]>('/api/admin/people'));
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Could not reload');
    }
  }

  async function toggleActive(person: Person) {
    const next = !person.isActive;
    setPeople((prev) =>
      prev.map((p) => (p.id === person.id ? { ...p, isActive: next } : p)),
    );
    try {
      await api.patch('/api/admin/people', { userId: person.id, isActive: next });
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Could not update');
      reload();
    }
  }

  const needle = search.trim().toLowerCase();
  const visible = people.filter((p) => {
    // Administrator profiles are intentionally not exposed in this screen.
    if (p.roleCode === 'ADMIN') return false;
    if (roleFilter && p.roleCode !== roleFilter) return false;
    if (!needle) return true;
    return (
      p.name.toLowerCase().includes(needle) ||
      p.email.toLowerCase().includes(needle) ||
      (p.rollNumber ?? '').toLowerCase().includes(needle)
    );
  });

  const columns: ColumnDef<Person>[] = [
    {
      accessorKey: 'rollNumber',
      header: 'Roll',
      cell: ({ row }) => (
        <span className="font-mono text-[12px] text-ink-3">
          {row.original.rollNumber ?? '—'}
        </span>
      ),
    },
    {
      accessorKey: 'name',
      header: 'Name',
      cell: ({ row }) => (
        <span className="font-medium text-ink">{row.original.name}</span>
      ),
    },
    {
      accessorKey: 'email',
      header: 'Email',
      cell: ({ row }) => (
        <span className="font-mono text-[12px] text-ink-2">{row.original.email}</span>
      ),
    },
    {
      accessorKey: 'roleCode',
      header: 'Role',
      cell: ({ row }) => (
        <Badge tone={row.original.roleCode === 'ADMIN' ? 'warn' : 'neutral'}>
          {row.original.roleCode}
        </Badge>
      ),
    },
    {
      id: 'classOrDept',
      accessorFn: (row) => row.classCode ?? row.department ?? '',
      header: 'Class / dept',
      cell: ({ row }) => (
        <span className="text-[13px] text-ink-2">
          {row.original.classCode ?? row.original.department ?? '—'}
        </span>
      ),
    },
    {
      accessorKey: 'isActive',
      header: 'Status',
      cell: ({ row }) => (
        <button
          type="button"
          onClick={() => toggleActive(row.original)}
          className="text-[13px] underline-offset-4 hover:underline"
        >
          {row.original.isActive ? (
            <span className="text-good">Active</span>
          ) : (
            <span className="text-ink-4">Deactivated</span>
          )}
        </button>
      ),
    },
    {
      id: 'options',
      header: 'Options',
      enableSorting: false,
      cell: ({ row }) => (
        <button
          type="button"
          onClick={() => setEditing(row.original)}
          className="grid size-7 place-items-center rounded-sm text-ink-3 transition-colors hover:bg-rule-soft hover:text-ink"
          aria-label={`Edit ${row.original.name}`}
          title="Edit profile"
        >
          <Pencil className="size-3.5" />
        </button>
      ),
    },
  ];

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2 border-b border-rule px-5 py-3">
        <div className="relative min-w-48 flex-1">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-ink-4" />
          <Input
            className="pl-8"
            placeholder="Search name, email, or roll number"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        <SelectField
          className="w-40"
          aria-label="Filter by role"
          value={roleFilter}
          onValueChange={(v) => setRoleFilter(v as '' | RoleCode)}
          options={ROLE_FILTER_OPTIONS}
        />

        <Button size="sm" onClick={() => setDialogOpen(true)}>
          <Plus className="size-3.5" />
          Add person
        </Button>
      </div>

      {error ? (
        <div className="px-5 py-3">
          <ErrorNote>{error}</ErrorNote>
        </div>
      ) : null}

      {visible.length === 0 ? (
        <EmptyState
          title="No matches"
          body="Nobody matches that search. Try a different name, email, or roll number."
        />
      ) : (
        <DataTable columns={columns} data={visible} getRowId={(p) => p.id} pageSize={15} />
      )}

      <AddPersonDialog
        open={dialogOpen}
        classes={classes}
        onOpenChange={setDialogOpen}
        onDone={() => {
          setDialogOpen(false);
          reload();
        }}
      />
      {editing ? (
        <EditPersonDialog
          key={editing.id}
          person={editing}
          classes={classes}
          onOpenChange={(open) => {
            if (!open) setEditing(null);
          }}
          onDone={() => {
            setEditing(null);
            reload();
          }}
        />
      ) : null}
    </div>
  );
}

function EditPersonDialog({
  person,
  classes,
  onOpenChange,
  onDone,
}: {
  person: Person;
  classes: { id: string; code: string }[];
  onOpenChange: (open: boolean) => void;
  onDone: () => void;
}) {
  const [firstName, setFirstName] = useState(person.name.split(' ')[0] ?? '');
  const [lastName, setLastName] = useState(person.name.split(' ').slice(1).join(' '));
  const [email, setEmail] = useState(person.email);
  const [classId, setClassId] = useState(
    classes.find((c) => c.code === (person.classCode ?? person.department))?.id ?? '',
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const isStudent = person.roleCode === 'STUDENT';

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api.patch('/api/admin/people', {
        userId: person.id,
        firstName,
        lastName,
        email,
        classId: classId || null,
      });
      onDone();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Could not update profile');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <form onSubmit={submit}>
          <DialogHeader>
            <DialogTitle>Edit profile</DialogTitle>
            <DialogDescription>
              Update this {person.roleCode.toLowerCase()} account&apos;s details.
            </DialogDescription>
          </DialogHeader>

          <div className="mt-4 space-y-3">
            {error ? <ErrorNote>{error}</ErrorNote> : null}
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="First name">
                <Input required value={firstName} onChange={(e) => setFirstName(e.target.value)} />
              </Field>
              <Field label="Last name">
                <Input value={lastName} onChange={(e) => setLastName(e.target.value)} />
              </Field>
            </div>
            <Field label="Email">
              <Input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </Field>
            <Field label="Class" hint={isStudent ? 'Changing class does not change the assigned roll number.' : undefined}>
              <SelectField
                value={classId}
                onValueChange={setClassId}
                options={[
                  { value: '', label: isStudent ? 'Select class' : 'No class selected' },
                  ...classes.map((c) => ({ value: c.id, label: c.code })),
                ]}
              />
            </Field>
          </div>

          <DialogFooter className="mt-5">
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={busy}>Save changes</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/**
 * Adding a person is a focused, single-purpose task with no reason to stay
 * visible alongside the table it's about to change — a modal is the right
 * container for that, rather than an inline panel competing for the same
 * screen as the list it populates.
 *
 * There is no password field. The account is created with a random, never-
 * disclosed password hash and an invite email is sent instead — the new
 * person sets their own password from that link, which is strictly more
 * secure than an admin choosing (and thereby learning) it for them. If SMTP
 * isn't configured, the same link is shown here so the account isn't left
 * stranded with no way in.
 */
function AddPersonDialog({
  open,
  onOpenChange,
  classes,
  onDone,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  classes: { id: string; code: string }[];
  onDone: () => void;
}) {
  const [roleCode, setRoleCode] = useState<RoleCode>('STUDENT');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [classId, setClassId] = useState(classes[0]?.id ?? '');
  const [department, setDepartment] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<CreatePersonResult | null>(null);

  const isStudent = roleCode === 'STUDENT';
  const isAdmin = roleCode === 'ADMIN';
  const departmentOptions = [
    { value: '', label: 'Select class' },
    ...classes.map((c) => ({ value: c.code, label: c.code })),
  ];

  function reset() {
    setRoleCode('STUDENT');
    setFirstName('');
    setLastName('');
    setEmail('');
    setClassId(classes[0]?.id ?? '');
    setDepartment('');
    setError(null);
    setResult(null);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const data = await api.post<CreatePersonResult>('/api/admin/people', {
        firstName,
        lastName,
        email,
        roleCode,
        classId: isStudent ? classId : null,
        department: isStudent ? null : department || null,
      });
      // Stay open on success: the dev fallback link (when SMTP isn't
      // configured) is one-time information the admin needs to copy — closing
      // immediately the way the old flow did would lose it.
      setResult(data);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Could not add');
    } finally {
      setBusy(false);
    }
  }

  function finish() {
    reset();
    onDone();
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        onOpenChange(next);
        if (!next) reset();
      }}
    >
      <DialogContent className="sm:max-w-lg">
        {result ? (
          <AddPersonResult
            emailSent={result.emailSent}
            devLink={result.devSetPasswordLink}
            rollNumber={result.rollNumber}
            onAddAnother={reset}
            onDone={finish}
          />
        ) : (
          <form onSubmit={submit}>
            <DialogHeader>
              <DialogTitle>Add a person</DialogTitle>
              <DialogDescription>
                They&apos;ll get an email to set their own password — there&apos;s
                nothing to hand them here.
              </DialogDescription>
            </DialogHeader>

            <div className="mt-4 space-y-3">
              {error ? <ErrorNote>{error}</ErrorNote> : null}

              <div className="grid gap-3 sm:grid-cols-3">
                <Field label="Role">
                  <SelectField
                    value={roleCode}
                    onValueChange={(v) => setRoleCode(v as RoleCode)}
                    options={[
                      { value: 'STUDENT', label: 'Student' },
                      { value: 'TEACHER', label: 'Teacher' },
                      { value: 'ADMIN', label: 'Administrator' },
                    ]}
                  />
                </Field>

                <Field label="First name">
                  <Input
                    required
                    autoFocus
                    value={firstName}
                    onChange={(e) => setFirstName(e.target.value)}
                  />
                </Field>

                <Field label="Last name">
                  <Input value={lastName} onChange={(e) => setLastName(e.target.value)} />
                </Field>
              </div>

              <Field label="Email" hint="The invite to set a password goes here.">
                <Input
                  type="email"
                  required
                  placeholder="name@sca.edu"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </Field>

              {isStudent ? (
                <Field
                  label="Class"
                  hint="The roll number is generated automatically from this class and its academic year."
                >
                  <SelectField
                    value={classId}
                    onValueChange={setClassId}
                    options={classes.map((c) => ({ value: c.id, label: c.code }))}
                  />
                </Field>
              ) : isAdmin ? (
                <Field label="Department / class">
                  <SelectField
                    value={department}
                    onValueChange={setDepartment}
                    options={departmentOptions}
                    placeholder="Select class"
                  />
                </Field>
              ) : (
                <Field label="Class">
                  <SelectField
                    value={department}
                    onValueChange={setDepartment}
                    options={departmentOptions}
                    placeholder="Select class"
                  />
                </Field>
              )}
            </div>

            <DialogFooter className="mt-5">
              <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
                Cancel
              </Button>
              <Button type="submit" loading={busy}>
                Add person
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}

function AddPersonResult({
  emailSent,
  devLink,
  rollNumber,
  onAddAnother,
  onDone,
}: {
  emailSent: boolean;
  devLink?: string;
  rollNumber?: string;
  onAddAnother: () => void;
  onDone: () => void;
}) {
  return (
    <div>
      <DialogHeader>
        <DialogTitle className="flex items-center gap-2">
          <span className="grid size-5 place-items-center rounded-full bg-good-wash text-good">
            <Check className="size-3" strokeWidth={3} />
          </span>
          Account created
        </DialogTitle>
        <DialogDescription>
          {emailSent
            ? "An invite email is on its way — they'll set their own password from the link inside."
            : "SMTP isn't configured, so no email went out. Share this link with them directly — it works the same way and expires in 48 hours."}
        </DialogDescription>
      </DialogHeader>

      {!emailSent && devLink ? (
        <div className="mt-4 rounded-sm border border-dashed border-rule bg-paper px-3 py-3">
          <p className="eyebrow">Set-password link</p>
          <p className="mt-1.5 break-all font-mono text-[12px] text-brand-deep">
            {devLink}
          </p>
        </div>
      ) : null}

      {rollNumber ? (
        <p className="mt-3 text-sm text-ink-2">
          Generated roll number: <span className="font-mono font-medium text-ink">{rollNumber}</span>
        </p>
      ) : null}

      <DialogFooter className="mt-5">
        <Button type="button" variant="ghost" onClick={onAddAnother}>
          Add another
        </Button>
        <Button type="button" onClick={onDone}>
          Done
        </Button>
      </DialogFooter>
    </div>
  );
}
