import { getMailTransport, mailFromAddress, isMailConfigured } from './transport';

export interface SendMailInput {
  to: string;
  subject: string;
  html: string;
}

export interface SendMailResult {
  sent: boolean;
  /** Why it wasn't sent — surfaced to the admin UI, never to the recipient. */
  reason?: string;
}

/**
 * Send an email, or report clearly that nothing was sent.
 *
 * Never throws. A misconfigured or down SMTP server must not break the
 * request that triggered the email — creating a user, or asking for a
 * password reset, has to succeed either way. The caller decides what to show
 * for the "not sent" case (the admin UI surfaces a dev link; the public
 * forgot-password flow stays silent by design — see `service.ts`).
 */
export async function sendMail({ to, subject, html }: SendMailInput): Promise<SendMailResult> {
  if (!isMailConfigured()) {
    return { sent: false, reason: 'SMTP is not configured' };
  }

  const transport = getMailTransport();
  if (!transport) return { sent: false, reason: 'SMTP is not configured' };

  try {
    await transport.sendMail({ from: mailFromAddress(), to, subject, html });
    return { sent: true };
  } catch (err) {
    console.error('[mail] send failed:', err);
    return { sent: false, reason: 'The mail server rejected the message' };
  }
}
