import Link from 'next/link';
import { ThemeToggle } from '@/components/app-shell/theme-toggle';

/** Signed-out shell with a focused, centered form. */
export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-h-dvh flex-col px-6 py-8 lg:px-14 lg:py-10">
      <div className="flex items-start justify-between">
        <Link href="/" className="block leading-none">
          <span className="block text-[15px] font-extrabold tracking-tight text-ink">
            Smart Curriculum
          </span>
          <span className="eyebrow mt-1 block">Attendance &amp; Activity</span>
        </Link>
        <ThemeToggle />
      </div>
      <main className="flex flex-1 items-center justify-center">
        <div className="w-full max-w-sm py-10">{children}</div>
      </main>
      <p className="text-center font-mono text-[11px] text-ink-4">
        IH-01 · Smart Education
      </p>
    </div>
  );
}
