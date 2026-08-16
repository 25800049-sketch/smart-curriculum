import type { Metadata } from 'next';
import { Archivo, IBM_Plex_Mono } from 'next/font/google';
import './globals.css';
import { ThemeScript } from '@/components/theme-script';

/**
 * Archivo — a grotesque drawn for signage and high-performance display, which
 * is the right register for an institutional notice board. Deliberately not
 * Inter/Geist, whose neutrality would make this look like any other dashboard.
 *
 * (shadcn's `init` scaffolds a default Geist font import on every install —
 * removed here so it can't silently override this choice.)
 */
const archivo = Archivo({
  subsets: ['latin'],
  variable: '--font-archivo',
  weight: ['400', '500', '600', '700', '800'],
  display: 'swap',
});

/**
 * IBM Plex Mono carries every piece of data this domain actually speaks in —
 * roll numbers, period times, attendance percentages, QR tokens — plus the
 * uppercase tracked labels that read like a printed timetable header.
 */
const plexMono = IBM_Plex_Mono({
  subsets: ['latin'],
  variable: '--font-plex-mono',
  weight: ['400', '500', '600'],
  display: 'swap',
});

export const metadata: Metadata = {
  title: {
    default: 'Smart Curriculum',
    template: '%s · Smart Curriculum',
  },
  description:
    'QR attendance, timetables, and free-period planning for schools and colleges.',
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <ThemeScript />
      </head>
      {/*
        suppressHydrationWarning on <body> as well as <html>: browser extensions
        (password managers, colour pickers, grammar tools) routinely inject
        attributes like `cz-shortcut-listen` into the body before React
        hydrates, which React reports as a mismatch. It is not our markup and we
        cannot prevent it, so we stop it from surfacing as an error on a demo
        machine we don't control.
      */}
      <body
        suppressHydrationWarning
        className={`${archivo.variable} ${plexMono.variable} antialiased`}
      >
        {children}
      </body>
    </html>
  );
}
