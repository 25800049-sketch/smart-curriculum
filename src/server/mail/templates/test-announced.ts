import { wrapEmail, escapeHtml, INK, INK_2, INK_3, RULE } from './layout';

export interface TestAnnouncedTemplateInput {
  studentName: string;
  teacherName: string;
  subjectCode: string;
  subjectName: string;
  classCode: string;
  title: string;
  description?: string | null;
  testDate: Date;
  durationMinutes?: number | null;
  maxMarks?: number | null;
}

function row(label: string, value: string): string {
  return `
    <tr>
      <td style="padding:10px 14px;border-top:1px solid ${RULE};font-family:'SFMono-Regular',Consolas,monospace;font-size:12px;color:${INK_3};">
        ${label}
      </td>
      <td style="padding:10px 14px;border-top:1px solid ${RULE};text-align:right;font-size:13px;font-weight:600;color:${INK};">
        ${value}
      </td>
    </tr>`;
}

export function testAnnouncedTemplate({
  studentName,
  teacherName,
  subjectCode,
  subjectName,
  classCode,
  title,
  description,
  testDate,
  durationMinutes,
  maxMarks,
}: TestAnnouncedTemplateInput): string {
  const when = testDate.toLocaleString('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });

  const rows = [
    row('Test', escapeHtml(title)),
    row('Subject', `${escapeHtml(subjectCode)} · ${escapeHtml(subjectName)}`),
    row('When', when),
    durationMinutes ? row('Duration', `${durationMinutes} minutes`) : '',
    maxMarks ? row('Marks', `${maxMarks}`) : '',
  ].join('');

  const body = `
    <h1 style="margin:0 0 12px;font-size:19px;font-weight:800;letter-spacing:-0.01em;color:${INK};">
      New test scheduled
    </h1>
    <p style="margin:0 0 16px;font-size:14px;line-height:1.6;color:${INK_2};">
      Hi ${escapeHtml(studentName)}, ${escapeHtml(teacherName)} has scheduled a
      test for ${escapeHtml(subjectName)} (${escapeHtml(classCode)}).
    </p>

    <table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;margin:0 0 20px;border:1px solid ${RULE};border-radius:5px;">
      ${rows}
    </table>

    ${
      description
        ? `<p style="margin:0 0 16px;font-size:13px;line-height:1.6;color:${INK_2};">${escapeHtml(description)}</p>`
        : ''
    }

    <p style="margin:0;font-size:12px;line-height:1.6;color:${INK_3};">
      Open Smart Curriculum and go to Tests to see this alongside your other classes.
    </p>
  `;

  return wrapEmail(`${teacherName} scheduled a test for ${subjectName}`, body);
}
