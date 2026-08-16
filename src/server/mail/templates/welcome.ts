import { wrapEmail, emailButton, emailLinkFallback, INK, INK_2, INK_3, RULE } from './layout';

export interface WelcomeTemplateInput {
  userName: string;
  roleName: string;
  email: string;
  setPasswordLink: string;
  expiresInMinutes: number;
}

export function welcomeTemplate({
  userName,
  roleName,
  email,
  setPasswordLink,
  expiresInMinutes,
}: WelcomeTemplateInput): string {
  const body = `
    <h1 style="margin:0 0 12px;font-size:19px;font-weight:800;letter-spacing:-0.01em;color:${INK};">
      Welcome, ${userName}
    </h1>
    <p style="margin:0 0 16px;font-size:14px;line-height:1.6;color:${INK_2};">
      An administrator created a ${roleName.toLowerCase()} account for you on
      Smart Curriculum. Set a password to sign in for the first time.
    </p>

    <table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;margin:0 0 20px;border:1px solid ${RULE};border-radius:5px;">
      <tr>
        <td style="padding:10px 14px;font-family:'SFMono-Regular',Consolas,monospace;font-size:12px;color:${INK_3};">
          Sign-in email
        </td>
        <td style="padding:10px 14px;text-align:right;font-size:13px;font-weight:600;color:${INK};">
          ${email}
        </td>
      </tr>
    </table>

    ${emailButton(setPasswordLink, 'Set your password')}
    ${emailLinkFallback(setPasswordLink)}
    <p style="margin:24px 0 0;font-size:12px;line-height:1.6;color:${INK_2};">
      This link expires in ${expiresInMinutes} minutes. If it expires, use
      "Forgot your password" on the sign-in page to get a new one.
    </p>
  `;

  return wrapEmail(`You're invited to Smart Curriculum as a ${roleName.toLowerCase()}`, body);
}
