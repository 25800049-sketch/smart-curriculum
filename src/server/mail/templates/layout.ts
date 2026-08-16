/**
 * Shared email chrome.
 *
 * Email clients don't load an external stylesheet or read CSS custom
 * properties, so the app's design tokens are inlined here as literal hex
 * values rather than imported — this is the one place in the codebase that
 * can't reuse `globals.css`. Layout uses a single-column table, which is the
 * one construct that survives Outlook's Word rendering engine intact.
 */

const BRAND = '#5457ce';
const INK = '#14161c';
const INK_2 = '#454b58';
const INK_3 = '#6f7686';
const RULE = '#e3e5ea';
const PAPER = '#f6f7f9';
const CHALK = '#ffffff';

export function wrapEmail(preheader: string, bodyHtml: string): string {
  return `<!doctype html>
<html>
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Smart Curriculum</title>
  </head>
  <body style="margin:0;padding:0;background:${PAPER};font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif;">
    <!-- Preheader: hidden preview text shown in the inbox list, before the subject is opened -->
    <div style="display:none;max-height:0;overflow:hidden;opacity:0;">${preheader}</div>

    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${PAPER};padding:32px 16px;">
      <tr>
        <td align="center">
          <table role="presentation" width="480" cellpadding="0" cellspacing="0" style="max-width:480px;width:100%;background:${CHALK};border:1px solid ${RULE};border-radius:8px;overflow:hidden;">
            <tr>
              <td style="padding:24px 28px;border-bottom:1px solid ${RULE};">
                <span style="font-size:15px;font-weight:800;letter-spacing:-0.01em;color:${INK};">Smart Curriculum</span>
                <div style="margin-top:2px;font-family:'SFMono-Regular',Consolas,monospace;font-size:10px;letter-spacing:0.1em;text-transform:uppercase;color:${INK_3};">
                  Attendance &amp; Activity
                </div>
              </td>
            </tr>
            <tr>
              <td style="padding:28px;">
                ${bodyHtml}
              </td>
            </tr>
            <tr>
              <td style="padding:16px 28px;border-top:1px solid ${RULE};">
                <span style="font-family:'SFMono-Regular',Consolas,monospace;font-size:11px;color:${INK_3};">
                  Smart Curriculum Activity &amp; Attendance
                </span>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;
}

export function emailButton(href: string, label: string): string {
  return `<table role="presentation" cellpadding="0" cellspacing="0"><tr><td style="border-radius:5px;background:${BRAND};">
    <a href="${href}" style="display:inline-block;padding:12px 24px;font-size:14px;font-weight:600;color:#ffffff;text-decoration:none;border-radius:5px;">${label}</a>
  </td></tr></table>`;
}

export function emailLinkFallback(href: string): string {
  return `<p style="margin:16px 0 0;font-size:12px;color:${INK_3};word-break:break-all;">
    Or paste this into your browser:<br />
    <a href="${href}" style="color:${BRAND};">${href}</a>
  </p>`;
}

/**
 * Escape free text before it's interpolated into an email body.
 *
 * Every other template here only ever interpolates values the system itself
 * generated (a name at account creation, an email address). This one exists
 * because `testAnnouncedTemplate` is the first template to embed text a user
 * typed into a form moments earlier — a test title or description — so it
 * needs to render as text, not be parsed as markup by the recipient's client.
 */
export function escapeHtml(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export { BRAND, INK, INK_2, INK_3, RULE };
