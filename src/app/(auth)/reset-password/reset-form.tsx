'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { api, ApiClientError } from '@/lib/api-client';
import { Button, ErrorNote, Field, Input } from '@/components/ui';

interface TokenInfo {
  type: 'set_password' | 'reset_password';
  email: string;
  displayName: string;
}

/**
 * The token is checked *before* the form renders, so an expired link says so
 * immediately rather than after the user has typed a new password twice.
 *
 * A first-time invite and a forgotten-password reset land on this exact same
 * URL shape (`/reset-password?token=…`) because they share one mechanism —
 * see `resetPassword()` in `server/auth/service.ts`. But to the person
 * looking at the screen those are very different situations: one is "welcome,
 * set up your account," the other is "something locked me out." The copy
 * below is the one thing that should differ, driven by `info.type`, which
 * `GET /api/auth/validate-token` already returns — nothing about the
 * underlying flow changes, only what it says.
 */
export function ResetPasswordForm() {
  const token = useSearchParams().get('token') ?? '';

  const [info, setInfo] = useState<TokenInfo | null>(null);
  const [tokenError, setTokenError] = useState<string | null>(null);
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const isInvite = info?.type === 'set_password';

  useEffect(() => {
    if (!token) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setTokenError('This link is missing its token.');
      return;
    }
    api
      .get<TokenInfo>(`/api/auth/validate-token?token=${encodeURIComponent(token)}`)
      .then(setInfo)
      .catch((err) =>
        setTokenError(
          err instanceof ApiClientError ? err.message : 'This link is not valid.',
        ),
      );
  }, [token]);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await api.post('/api/auth/reset-password', {
        token,
        newPassword: password,
        confirmPassword: confirm,
      });
      setDone(true);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Something went wrong.');
    } finally {
      setBusy(false);
    }
  }

  if (tokenError) {
    return (
      <div>
        <h1 className="text-[26px] font-extrabold tracking-[-0.02em] text-ink">
          Link no longer works
        </h1>
        <p className="mt-2 text-sm text-ink-3">{tokenError}</p>
        <Link
          href="/forgot-password"
          className="mt-6 inline-block text-[13px] text-brand-deep underline underline-offset-4"
        >
          Request a new link
        </Link>
      </div>
    );
  }

  if (done) {
    return (
      <div>
        <h1 className="text-[26px] font-extrabold tracking-[-0.02em] text-ink">
          {isInvite ? "You're all set" : 'Password updated'}
        </h1>
        <p className="mt-2 text-sm text-ink-3">
          {isInvite
            ? 'Your account is ready. Sign in with the password you just set.'
            : "You've been signed out on every device. Sign in with your new password."}
        </p>
        <Link
          href="/login"
          className="mt-6 inline-block text-[13px] text-brand-deep underline underline-offset-4"
        >
          Go to sign in
        </Link>
      </div>
    );
  }

  if (!info) {
    return (
      <div>
        <p className="eyebrow">Checking your link</p>
        <div className="mt-4 h-2 w-28 animate-pulse rounded-xs bg-rule-soft" />
      </div>
    );
  }

  return (
    <div>
      <h1 className="text-[26px] font-extrabold tracking-[-0.02em] text-ink">
        {isInvite ? `Welcome, ${info.displayName || info.email}` : 'Reset your password'}
      </h1>
      <p className="mt-2 text-sm text-ink-3">
        {isInvite ? (
          <>
            An administrator created your account. Set a password for{' '}
            <span className="font-mono text-ink-2">{info.email}</span> to sign in
            for the first time.
          </>
        ) : (
          <>
            Choose a new password for{' '}
            <span className="font-mono text-ink-2">{info.email}</span>.
          </>
        )}
      </p>

      <form onSubmit={onSubmit} className="mt-7 space-y-4">
        {error ? <ErrorNote>{error}</ErrorNote> : null}

        <Field
          label={isInvite ? 'Password' : 'New password'}
          hint="At least 8 characters, with an uppercase letter and a number."
        >
          <Input
            type="password"
            autoComplete="new-password"
            required
            autoFocus
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </Field>

        <Field label="Confirm password">
          <Input
            type="password"
            autoComplete="new-password"
            required
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
          />
        </Field>

        <Button type="submit" size="lg" loading={busy} className="w-full">
          {isInvite ? 'Set password' : 'Update password'}
        </Button>
      </form>
    </div>
  );
}
