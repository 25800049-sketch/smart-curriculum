import { wrapEmail, emailButton, emailLinkFallback, INK, INK_2 } from './layout';

export interface ResetPasswordTemplateInput {
  userName: string;
  resetLink: string;
  expiresInMinutes: number;
}

export function resetPasswordTemplate({
  userName,
  resetLink,
  expiresInMinutes,
}: ResetPasswordTemplateInput): string {
  const body = `
    <h1 style="margin:0 0 12px;font-size:19px;font-weight:800;letter-spacing:-0.01em;color:${INK};">
      Reset your password
    </h1>
    <p style="margin:0 0 20px;font-size:14px;line-height:1.6;color:${INK_2};">
      Hi ${userName}, we received a request to reset your Smart Curriculum
      password. Click below to choose a new one.
    </p>
    ${emailButton(resetLink, 'Reset password')}
    ${emailLinkFallback(resetLink)}
    <p style="margin:24px 0 0;font-size:12px;line-height:1.6;color:${INK_2};">
      This link expires in ${expiresInMinutes} minutes. If you didn't request
      this, you can safely ignore this email — your password won't change.
    </p>
  `;

  return wrapEmail(`Reset your Smart Curriculum password — expires in ${expiresInMinutes} minutes`, body);
}
