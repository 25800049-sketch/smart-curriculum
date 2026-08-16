import type { Metadata } from 'next';
import { Suspense } from 'react';
import { LoginForm } from './login-form';

export const metadata: Metadata = { title: 'Sign in' };

export default function LoginPage() {
  return (
    <div>
      <h1 className="text-[26px] font-extrabold tracking-[-0.02em] text-ink">
        Sign in
      </h1>
      <p className="mt-2 text-sm text-ink-3">
        One account for students, teachers, and staff. We&apos;ll take you to the
        right place.
      </p>

      {/* useSearchParams needs a Suspense boundary so the rest of the page can
          still be prerendered statically. */}
      <Suspense fallback={<div className="mt-7 h-64" />}>
        <LoginForm />
      </Suspense>
    </div>
  );
}
