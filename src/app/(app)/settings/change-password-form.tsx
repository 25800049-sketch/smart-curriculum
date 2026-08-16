'use client';

import { useState } from 'react';
import { api, ApiClientError } from '@/lib/api-client';
import { Button, ErrorNote, Field, Input } from '@/components/ui';

/**
 * Changing a password revokes every session, including this one, so the form
 * says so up front and then sends the user to sign in again. Silently logging
 * someone out after a success message would read as a bug.
 */
export function ChangePasswordForm() {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api.post('/api/auth/change-password', {
        currentPassword,
        newPassword,
        confirmPassword,
      });
      setDone(true);
      setTimeout(() => {
        window.location.href = '/login';
      }, 1600);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Could not change it');
      setBusy(false);
    }
  }

  if (done) {
    return (
      <p className="px-5 py-5 text-sm text-ink-2">
        Password changed. Signing you out of every device — taking you to the
        sign-in page.
      </p>
    );
  }

  return (
    <form onSubmit={submit} className="space-y-3 px-5 py-4">
      {error ? <ErrorNote>{error}</ErrorNote> : null}

      <Field label="Current password">
        <Input
          type="password"
          autoComplete="current-password"
          required
          value={currentPassword}
          onChange={(e) => setCurrentPassword(e.target.value)}
        />
      </Field>

      <Field
        label="New password"
        hint="At least 8 characters, with an uppercase letter and a number."
      >
        <Input
          type="password"
          autoComplete="new-password"
          required
          value={newPassword}
          onChange={(e) => setNewPassword(e.target.value)}
        />
      </Field>

      <Field label="Confirm new password">
        <Input
          type="password"
          autoComplete="new-password"
          required
          value={confirmPassword}
          onChange={(e) => setConfirmPassword(e.target.value)}
        />
      </Field>

      <p className="text-[13px] text-ink-3">
        You&apos;ll be signed out everywhere and will need to sign in again.
      </p>

      <Button type="submit" loading={busy}>
        Change password
      </Button>
    </form>
  );
}
