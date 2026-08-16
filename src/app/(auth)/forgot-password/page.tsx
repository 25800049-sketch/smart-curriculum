'use client';

import { useState } from 'react';
import Link from 'next/link';
import { api, ApiClientError } from '@/lib/api-client';
import { Button, ErrorNote, Field, Input } from '@/components/ui';

interface ForgotResponse {
  message: string;
  devResetLink?: string;
}

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState<ForgotResponse | null>(null);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      setSent(await api.post<ForgotResponse>('/api/auth/forgot-password', { email }));
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Something went wrong.');
    } finally {
      setBusy(false);
    }
  }

  if (sent) {
    return (
      <div>
        <h1 className="text-[26px] font-extrabold tracking-[-0.02em] text-ink">
          Check your email
        </h1>
        <p className="mt-2 text-sm text-ink-3">{sent.message}</p>

        {/* No SMTP server in the prototype, so the link surfaces here instead of
            silently going nowhere. The server omits it in production. */}
        {sent.devResetLink ? (
          <div className="mt-6 rounded-sm border border-dashed border-rule px-3 py-3">
            <p className="eyebrow">Development only — no mail server</p>
            <Link
              href={sent.devResetLink.replace(/^https?:\/\/[^/]+/, '')}
              className="mt-2 block break-all font-mono text-[11px] text-free-deep underline underline-offset-4"
            >
              {sent.devResetLink}
            </Link>
          </div>
        ) : null}

        <Link
          href="/login"
          className="mt-6 inline-block text-[13px] text-ink-3 underline-offset-4 hover:text-ink hover:underline"
        >
          Back to sign in
        </Link>
      </div>
    );
  }

  return (
    <div>
      <h1 className="text-[26px] font-extrabold tracking-[-0.02em] text-ink">
        Reset your password
      </h1>
      <p className="mt-2 text-sm text-ink-3">
        Enter your institutional email and we&apos;ll send you a link to set a new
        password.
      </p>

      <form onSubmit={onSubmit} className="mt-7 space-y-4">
        {error ? <ErrorNote>{error}</ErrorNote> : null}

        <Field label="Email">
          <Input
            type="email"
            required
            autoFocus
            placeholder="you@sca.edu"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </Field>

        <Button type="submit" size="lg" loading={busy} className="w-full">
          Send reset link
        </Button>

        <Link
          href="/login"
          className="block pt-1 text-[13px] text-ink-3 underline-offset-4 hover:text-ink hover:underline"
        >
          Back to sign in
        </Link>
      </form>
    </div>
  );
}
