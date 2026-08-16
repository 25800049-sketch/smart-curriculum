import nodemailer, { type Transporter } from 'nodemailer';

/**
 * Gmail SMTP transport.
 *
 * Uses an **app password**, not the account password — Gmail requires 2-Step
 * Verification to be on before it issues one (Google Account → Security → App
 * Passwords). Regular passwords are rejected outright by Gmail's SMTP even if
 * typed correctly, so a login failure here almost always means an app password
 * wasn't used.
 *
 * The transport is built once and cached on `globalThis`, for the same reason
 * `server/db/mongoose.ts` caches its connection: Next.js dev hot-reload
 * re-evaluates this module on every edit, and a fresh SMTP connection pool per
 * edit would leak sockets.
 */

declare global {
  var __scaMailTransport: Transporter | null | undefined;
}

export function isMailConfigured(): boolean {
  return Boolean(process.env.SMTP_USER && process.env.SMTP_APP_PASSWORD);
}

/** Returns null when SMTP isn't configured — callers fall back to a dev-only path. */
export function getMailTransport(): Transporter | null {
  if (!isMailConfigured()) return null;

  if (globalThis.__scaMailTransport === undefined) {
    globalThis.__scaMailTransport = nodemailer.createTransport({
      host: process.env.SMTP_HOST || 'smtp.gmail.com',
      port: parseInt(process.env.SMTP_PORT || '465', 10),
      // Port 465 is implicit TLS; 587 is STARTTLS. Only 465 wants `secure: true`.
      secure: (process.env.SMTP_PORT || '465') === '465',
      auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_APP_PASSWORD,
      },
      // Pooled + rate-limited: a test announcement fans out to an entire
      // class at once (`createTest` in `server/tests/service.ts`), and firing
      // that many `sendMail()` calls concurrently against a *personal* Gmail
      // account without pooling opens one raw connection per call — Gmail
      // throttles the burst and rejects some with `421 Temporary System
      // Problem`. Pooling caps it at a few reused connections and a modest
      // send rate instead.
      pool: true,
      maxConnections: 3,
      maxMessages: 100,
      rateDelta: 1000,
      rateLimit: 5,
    });
  }

  return globalThis.__scaMailTransport;
}

export function mailFromAddress(): string {
  const name = process.env.MAIL_FROM_NAME || 'Smart Curriculum';
  const address = process.env.SMTP_USER || '';
  return `"${name}" <${address}>`;
}
