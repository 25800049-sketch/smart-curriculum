'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Check, Plus, Trash2 } from 'lucide-react';
import { api, ApiClientError } from '@/lib/api-client';
import {
  Badge,
  Button,
  Card,
  CardHeader,
  EmptyState,
  ErrorNote,
  Input,
} from '@/components/ui';
import { SelectField } from '@/components/ui/select-field';
import { cn, formatDuration, formatDueDate } from '@/lib/utils';

interface TaskRow {
  id: string;
  title: string;
  kind: string;
  subjectCode: string | null;
  dueDate: string | null;
  estimatedMinutes: number;
  priority: 'low' | 'medium' | 'high';
  status: 'open' | 'done';
}

interface SubjectOption {
  subjectId: string;
  subjectCode: string;
  subjectName: string;
}

/**
 * The student's task backlog — the raw material the planner ranks.
 *
 * Tasks and subjects arrive as **props from the server component**, not from a
 * fetch on mount. That removes the loading flash entirely (the list is in the
 * first HTML), removes a client round trip, and means this component holds no
 * effect at all.
 *
 * Completing or adding a task calls `router.refresh()`, which re-runs the server
 * components on this route. That is what makes the gap suggestions above update
 * in the same interaction: the plan is computed server-side per request, so a
 * changed task list produces a changed plan without duplicating the scoring
 * rules on the client.
 */
export function TaskList({
  initialTasks,
  subjects,
}: {
  initialTasks: TaskRow[];
  subjects: SubjectOption[];
}) {
  const router = useRouter();
  const [tasks, setTasks] = useState<TaskRow[]>(initialTasks);
  const [error, setError] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);

  /** Re-sync from the API after a failed optimistic update. */
  async function load() {
    try {
      setTasks(await api.get<TaskRow[]>('/api/tasks'));
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Could not load tasks');
    }
  }

  async function toggle(task: TaskRow) {
    const next = task.status === 'done' ? 'open' : 'done';
    setTasks((prev) => prev.map((t) => (t.id === task.id ? { ...t, status: next } : t)));
    try {
      await api.patch(`/api/tasks/${task.id}`, { status: next });
      router.refresh(); // re-rank the gaps above
    } catch {
      load(); // restore the truth
    }
  }

  async function remove(taskId: string) {
    setTasks((prev) => prev.filter((t) => t.id !== taskId));
    try {
      await api.delete(`/api/tasks/${taskId}`);
      router.refresh();
    } catch {
      load();
    }
  }

  const open = tasks.filter((t) => t.status === 'open');
  const done = tasks.filter((t) => t.status === 'done');

  return (
    <Card>
      <CardHeader
        eyebrow="What you're carrying"
        title={`Tasks — ${open.length} open`}
        action={
          <Button size="sm" variant="secondary" onClick={() => setAdding((v) => !v)}>
            <Plus className="size-3.5" />
            Add
          </Button>
        }
      />

      {adding ? (
        <AddTaskForm
          subjects={subjects}
          onDone={() => {
            setAdding(false);
            load();
            router.refresh();
          }}
          onCancel={() => setAdding(false)}
        />
      ) : null}

      {error ? (
        <div className="px-5 py-4">
          <ErrorNote>{error}</ErrorNote>
        </div>
      ) : null}

      {open.length === 0 && done.length === 0 ? (
        <EmptyState
          title="Nothing on your list"
          body="Add an assignment or a revision topic, and it'll be scheduled into your free periods automatically."
          action={
            <Button size="sm" onClick={() => setAdding(true)}>
              Add your first task
            </Button>
          }
        />
      ) : (
        <ul className="divide-y divide-rule-soft">
          {[...open, ...done].map((task) => (
            <li key={task.id} className="flex items-start gap-3 px-5 py-3">
              <button
                type="button"
                onClick={() => toggle(task)}
                aria-label={
                  task.status === 'done' ? `Reopen ${task.title}` : `Complete ${task.title}`
                }
                className={cn(
                  'mt-0.5 grid size-[18px] shrink-0 place-items-center rounded-xs border transition-colors',
                  task.status === 'done'
                    ? 'border-good bg-good text-white'
                    : 'border-rule hover:border-ink-3',
                )}
              >
                {task.status === 'done' ? (
                  <Check className="size-3" strokeWidth={3} />
                ) : null}
              </button>

              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                  <span
                    className={cn(
                      'text-sm',
                      task.status === 'done'
                        ? 'text-ink-4 line-through'
                        : 'font-medium text-ink',
                    )}
                  >
                    {task.title}
                  </span>
                  {task.subjectCode ? (
                    <span className="font-mono text-[11px] text-ink-3">
                      {task.subjectCode}
                    </span>
                  ) : null}
                  {task.priority === 'high' && task.status === 'open' ? (
                    <Badge tone="warn">high</Badge>
                  ) : null}
                </div>

                {task.status === 'open' ? (
                  <div className="mt-0.5 flex flex-wrap gap-x-3">
                    <span className="font-mono text-[11px] text-ink-4">
                      {formatDuration(task.estimatedMinutes)}
                    </span>
                    <span
                      className={cn(
                        'font-mono text-[11px]',
                        task.dueDate && new Date(task.dueDate) < new Date()
                          ? 'text-live'
                          : 'text-ink-4',
                      )}
                    >
                      {formatDueDate(task.dueDate)}
                    </span>
                  </div>
                ) : null}
              </div>

              <button
                type="button"
                onClick={() => remove(task.id)}
                aria-label={`Delete ${task.title}`}
                className="mt-0.5 text-ink-4 transition-colors hover:text-live"
              >
                <Trash2 className="size-3.5" strokeWidth={1.75} />
              </button>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function AddTaskForm({
  subjects,
  onDone,
  onCancel,
}: {
  subjects: SubjectOption[];
  onDone: () => void;
  onCancel: () => void;
}) {
  const [title, setTitle] = useState('');
  const [subjectId, setSubjectId] = useState('');
  const [minutes, setMinutes] = useState('30');
  const [priority, setPriority] = useState('medium');
  const [dueDate, setDueDate] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api.post('/api/tasks', {
        title,
        subjectId: subjectId || null,
        estimatedMinutes: Number(minutes),
        priority,
        // The date input gives a bare yyyy-mm-dd; the API wants a full
        // ISO timestamp, and end-of-day is the honest reading of "due on".
        dueDate: dueDate ? new Date(`${dueDate}T23:59:59`).toISOString() : null,
      });
      onDone();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Could not add the task');
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-3 border-b border-rule bg-paper px-5 py-4">
      {error ? <ErrorNote>{error}</ErrorNote> : null}

      <Input
        required
        autoFocus
        placeholder="What do you need to do?"
        value={title}
        onChange={(e) => setTitle(e.target.value)}
      />

      <div className="grid gap-2 sm:grid-cols-4">
        <SelectField
          aria-label="Subject"
          value={subjectId}
          onValueChange={setSubjectId}
          options={[
            { value: '', label: 'No subject' },
            ...subjects.map((s) => ({ value: s.subjectId, label: s.subjectCode })),
          ]}
        />

        <SelectField
          aria-label="Estimated time"
          value={minutes}
          onValueChange={setMinutes}
          options={[15, 30, 45, 60, 90, 120].map((m) => ({
            value: String(m),
            label: formatDuration(m),
          }))}
        />

        <SelectField
          aria-label="Priority"
          value={priority}
          onValueChange={setPriority}
          options={[
            { value: 'low', label: 'Low priority' },
            { value: 'medium', label: 'Medium priority' },
            { value: 'high', label: 'High priority' },
          ]}
        />

        <Input
          type="date"
          aria-label="Due date"
          value={dueDate}
          onChange={(e) => setDueDate(e.target.value)}
        />
      </div>

      <div className="flex gap-2">
        <Button type="submit" size="sm" loading={busy}>
          Add task
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
