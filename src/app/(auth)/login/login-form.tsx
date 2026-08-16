'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { api, ApiClientError } from '@/lib/api-client';
import { Button, ErrorNote, Field, Input } from '@/components/ui';
import type { CurrentUser } from '@/lib/types';

interface LoginResponse {
  accessToken: string;
  expiresIn: number;
  csrfToken: string;
  user: CurrentUser;
}

/**
 * The single sign-in form.
 *
 * There is no role selector by design — the account's role is resolved
 * server-side and drives everything after. Asking the user to declare a role
 * would be both redundant and a way to leak which roles exist.
 */
export function LoginForm() {
  const searchParams = useSearchParams();
  const next = searchParams.get('next');

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);

    try {
      await api.post<LoginResponse>('/api/auth/login', { email, password });

      // Full navigation, not router.push: the session cookies were just set,
      // and the authenticated layout is a server component that must re-render
      // with them present.
      window.location.href = next && next.startsWith('/') ? next : '/dashboard';
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : 'Could not reach the server. Check your connection and try again.',
      );
      setBusy(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="mt-7 space-y-4">
      {error ? <ErrorNote>{error}</ErrorNote> : null}

      <Field label="Email">
        <Input
          type="email"
          name="email"
          autoComplete="username"
          required
          autoFocus
          placeholder="you@sca.edu"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
      </Field>

      <Field label="Password">
        <Input
          type="password"
          name="password"
          autoComplete="current-password"
          required
          placeholder="••••••••"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
      </Field>

      <Button type="submit" size="lg" loading={busy} className="w-full">
        {busy ? 'Signing in' : 'Sign in'}
      </Button>

      <div className="flex items-center justify-between pt-1">
        <Link
          href="/forgot-password"
          className="text-[13px] text-ink-3 underline-offset-4 hover:text-ink hover:underline"
        >
          Forgot your password?
        </Link>
      </div>

    </form>
  );
}
