'use client';

import { useState } from 'react';
import { Download, FileText } from 'lucide-react';
import { api, ApiClientError } from '@/lib/api-client';
import { Button } from '@/components/ui';
import { ATTENDANCE_RISK_THRESHOLD } from '@/lib/constants';

interface StudentRow {
  rollNumber: string;
  name: string;
  classCode: string;
  attended: number;
  total: number;
  percent: number;
  atRisk: boolean;
}

/**
 * CSV and PDF export.
 *
 * The two are generated in different places on purpose:
 *
 *  - **CSV** comes from the server (`/api/analytics/export`), because it must be
 *    scoped by the caller's permissions exactly as the on-screen data is, and
 *    because Excel needs a UTF-8 BOM and formula-injection guarding that belong
 *    next to the data.
 *
 *  - **PDF** is built in the browser with jsPDF. It is a *rendering* of data the
 *    user can already see, so shipping a headless renderer to the server would
 *    add build weight and cold-start time for no security benefit. jsPDF is
 *    imported dynamically so its ~300KB never lands in the initial bundle.
 */
export function ExportButtons({ scope }: { scope: 'class' | 'institution' }) {
  const [busy, setBusy] = useState<'pdf' | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function exportPdf() {
    setBusy('pdf');
    setError(null);
    try {
      const [{ jsPDF }, autoTableModule, data] = await Promise.all([
        import('jspdf'),
        import('jspdf-autotable'),
        api.get<{ students: StudentRow[] }>('/api/analytics'),
      ]);

      const autoTable = autoTableModule.default;
      const doc = new jsPDF({ orientation: 'portrait', unit: 'pt' });
      const generated = new Date();

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(16);
      doc.text('Attendance report', 40, 48);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      doc.setTextColor(110);
      doc.text(
        `${scope === 'institution' ? 'Institution-wide' : 'Your classes'} · generated ${generated.toLocaleString('en-GB')}`,
        40,
        64,
      );

      const atRisk = data.students.filter((s) => s.atRisk).length;
      doc.text(
        `${data.students.length} students · ${atRisk} below the ${ATTENDANCE_RISK_THRESHOLD}% requirement`,
        40,
        78,
      );

      autoTable(doc, {
        startY: 96,
        head: [['Roll', 'Student', 'Class', 'Attended', 'Total', 'Attendance', '']],
        body: data.students.map((s) => [
          s.rollNumber,
          s.name,
          s.classCode,
          String(s.attended),
          String(s.total),
          `${s.percent.toFixed(1)}%`,
          s.atRisk ? 'AT RISK' : '',
        ]),
        styles: { fontSize: 8, cellPadding: 4 },
        headStyles: { fillColor: [22, 32, 46], textColor: 255, fontStyle: 'bold' },
        alternateRowStyles: { fillColor: [246, 245, 241] },
        // The at-risk rows are the only reason anyone opens this report, so
        // they are tinted rather than left to be found by reading the last column.
        didParseCell: (hook) => {
          if (hook.section === 'body' && data.students[hook.row.index]?.atRisk) {
            hook.cell.styles.textColor = [180, 45, 38];
          }
        },
      });

      doc.save(`attendance-report-${generated.toISOString().slice(0, 10)}.pdf`);
    } catch (err) {
      setError(
        err instanceof ApiClientError ? err.message : 'Could not build the PDF',
      );
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="flex items-center gap-2">
      {error ? <span className="text-[13px] text-live">{error}</span> : null}

      {/* A plain link, not fetch-then-blob: the browser's own download handling
          is more reliable, and the server already sets Content-Disposition.
          Styled to match Button rather than wrapping one — a <button> inside an
          <a> is invalid HTML and breaks keyboard activation. */}
      <a
        href="/api/analytics/export"
        download
        className="inline-flex h-8 items-center justify-center gap-2 rounded-sm border border-rule bg-chalk px-3 text-[13px] font-medium text-ink transition-colors hover:border-ink-3 hover:bg-paper"
      >
        <Download className="size-3.5" strokeWidth={1.75} />
        CSV
      </a>

      <Button variant="secondary" size="sm" loading={busy === 'pdf'} onClick={exportPdf}>
        <FileText className="size-3.5" strokeWidth={1.75} />
        PDF
      </Button>
    </div>
  );
}
