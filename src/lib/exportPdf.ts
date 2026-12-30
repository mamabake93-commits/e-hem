import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  HARI_PERSEKOLAHAN,
  KELAS_LIST,
  KELAS_PAIRS,
  SCHOOL_INFO,
  TAHAP_OPTIONS,
  type CashbookEntryRecord,
  type DutyReportRecord,
  type DutyScheduleRow,
  type KelasName,
  type MbpkFeeRecord,
  type StudentRecord,
  type TahapRating,
  type WeeklyAttendanceRecord,
} from '../types';
import {
  formatNoKp,
  formatTarikhLahir,
  formatTarikhMelayu,
  formatTarikhPendek,
  getEffectiveAge,
  getEffectiveDob,
} from './dateUtils';
import {
  computeYuranJumlah,
  formatRm,
  getCashbookEligibleEntryAmount,
  roundRm,
} from './yuranSeedData';
import {
  DEFAULT_SCHOOL_LOGO,
  DEFAULT_TS25_LOGO,
  getCustomLogo,
} from '../components/OfficialCrests';
import {
  formatKpmBreakRange,
  getKpm2027BreaksAfterWeek,
  getKpm2027WeekHolidayMeta,
} from './dutyScheduleSeed';
import {
  buildPpkiTeacherNameSet,
  isPpkiTeacherName,
} from './perdanaDutyScheduleSeed';

const MIN_CLASS_ROWS = 20;

interface LoadedLogos {
  school: string | null;
  ts25: string | null;
}

function loadImageAsDataUrl(src: string): Promise<string | null> {
  return new Promise((resolve) => {
    if (!src) {
      resolve(null);
      return;
    }
    if (src.startsWith('data:image/')) {
      resolve(src);
      return;
    }
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = img.naturalWidth || 200;
        canvas.height = img.naturalHeight || 200;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(null);
          return;
        }
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', 0.92));
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

async function loadOfficialLogos(): Promise<LoadedLogos> {
  const schoolSrc = getCustomLogo('school') || DEFAULT_SCHOOL_LOGO;
  const ts25Src = getCustomLogo('ts25') || DEFAULT_TS25_LOGO;
  const [school, ts25] = await Promise.all([
    loadImageAsDataUrl(schoolSrc),
    loadImageAsDataUrl(ts25Src),
  ]);
  return { school, ts25 };
}

function drawLetterhead(
  doc: jsPDF,
  title: string,
  subtitle: string,
  logos: LoadedLogos,
  compact = false,
  leftMargin = 10,
  rightMargin = 10
): number {
  const pageWidth = doc.internal.pageSize.getWidth();
  const centerX = leftMargin + (pageWidth - leftMargin - rightMargin) / 2;
  const topY = compact ? 5.5 : 10;
  const logoSize = compact ? 12.5 : 18;

  if (logos.school) {
    try {
      doc.addImage(logos.school, 'JPEG', leftMargin, topY, logoSize, logoSize);
    } catch {
      // Skip invalid image
    }
  }
  if (logos.ts25) {
    try {
      doc.addImage(logos.ts25, 'JPEG', pageWidth - rightMargin - logoSize, topY, logoSize, logoSize);
    } catch {
      // Skip invalid image
    }
  }

  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(compact ? 9.5 : 12);
  doc.text(SCHOOL_INFO.nama.toUpperCase(), centerX, topY + (compact ? 3.5 : 5.5), {
    align: 'center',
  });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(compact ? 6.8 : 8.5);
  doc.setTextColor(51, 65, 85);
  doc.text(SCHOOL_INFO.alamat, centerX, topY + (compact ? 7.1 : 10), {
    align: 'center',
  });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(compact ? 7 : 8.5);
  doc.setTextColor(15, 23, 42);
  doc.text(SCHOOL_INFO.program, centerX, topY + (compact ? 10.6 : 14.5), {
    align: 'center',
  });

  const lineY = topY + logoSize + (compact ? 1.2 : 2.5);
  doc.setDrawColor(15, 23, 42);
  doc.setLineWidth(0.6);
  doc.line(leftMargin, lineY, pageWidth - rightMargin, lineY);
  doc.setLineWidth(0.2);
  doc.line(leftMargin, lineY + 1, pageWidth - rightMargin, lineY + 1);

  const titleY = lineY + (compact ? 4.6 : 6.8);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(compact ? 9.5 : 11.5);
  doc.setTextColor(15, 23, 42);
  doc.text(title.toUpperCase(), centerX, titleY, { align: 'center' });

  let endY = titleY + (compact ? 2.2 : 3.5);
  if (subtitle) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(compact ? 6.9 : 8.2);
    doc.setTextColor(71, 85, 105);
    doc.text(subtitle, centerX, titleY + (compact ? 3.5 : 4.8), {
      align: 'center',
    });
    endY = titleY + (compact ? 5.2 : 7.8);
  }

  return endY;
}

function drawTickRow(
  doc: jsPDF,
  label: string,
  selected: TahapRating,
  x: number,
  y: number
): void {
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.2);
  doc.setTextColor(15, 23, 42);
  doc.text(label, x, y + 3);

  let cursorX = x + doc.getTextWidth(label) + 4;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);

  for (const opt of TAHAP_OPTIONS) {
    doc.setDrawColor(15, 23, 42);
    doc.setLineWidth(0.35);
    doc.rect(cursorX, y - 0.5, 4, 4);
    if (selected === opt) {
      doc.setLineWidth(0.55);
      doc.line(cursorX + 0.7, y + 1.6, cursorX + 1.7, y + 2.8);
      doc.line(cursorX + 1.7, y + 2.8, cursorX + 3.4, y + 0.3);
      doc.setLineWidth(0.35);
    }
    doc.text(opt, cursorX + 5.5, y + 3);
    cursorX += 5.5 + doc.getTextWidth(opt) + 5.5;
  }
}

// ============================================================================
// 1. REKOD KEHADIRAN MINGGUAN (A4 Portrait, Comb Binding Left 22mm, 3 MS Penuh)
// ============================================================================
export async function exportWeeklyAttendancePdf(
  weekStartDate: string,
  dayDates: string[],
  minggu: number,
  students: StudentRecord[],
  attendanceMap: Record<KelasName, WeeklyAttendanceRecord | undefined>,
  holidayLabel?: string,
  dayHolidayLabels?: (string | null)[]
): Promise<void> {
  const logos = await loadOfficialLogos();
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth(); // 210mm
  const pageHeight = doc.internal.pageSize.getHeight(); // 297mm
  const marginLeft = 22; // Comb-binding margin on left
  const marginRight = 10;
  const contentWidth = pageWidth - marginLeft - marginRight; // 178mm
  const cleanHoliday = (holidayLabel || '').trim();
  const isHolidayWeek = Boolean(cleanHoliday);
  const partialHolidayParts = !isHolidayWeek && dayHolidayLabels
    ? dayHolidayLabels
        .map((lbl, idx) =>
          lbl ? `${HARI_PERSEKOLAHAN[idx].slice(0, 3)} ${formatTarikhPendek(dayDates[idx])} (${lbl})` : ''
        )
        .filter(Boolean)
    : [];
  const partialHolidayNote =
    partialHolidayParts.length > 0 ? `Cuti: ${partialHolidayParts.join(' · ')}` : '';

  const getActiveClassStudents = (kelas: KelasName) =>
    students
      .filter((s) => s.kelas === kelas && s.statusAktif)
      .sort((a, b) => a.nama.localeCompare(b.nama, 'ms'));

  const lineHeightMm = (fontPt: number) => (fontPt * 1.15) / doc.internal.scaleFactor;

  const getLayoutMetrics = (compact: boolean) => {
    const barH = compact ? 5.6 : 7.0;
    const headFont = compact ? 7.6 : 8.5;
    const headPadY = compact ? 0.9 : 1.3;
    const headMinH = compact ? 7.8 : 9.4;
    const headExactH = Math.max(headMinH, 2 * lineHeightMm(headFont) + headPadY * 2) + 0.3;

    const footFont = compact ? 8.2 : 9.0;
    const footPadY = compact ? 0.7 : 1.0;
    const footMinH = compact ? 5.2 : 7.2;
    const footExactH = Math.max(footMinH, lineHeightMm(footFont) + footPadY * 2) + 0.25;

    const headerFootH = barH + headExactH + 2 * footExactH + 0.4;
    const halfGap = compact ? 2.8 : 4.5;
    const dividerGapH = halfGap * 2;

    const sumBarH = compact ? 5.4 : 6.4;
    const sumHeadFont = compact ? 7.5 : 8.4;
    const sumHeadPadY = compact ? 0.9 : 1.2;
    const sumHeadMinH = compact ? 7.6 : 9.2;
    const sumHeadExactH = Math.max(sumHeadMinH, 2 * lineHeightMm(sumHeadFont) + sumHeadPadY * 2) + 0.3;
    const sumBodyFont = compact ? 8.5 : 9.5;
    const sumBodyMinH = compact ? 6.4 : 8.8;
    const sumBodyPadY = compact ? 0.9 : 1.4;
    const sumBodyExactH = Math.max(sumBodyMinH, lineHeightMm(sumBodyFont) + sumBodyPadY * 2) + 0.2;
    const sumGapTop = compact ? 3.2 : 4.5;
    const sumBoxTotalH = sumBarH + sumHeadExactH + 3 * sumBodyExactH;

    return {
      barH,
      headFont,
      headPadY,
      headMinH,
      footFont,
      footPadY,
      footMinH,
      headerFootH,
      halfGap,
      dividerGapH,
      sumBarH,
      sumHeadFont,
      sumHeadPadY,
      sumHeadMinH,
      sumBodyFont,
      sumBodyMinH,
      sumBodyPadY,
      sumGapTop,
      sumBoxTotalH,
    };
  };

  const drawClassBlock = (
    kelas: KelasName,
    startY: number,
    targetRowH: number,
    compactHeader: boolean,
    forcedBodyFont?: number
  ): number => {
    const clsStudents = getActiveClassStudents(kelas);
    const rec = attendanceMap[kelas];
    const holidays = HARI_PERSEKOLAHAN.map((_, i) =>
      isHolidayWeek || Boolean(dayHolidayLabels?.[i]) || Boolean(rec?.dayHolidays?.[i])
    );

    const m = getLayoutMetrics(compactHeader);

    // Header bar
    doc.setFillColor(241, 245, 249);
    doc.setDrawColor(15, 23, 42);
    doc.setLineWidth(0.32);
    doc.rect(marginLeft, startY, contentWidth, m.barH, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(compactHeader ? 8.6 : 9.4);
    doc.setTextColor(15, 23, 42);
    doc.text(
      isHolidayWeek
        ? `KELAS: ${kelas.toUpperCase()}  —  ${cleanHoliday.toUpperCase()}`
        : `KELAS: ${kelas.toUpperCase()}`,
      marginLeft + 2.8,
      startY + m.barH * 0.68
    );

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(compactHeader ? 7.8 : 8.8);
    doc.setTextColor(51, 65, 85);
    doc.text(
      `Bil. Murid: ${clsStudents.length} orang`,
      pageWidth - marginRight - 2.8,
      startY + m.barH * 0.68,
      { align: 'right' }
    );

    const dayHeaders = HARI_PERSEKOLAHAN.map(
      (h, i) => `${h.slice(0, 3).toUpperCase()}\n${formatTarikhPendek(dayDates[i])}`
    );

    // Strictly render ONLY rows with actual active student names (no blank rows)
    const bodyRows =
      clsStudents.length > 0
        ? clsStudents.map((stu, idx) => [
            String(idx + 1),
            stu.nama,
            ...HARI_PERSEKOLAHAN.map((_, i) => (holidays[i] ? 'CUTI' : '')),
          ])
        : [
            [
              '-',
              'Tiada murid aktif berdaftar',
              ...HARI_PERSEKOLAHAN.map((_, i) => (holidays[i] ? 'CUTI' : '')),
            ],
          ];

    const footRows = [
      [
        { content: 'Jumlah Murid Hadir', colSpan: 2, styles: { halign: 'right' as const } },
        ...HARI_PERSEKOLAHAN.map((_, i) => (holidays[i] ? 'CUTI' : '')),
      ],
      [
        { content: 'Jumlah Murid Tidak Hadir', colSpan: 2, styles: { halign: 'right' as const } },
        ...HARI_PERSEKOLAHAN.map((_, i) => (holidays[i] ? 'CUTI' : '')),
      ],
    ];

    // Keep 9pt whenever physically possible on 1 A4 page; only shrink slightly if many rows require it
    const maxFontForRow = ((Math.max(2.6, targetRowH - 0.5)) * doc.internal.scaleFactor) / 1.15;
    const baseFont = forcedBodyFont ?? 9;
    const bodyFontSize = Math.max(6.2, Math.min(baseFont, Number(maxFontForRow.toFixed(2))));
    const actualLineH = lineHeightMm(bodyFontSize);
    const bodyPadY = Math.max(0.2, Math.min(2.6, (targetRowH - actualLineH - 0.15) / 2));

    autoTable(doc, {
      startY: startY + m.barH,
      margin: { left: marginLeft, right: marginRight, top: 6, bottom: 11 },
      tableWidth: contentWidth,
      rowPageBreak: 'avoid',
      head: [['Bil', 'Senarai Nama Murid', ...dayHeaders]],
      body: bodyRows,
      foot: footRows,
      theme: 'grid',
      styles: {
        font: 'helvetica',
        fontSize: bodyFontSize,
        cellPadding: { top: bodyPadY, right: 1.6, bottom: bodyPadY, left: 2 },
        lineColor: [15, 23, 42],
        lineWidth: 0.25,
        textColor: [15, 23, 42],
        minCellHeight: targetRowH,
        overflow: 'ellipsize',
        valign: 'middle',
      },
      headStyles: {
        fillColor: [248, 250, 252],
        textColor: [15, 23, 42],
        fontStyle: 'bold',
        fontSize: m.headFont,
        halign: 'center',
        cellPadding: { top: m.headPadY, right: 1, bottom: m.headPadY, left: 1 },
        minCellHeight: m.headMinH,
      },
      footStyles: {
        fillColor: [248, 250, 252],
        textColor: [15, 23, 42],
        fontStyle: 'bold',
        fontSize: m.footFont,
        minCellHeight: m.footMinH,
        cellPadding: { top: m.footPadY, right: 1.8, bottom: m.footPadY, left: 1.8 },
      },
      columnStyles: {
        0: { cellWidth: 10, halign: 'center' },
        1: { cellWidth: 108, halign: 'left' },
        2: { cellWidth: 12, halign: 'center' },
        3: { cellWidth: 12, halign: 'center' },
        4: { cellWidth: 12, halign: 'center' },
        5: { cellWidth: 12, halign: 'center' },
        6: { cellWidth: 12, halign: 'center' },
      },
      didParseCell: (data) => {
        if (data.section === 'head' && data.column.index === 1) {
          data.cell.styles.halign = 'left';
        }
        if (data.section === 'body' && data.column.index >= 2) {
          const dayIdx = data.column.index - 2;
          if (holidays[dayIdx]) {
            data.cell.styles.fillColor = [241, 245, 249];
            data.cell.styles.fontSize = Math.min(6.5, bodyFontSize);
            data.cell.styles.textColor = [71, 85, 105];
            data.cell.styles.fontStyle = 'bold';
          }
        }
        if (data.section === 'foot' && data.column.index >= 2) {
          const dayIdx = data.column.index - 2;
          if (holidays[dayIdx]) {
            data.cell.styles.fontSize = 6.5;
            data.cell.styles.textColor = [71, 85, 105];
          }
        }
        if (data.section === 'body' && data.column.index === 1) {
          if (clsStudents.length === 0) {
            data.cell.styles.fontStyle = 'italic';
            data.cell.styles.textColor = [100, 116, 139];
            data.cell.styles.fontSize = bodyFontSize;
          } else {
            // Keep size 9pt whenever it fits on 1 line; gently shrink only very long names
            const text = String(data.cell.raw || '');
            doc.setFont('helvetica', 'normal');
            doc.setFontSize(bodyFontSize);
            const maxW = 103.5;
            const w = doc.getTextWidth(text);
            if (w > maxW) {
              const fitted = Math.max(6.2, Number(((bodyFontSize * maxW) / w).toFixed(1)));
              data.cell.styles.fontSize = fitted;
            }
          }
        }
      },
    });

    return (
      (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ??
      startY + 95
    );
  };

  // Precompute ONE uniform row height & font size for ALL 6 classes, matching Page 3 (Saujana 5 & 6 + Rumusan)
  const footLineY = pageHeight - 11; // 286mm
  const footTextY = pageHeight - 7; // 290mm
  const safeBottomY = footLineY - 2.5; // 283.5mm — strictly above footer line & autoTable break
  const estimatedTopY = 29.0; // exact compact drawLetterhead return Y
  const minComfortable9pt = lineHeightMm(9) + 1.05; // ~4.70mm

  const computeTightestRowH = (compact: boolean) => {
    const metrics = getLayoutMetrics(compact);
    let minH = 12.2; // Match Saujana 6 (Page 3) upper cap across all 6 classes
    KELAS_PAIRS.forEach(([kA, kB], idx) => {
      const last = idx === KELAS_PAIRS.length - 1;
      const cA = Math.max(1, getActiveClassStudents(kA).length);
      const cB = Math.max(1, getActiveClassStudents(kB).length);
      const tot = cA + cB;
      const sumRes = last ? metrics.sumGapTop + metrics.sumBoxTotalH : 0;
      const avail =
        safeBottomY - (estimatedTopY + 1) - sumRes - metrics.headerFootH * 2 - metrics.dividerGapH;
      minH = Math.min(minH, avail / tot);
    });
    return minH;
  };

  const uniformCompact = computeTightestRowH(false) < minComfortable9pt;
  const uniformRawRowH = Math.max(3.0, computeTightestRowH(uniformCompact));
  const uniformRowH = Number(Math.floor(uniformRawRowH * 100) / 100);
  const uniformMaxFont = ((Math.max(2.6, uniformRowH - 0.5)) * doc.internal.scaleFactor) / 1.15;
  const uniformBodyFont = Math.max(6.2, Math.min(9, Number(uniformMaxFont.toFixed(2))));

  KELAS_PAIRS.forEach(([kelasA, kelasB], pageIdx) => {
    if (pageIdx > 0) doc.addPage();
    const isLastPage = pageIdx === KELAS_PAIRS.length - 1;

    const topY = drawLetterhead(
      doc,
      'REKOD KEHADIRAN MURID',
      `${isHolidayWeek ? cleanHoliday.toUpperCase() : `Minggu ${minggu}`} · ${formatTarikhMelayu(dayDates[0])} hingga ${formatTarikhMelayu(dayDates[4])} · ${kelasA} & ${kelasB} (Muka Surat ${pageIdx + 1}/3)`,
      logos,
      true,
      marginLeft,
      marginRight
    );

    const countB = Math.max(1, getActiveClassStudents(kelasB).length);
    const useCompact = uniformCompact;
    const m = getLayoutMetrics(useCompact);
    const summaryReservedH = isLastPage ? m.sumGapTop + m.sumBoxTotalH : 0;
    const rowH = uniformRowH;
    const pageBodyFont = uniformBodyFont;

    const afterA = drawClassBlock(kelasA, topY + 1, rowH, useCompact, pageBodyFont);

    // Ensure Class B + optional Page 3 summary strictly fit inside safeBottomY
    const minDivY = afterA + m.halfGap;
    const maxBStart = safeBottomY - summaryReservedH - m.headerFootH - countB * rowH;
    let divY = minDivY;
    if (!isLastPage) {
      const targetBStart = safeBottomY - m.headerFootH - countB * rowH;
      const balancedBStart = Math.max(minDivY + m.halfGap, Math.min(targetBStart, maxBStart));
      divY = Math.max(minDivY, (afterA + balancedBStart) / 2);
    }
    const startYB = Math.min(
      Math.max(minDivY + m.halfGap, divY + m.halfGap),
      Math.max(minDivY + 1.5, maxBStart)
    );
    const drawDivY = Math.max(afterA + 1.5, (afterA + startYB) / 2);

    // Subtle dashed spacer line (NO text)
    doc.setDrawColor(148, 163, 184);
    doc.setLineDashPattern([1.8, 1.5], 0);
    doc.setLineWidth(0.25);
    doc.line(marginLeft, drawDivY, pageWidth - marginRight, drawDivY);
    doc.setLineDashPattern([], 0);

    // Re-clamp Class B row height only if needed to guarantee zero page overflow
    const remainingForBRows = safeBottomY - startYB - summaryReservedH - m.headerFootH;
    const rowHB = Math.max(
      2.8,
      Math.min(rowH, Number((Math.floor((remainingForBRows / countB) * 100) / 100)))
    );

    const y = drawClassBlock(kelasB, startYB, rowHB, useCompact, pageBodyFont);

    if (isLastPage) {
      // Rumusan Keseluruhan Harian PPKI — placed cleanly after Saujana 6 on Page 3
      const allDayHolidays = HARI_PERSEKOLAHAN.map(
        (_, i) =>
          isHolidayWeek ||
          Boolean(dayHolidayLabels?.[i]) ||
          KELAS_LIST.every((k) => Boolean(attendanceMap[k]?.dayHolidays?.[i]))
      );
      const maxSummaryStartY = safeBottomY - m.sumBoxTotalH;
      const summaryStartY = Math.min(maxSummaryStartY, y + m.sumGapTop);

      doc.setFillColor(241, 245, 249);
      doc.setDrawColor(15, 23, 42);
      doc.setLineWidth(0.32);
      doc.rect(marginLeft, summaryStartY, contentWidth, m.sumBarH, 'FD');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(useCompact ? 8.4 : 9.2);
      doc.setTextColor(15, 23, 42);
      doc.text(
        isHolidayWeek
          ? `RUMUSAN KESELURUHAN HARIAN PPKI — CATATAN: ${cleanHoliday.toUpperCase()}`
          : `RUMUSAN KESELURUHAN HARIAN PPKI (SAUJANA 1 HINGGA SAUJANA 6 — MINGGU ${minggu})`,
        marginLeft + 2.8,
        summaryStartY + m.sumBarH * 0.68
      );

      const summaryDayHeaders = HARI_PERSEKOLAHAN.map(
        (h, i) => `${h.slice(0, 3).toUpperCase()}\n${formatTarikhPendek(dayDates[i])}`
      );

      autoTable(doc, {
        startY: summaryStartY + m.sumBarH,
        margin: { left: marginLeft, right: marginRight, top: 6, bottom: 11 },
        tableWidth: contentWidth,
        rowPageBreak: 'avoid',
        head: [['Perkara', ...summaryDayHeaders]],
        body: [
          ['Jumlah Murid Hadir', ...allDayHolidays.map((hol) => (hol ? 'CUTI' : ''))],
          ['Jumlah Murid Tidak Hadir', ...allDayHolidays.map((hol) => (hol ? 'CUTI' : ''))],
          ['Peratus Kehadiran Murid (%)', ...allDayHolidays.map((hol) => (hol ? 'CUTI' : '%'))],
        ],
        theme: 'grid',
        styles: {
          font: 'helvetica',
          fontSize: m.sumBodyFont,
          lineColor: [15, 23, 42],
          lineWidth: 0.25,
          textColor: [15, 23, 42],
          valign: 'middle',
          cellPadding: { top: m.sumBodyPadY, right: 1.6, bottom: m.sumBodyPadY, left: 2.2 },
        },
        headStyles: {
          fillColor: [248, 250, 252],
          textColor: [15, 23, 42],
          fontStyle: 'bold',
          fontSize: m.sumHeadFont,
          halign: 'center',
          cellPadding: { top: m.sumHeadPadY, right: 1, bottom: m.sumHeadPadY, left: 1 },
          minCellHeight: m.sumHeadMinH,
        },
        bodyStyles: {
          minCellHeight: m.sumBodyMinH,
          fillColor: [255, 255, 255],
        },
        columnStyles: {
          0: { cellWidth: 118, halign: 'left', fontStyle: 'bold' },
          1: { cellWidth: 12, halign: 'center' },
          2: { cellWidth: 12, halign: 'center' },
          3: { cellWidth: 12, halign: 'center' },
          4: { cellWidth: 12, halign: 'center' },
          5: { cellWidth: 12, halign: 'center' },
        },
        didParseCell: (data) => {
          if (data.section === 'head' && data.column.index === 0) {
            data.cell.styles.halign = 'left';
          }
          if (data.section === 'body' && data.column.index >= 1) {
            const isHolCell = allDayHolidays[data.column.index - 1];
            if (isHolCell) {
              data.cell.styles.fillColor = [241, 245, 249];
              data.cell.styles.fontSize = 6.5;
              data.cell.styles.fontStyle = 'bold';
              data.cell.styles.textColor = [71, 85, 105];
              data.cell.styles.halign = 'center';
            } else if (data.row.index === 2) {
              data.cell.styles.halign = 'right';
              data.cell.styles.textColor = [100, 116, 139];
              data.cell.styles.fontStyle = 'bold';
            }
          }
        },
      });
    }

    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.2);
    doc.line(marginLeft, footLineY, pageWidth - marginRight, footLineY);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(partialHolidayNote && !isHolidayWeek ? 6.2 : 7.2);
    doc.setTextColor(71, 85, 105);
    doc.text(
      isHolidayWeek
        ? `Catatan: ${cleanHoliday} (Pengisian kehadiran dibekukan)`
        : partialHolidayNote
        ? partialHolidayNote
        : 'Petunjuk: ( / ) Hadir · ( 0 ) Tidak Hadir · ( S ) Sakit/MC · ( C ) Cuti Bersebab',
      marginLeft,
      footTextY,
      { maxWidth: contentWidth - 28 }
    );
    doc.text(`Muka Surat ${pageIdx + 1}/3`, pageWidth - marginRight, footTextY, {
      align: 'right',
    });
  });

  const safeSlug = isHolidayWeek
    ? cleanHoliday.replace(/[^a-zA-Z0-9]+/g, '_')
    : `Minggu_${minggu}`;
  doc.save(`Rekod_Kehadiran_${safeSlug}_${weekStartDate}.pdf`);
}

// ============================================================================
// 2. LAPORAN GURU BERTUGAS (Harian & Gabungan Mingguan Ahad–Khamis)
// ============================================================================
function splitNamedLines(raw: string, maxSlots = 3): string[] {
  const cleaned = (raw || '')
    .split(/[\r\n;]+/)
    .flatMap((part) => (part.includes(',') ? part.split(',') : [part]))
    .map((s) => s.trim().replace(/^\d+[\.\)\-]\s*/, '').trim())
    .filter(Boolean);

  const slots: string[] = [];
  for (let i = 0; i < maxSlots; i++) {
    if (i === maxSlots - 1 && cleaned.length > maxSlots) {
      slots.push(cleaned.slice(i).join(' / '));
    } else {
      slots.push(cleaned[i] || '');
    }
  }
  return slots;
}

function renderDutyReportPage(
  doc: jsPDF,
  report: Omit<DutyReportRecord, 'id' | 'schoolCode' | 'ownerId' | 'createdAt' | 'updatedAt'>,
  logos: LoadedLogos,
  holidayLabel?: string
): void {
  const pageWidth = doc.internal.pageSize.getWidth(); // 210mm
  const pageHeight = doc.internal.pageSize.getHeight(); // 297mm
  const marginX = 22; // Comb-binding margin on left
  const marginRight = 10;
  const contentWidth = pageWidth - marginX - marginRight; // 178mm
  const centerX = marginX + contentWidth / 2; // 111mm
  const halfW = contentWidth / 2; // 89mm
  const cleanHoliday = (holidayLabel || '').trim();
  const isHolidayWeek = Boolean(cleanHoliday);

  const isBlankSlot =
    !isHolidayWeek &&
    report.status === 'draf' &&
    !report.guruBertugas1.trim() &&
    !report.guruBertugas2.trim() &&
    !report.ppmBertugas.trim() &&
    !report.guruTidakHadir.trim() &&
    !report.ppmTidakHadir.trim() &&
    !report.ulasanDisiplin.trim() &&
    !report.ulasanKebersihan.trim() &&
    !report.halHalLain.trim() &&
    !report.disediakanOleh.trim() &&
    !report.tahapDisiplin &&
    !report.tahapKebersihan &&
    report.jumlahKedatanganHariIni === 0;

  // Header Letterhead — NO subtitle and NO status text beneath title
  const topY = 7.5;
  const logoSize = 15;
  if (logos.school) {
    try {
      doc.addImage(logos.school, 'JPEG', marginX, topY, logoSize, logoSize);
    } catch {
      // Skip invalid image
    }
  }
  if (logos.ts25) {
    try {
      doc.addImage(logos.ts25, 'JPEG', pageWidth - marginRight - logoSize, topY, logoSize, logoSize);
    } catch {
      // Skip invalid image
    }
  }

  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11.2);
  doc.text(SCHOOL_INFO.nama.toUpperCase(), centerX, topY + 4.6, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.8);
  doc.setTextColor(51, 65, 85);
  doc.text(SCHOOL_INFO.alamat, centerX, topY + 8.7, { align: 'center' });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(15, 23, 42);
  doc.text(SCHOOL_INFO.program, centerX, topY + 12.8, { align: 'center' });

  const ruleY = topY + logoSize + 1.6;
  doc.setDrawColor(15, 23, 42);
  doc.setLineWidth(0.65);
  doc.line(marginX, ruleY, pageWidth - marginRight, ruleY);
  doc.setLineWidth(0.2);
  doc.line(marginX, ruleY + 0.9, pageWidth - marginRight, ruleY + 0.9);

  let y = ruleY + 6;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11.5);
  doc.setTextColor(15, 23, 42);
  doc.text('LAPORAN GURU BERTUGAS MINGGUAN', centerX, y, { align: 'center' });
  y += 3.5;

  // Holiday banner only when holiday week (DO NOT fill holiday text into Guru/PPM Bertugas!)
  if (isHolidayWeek) {
    doc.setFillColor(241, 245, 249);
    doc.setDrawColor(15, 23, 42);
    doc.setLineWidth(0.3);
    doc.rect(marginX, y, contentWidth, 6, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.8);
    doc.setTextColor(15, 23, 42);
    doc.text(
      `CATATAN MINGGU CUTI SEKOLAH: ${cleanHoliday.toUpperCase()}`,
      centerX,
      y + 4.1,
      { align: 'center' }
    );
    y += 7.6;
  }

  // Row 1: Hari | Val | Tarikh | Val (date ONLY) | Minggu | Val (separate box!)
  autoTable(doc, {
    startY: y,
    margin: { left: marginX, right: marginRight },
    tableWidth: contentWidth,
    body: [
      [
        { content: 'Hari', styles: { fillColor: [241, 245, 249], fontStyle: 'bold', halign: 'center' } },
        { content: report.hari, styles: { fontStyle: 'bold', halign: 'center' } },
        { content: 'Tarikh', styles: { fillColor: [241, 245, 249], fontStyle: 'bold', halign: 'center' } },
        { content: formatTarikhMelayu(report.tarikh), styles: { fontStyle: 'bold', halign: 'center' } },
        { content: 'Minggu', styles: { fillColor: [241, 245, 249], fontStyle: 'bold', halign: 'center' } },
        {
          content: isHolidayWeek ? 'CUTI' : String(report.minggu),
          styles: { fontStyle: 'bold', halign: 'center' },
        },
      ],
    ],
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 8.4,
      lineColor: [15, 23, 42],
      lineWidth: 0.25,
      textColor: [15, 23, 42],
      cellPadding: { top: 1.8, right: 2, bottom: 1.8, left: 2 },
      valign: 'middle',
      minCellHeight: 7.2,
    },
    columnStyles: {
      0: { cellWidth: 16 },
      1: { cellWidth: 26 },
      2: { cellWidth: 16 },
      3: { cellWidth: 68 },
      4: { cellWidth: 20 },
      5: { cellWidth: 32 },
    },
  });

  y = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? y + 7.2;

  // Paired Side-by-Side Box Helper (Left 93mm | Right 93mm)
  const drawPairedBox = (
    leftTitle: string,
    leftSlots: string[],
    rightTitle: string,
    rightSlots: string[],
    lineHeight = 5.6
  ) => {
    const headH = 5.4;
    const maxSlots = Math.max(leftSlots.length, rightSlots.length);
    const bodyH = maxSlots * lineHeight + 2.2;

    // Header row
    doc.setFillColor(241, 245, 249);
    doc.setDrawColor(15, 23, 42);
    doc.setLineWidth(0.25);
    doc.rect(marginX, y, halfW, headH, 'FD');
    doc.rect(marginX + halfW, y, halfW, headH, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.6);
    doc.setTextColor(15, 23, 42);
    doc.text(leftTitle, marginX + 2.5, y + 3.7);
    doc.text(rightTitle, marginX + halfW + 2.5, y + 3.7);

    // Body boxes
    doc.setFillColor(255, 255, 255);
    doc.rect(marginX, y + headH, halfW, bodyH, 'FD');
    doc.rect(marginX + halfW, y + headH, halfW, bodyH, 'FD');

    const drawSlots = (startX: number, slots: string[]) => {
      slots.forEach((entry, idx) => {
        const baseY = y + headH + 1 + (idx + 1) * lineHeight - 1.3;
        const numX = startX + 2.5;
        const textX = numX + 5;
        const lineEndX = startX + halfW - 3;

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(7.9);
        doc.setTextColor(51, 65, 85);
        doc.text(`${idx + 1}.`, numX, baseY);

        if (entry) {
          doc.setFont('helvetica', 'normal');
          doc.setFontSize(7.9);
          doc.setTextColor(15, 23, 42);
          const clipped = doc.splitTextToSize(entry, lineEndX - textX) as string[];
          doc.text(clipped[0] || '', textX, baseY);
        } else {
          doc.setDrawColor(148, 163, 184);
          doc.setLineWidth(0.18);
          doc.setLineDashPattern([0.8, 1.1], 0);
          doc.line(textX, baseY + 0.5, lineEndX, baseY + 0.5);
          doc.setLineDashPattern([], 0);
        }
      });
    };

    drawSlots(marginX, leftSlots);
    drawSlots(marginX + halfW, rightSlots);

    y += headH + bodyH;
  };

  // Never prefill holiday text into Guru Bertugas / PPM Bertugas / Tidak Hadir!
  const guruSlots = [report.guruBertugas1.trim(), report.guruBertugas2.trim()];
  const ppmSlots = splitNamedLines(report.ppmBertugas, 3);
  const guruAbsentSlots = splitNamedLines(report.guruTidakHadir, 3);
  const ppmAbsentSlots = splitNamedLines(report.ppmTidakHadir, 3);

  // Pair 1: Guru Bertugas (Left) | PPM Bertugas (Right)
  drawPairedBox(
    'GURU BERTUGAS (2 ORANG)',
    guruSlots,
    'PPM BERTUGAS (3 ORANG)',
    ppmSlots,
    5.6
  );

  // Pair 2: Guru Tidak Hadir (Left) | PPM Tidak Hadir (Right)
  drawPairedBox(
    'GURU TIDAK HADIR / SEBAB',
    guruAbsentSlots,
    'PPM TIDAK HADIR / SEBAB',
    ppmAbsentSlots,
    5.6
  );

  // Teacher & PPM Attendance Summary Row aligned exactly to the 89mm | 89mm split
  autoTable(doc, {
    startY: y,
    margin: { left: marginX, right: marginRight },
    tableWidth: contentWidth,
    body: [
      [
        {
          content: 'Jumlah Kehadiran Guru',
          styles: { fillColor: [241, 245, 249], fontStyle: 'bold' },
        },
        {
          content: isHolidayWeek
            ? 'CUTI'
            : isBlankSlot
            ? `_____ / ${report.jumlahPenuhGuru}`
            : `${report.jumlahKehadiranGuru} / ${report.jumlahPenuhGuru}`,
          styles: { fontStyle: 'bold', halign: 'center' },
        },
        {
          content: 'Jumlah Kehadiran PPM',
          styles: { fillColor: [241, 245, 249], fontStyle: 'bold' },
        },
        {
          content: isHolidayWeek
            ? 'CUTI'
            : isBlankSlot
            ? `_____ / ${report.jumlahPenuhPpm}`
            : `${report.jumlahKehadiranPpm} / ${report.jumlahPenuhPpm}`,
          styles: { fontStyle: 'bold', halign: 'center' },
        },
      ],
    ],
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 8.1,
      lineColor: [15, 23, 42],
      lineWidth: 0.25,
      textColor: [15, 23, 42],
      cellPadding: 1.8,
      valign: 'middle',
      minCellHeight: 7.5,
    },
    columnStyles: {
      0: { cellWidth: 44.5 },
      1: { cellWidth: 44.5 },
      2: { cellWidth: 44.5 },
      3: { cellWidth: 44.5 },
    },
  });

  y = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? y + 7.5;

  // Section 2: Statistik Kehadiran Pelajar (Jumlah Penuh Pelajar ALWAYS BLANK for manual entry!)
  y += 3.5;
  doc.setFillColor(15, 23, 42);
  doc.rect(marginX, y, contentWidth, 5.8, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.1);
  doc.setTextColor(255, 255, 255);
  doc.text('STATISTIK KEHADIRAN PELAJAR', marginX + 3, y + 4);

  autoTable(doc, {
    startY: y + 5.8,
    margin: { left: marginX, right: marginRight },
    tableWidth: contentWidth,
    head: [
      [
        'Jumlah Penuh Pelajar',
        'Kedatangan Hari Ini',
        'Pelajar Tidak Hadir',
        'Peratus Kehadiran (%)',
      ],
    ],
    body: [
      isHolidayWeek
        ? ['CUTI', 'CUTI', 'CUTI', 'CUTI']
        : [
            '', // Always blank — filled in manually
            isBlankSlot ? '' : String(report.jumlahKedatanganHariIni),
            isBlankSlot ? '' : String(report.jumlahPelajarTidakHadir),
            isBlankSlot ? '%' : `${report.peratusKehadiranPelajar.toFixed(1)}%`,
          ],
    ],
    theme: 'grid',
    styles: {
      font: 'helvetica',
      lineColor: [15, 23, 42],
      lineWidth: 0.25,
      halign: 'center',
      valign: 'middle',
    },
    headStyles: {
      fillColor: [241, 245, 249],
      textColor: [15, 23, 42],
      fontStyle: 'bold',
      fontSize: 7.5,
      cellPadding: 1.7,
    },
    bodyStyles: {
      fontStyle: 'bold',
      fontSize: 11.5,
      textColor: [15, 23, 42],
      cellPadding: 2.5,
      minCellHeight: 10.5,
    },
    columnStyles: {
      0: { cellWidth: 44.5 },
      1: { cellWidth: 44.5 },
      2: { cellWidth: 44.5 },
      3: { cellWidth: 44.5 },
    },
  });

  y = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? y + 22.5;

  // Section 3: Laporan Guru Bertugas — LARGE spacious writing boxes fitting cleanly on 1 A4 page!
  y += 3.5;
  doc.setFillColor(15, 23, 42);
  doc.rect(marginX, y, contentWidth, 5.8, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.1);
  doc.setTextColor(255, 255, 255);
  doc.text('LAPORAN GURU BERTUGAS', marginX + 3, y + 4);
  y += 5.8;

  // Dynamically allocate ALL remaining page space equally across the 3 review boxes
  // while keeping signature block STRICTLY outside the closed box with >= 8mm gap & 1 day = 1 page!
  const footerLineY = pageHeight - 10; // 287mm
  const sigTotalH = 23.5; // label -> dotted line -> name -> role
  const sigGap = 8; // generous whitespace outside the closed box
  const availableForReport = Math.max(96, footerLineY - 4 - sigTotalH - sigGap - y);
  // Fixed overhead inside the 3 boxes: (6 + 8.5) + (6 + 8.5) + (6 + 3.2) = 38.2mm
  const totalInnerWritingH = Math.max(60, availableForReport - 38.2);
  const perBoxWritingH = Math.floor((totalInnerWritingH / 3) * 10) / 10;

  const boxStartY = y;
  const drawReviewBox = (
    heading: string,
    text: string,
    writingHeight: number,
    tickLabel?: string,
    tickValue?: TahapRating
  ) => {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.2);
    const displayText = isHolidayWeek
      ? text || `Cuti Sekolah: ${cleanHoliday}`
      : text || (isBlankSlot ? '' : '-');
    const wrapped = displayText
      ? (doc.splitTextToSize(displayText, contentWidth - 11) as string[])
      : [];
    const maxLinesFit = Math.max(1, Math.floor((writingHeight - 4) / 3.9));
    const linesToDraw = wrapped.slice(0, maxLinesFit);
    const rowTotalHeight = 6 + writingHeight + (tickLabel ? 8.5 : 3.2);

    doc.setDrawColor(15, 23, 42);
    doc.setLineWidth(0.25);
    doc.rect(marginX, y, contentWidth, rowTotalHeight);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.2);
    doc.setTextColor(15, 23, 42);
    doc.text(heading, marginX + 3.5, y + 4.2);

    doc.setDrawColor(148, 163, 184);
    doc.setLineWidth(0.2);
    doc.rect(marginX + 3.5, y + 5.8, contentWidth - 7, writingHeight);

    if (linesToDraw.length > 0) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.1);
      doc.setTextColor(30, 41, 59);
      doc.text(linesToDraw, marginX + 5.5, y + 9.8);
    }

    if (tickLabel) {
      drawTickRow(doc, tickLabel, tickValue || '', marginX + 3.5, y + 7.8 + writingHeight);
    }

    y += rowTotalHeight;
  };

  drawReviewBox(
    '1. Disiplin Pelajar : Ulasan',
    report.ulasanDisiplin,
    perBoxWritingH,
    'Tahap Keseluruhan Disiplin :',
    report.tahapDisiplin
  );
  drawReviewBox(
    '2. Kebersihan : Ulasan',
    report.ulasanKebersihan,
    perBoxWritingH,
    'Tahap Kebersihan Keseluruhan Kelas :',
    report.tahapKebersihan
  );
  drawReviewBox('3. Hal-hal lain :', report.halHalLain, perBoxWritingH);

  // Re-stroke bold outer frame around Laporan Guru Bertugas so box closure is crisp & unmistakable
  doc.setDrawColor(15, 23, 42);
  doc.setLineWidth(0.32);
  doc.rect(marginX, boxStartY, contentWidth, y - boxStartY);

  // Signature block — STRICTLY OUTSIDE and BELOW the closed Laporan Guru Bertugas box (same page!)
  const sigY = y + sigGap;
  const colGap = 20;
  const colW = (contentWidth - colGap) / 2;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.3);
  doc.setTextColor(15, 23, 42);
  doc.text('Laporan disediakan oleh :', marginX, sigY);
  doc.text('Laporan Disemak oleh :', marginX + colW + colGap, sigY);

  doc.setDrawColor(30, 41, 59);
  doc.setLineDashPattern([0.8, 1], 0);
  doc.setLineWidth(0.25);
  doc.line(marginX, sigY + 14.5, marginX + colW, sigY + 14.5);
  doc.line(marginX + colW + colGap, sigY + 14.5, pageWidth - marginRight, sigY + 14.5);
  doc.setLineDashPattern([], 0);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.1);
  doc.setTextColor(15, 23, 42);
  doc.text(
    `(${report.disediakanOleh || '............................................'})`,
    marginX,
    sigY + 19
  );
  doc.text(
    `(${report.disemakOleh || '............................................'})`,
    marginX + colW + colGap,
    sigY + 19
  );

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.3);
  doc.setTextColor(71, 85, 105);
  doc.text('Guru Bertugas PPKI', marginX, sigY + 22.8);
  doc.text('Penolong Kanan PPKI / Pentadbir', marginX + colW + colGap, sigY + 22.8);

  // Clean formal bottom footer
  const footY = pageHeight - 6.8;
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.2);
  doc.line(marginX, footerLineY, pageWidth - marginRight, footerLineY);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.8);
  doc.setTextColor(100, 116, 139);
  doc.text(`${SCHOOL_INFO.program} · ${SCHOOL_INFO.namaRingkas}`, marginX, footY);
  doc.text('Dokumen Rasmi Sekolah', pageWidth - marginX, footY, { align: 'right' });
}

export async function exportDutyReportPdf(
  report: Omit<DutyReportRecord, 'id' | 'schoolCode' | 'ownerId' | 'createdAt' | 'updatedAt'>,
  holidayLabel?: string
): Promise<void> {
  const logos = await loadOfficialLogos();
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  renderDutyReportPage(doc, report, logos, holidayLabel);
  const cleanHoliday = (holidayLabel || '').trim();
  const tag = cleanHoliday
    ? cleanHoliday.replace(/[^a-zA-Z0-9]+/g, '_')
    : `M${report.minggu}`;
  doc.save(`Laporan_Guru_Bertugas_${tag}_${report.hari}_${report.tarikh}.pdf`);
}

export async function exportWeeklyDutyReportsPdf(
  weekNum: number,
  reports: Array<Omit<DutyReportRecord, 'id' | 'schoolCode' | 'ownerId' | 'createdAt' | 'updatedAt'>>,
  holidayLabel?: string,
  dayHolidayLabels?: (string | null)[]
): Promise<void> {
  if (reports.length === 0) return;
  const logos = await loadOfficialLogos();
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const sorted = [...reports].sort(
    (a, b) => HARI_PERSEKOLAHAN.indexOf(a.hari) - HARI_PERSEKOLAHAN.indexOf(b.hari)
  );
  sorted.forEach((rep, idx) => {
    if (idx > 0) doc.addPage();
    const dayIdx = HARI_PERSEKOLAHAN.indexOf(rep.hari);
    const perDayHoliday = dayIdx >= 0 ? dayHolidayLabels?.[dayIdx] || undefined : undefined;
    renderDutyReportPage(doc, rep, logos, holidayLabel || perDayHoliday);
  });
  const cleanHoliday = (holidayLabel || '').trim();
  const tag = cleanHoliday
    ? cleanHoliday.replace(/[^a-zA-Z0-9]+/g, '_')
    : `Minggu_${weekNum}`;
  doc.save(`Laporan_Guru_Bertugas_${tag}.pdf`);
}

// ============================================================================
// 3. PANGKALAN DATA MURID (A4 Portrait)
// ============================================================================
export async function exportStudentsPdf(
  students: StudentRecord[],
  filterKelas: 'Semua' | KelasName = 'Semua',
  preserveOrder = false,
  maskNoKp = false
): Promise<void> {
  const logos = await loadOfficialLogos();
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 12;

  const baseFiltered = students.filter((s) => filterKelas === 'Semua' || s.kelas === filterKelas);
  const filtered = preserveOrder
    ? baseFiltered
    : [...baseFiltered].sort((a, b) => {
        if (a.kelas !== b.kelas) return a.kelas.localeCompare(b.kelas, 'ms');
        return a.nama.localeCompare(b.nama, 'ms');
      });

  const lelaki = filtered.filter((s) => s.jantina === 'L').length;
  const perempuan = filtered.filter((s) => s.jantina === 'P').length;

  const startY = drawLetterhead(
    doc,
    'SENARAI PANGKALAN DATA MURID PPKI',
    `${filterKelas === 'Semua' ? 'Semua Kelas (Saujana 1 – Saujana 6)' : `Kelas: ${filterKelas}`} · Jumlah: ${filtered.length} murid (L: ${lelaki} · P: ${perempuan})`,
    logos,
    false
  );

  autoTable(doc, {
    startY: startY + 2,
    margin: { left: marginX, right: marginX, bottom: 16 },
    head: [['Bil', 'Nama Murid', 'Kelas', 'Jantina', 'No. KP', 'Tarikh Lahir', 'Umur', 'Kategori OKU']],
    body:
      filtered.length === 0
        ? [['-', 'Tiada rekod murid untuk paparan ini.', '-', '-', '-', '-', '-', '-']]
        : filtered.map((s, idx) => {
            const effectiveDob = getEffectiveDob(s.tarikhLahir, s.noKp);
            const age = getEffectiveAge(s.tarikhLahir, s.noKp);
            const rawIc = formatNoKp(s.noKp);
            return [
              String(idx + 1),
              s.nama,
              s.kelas,
              s.jantina === 'L' ? 'Lelaki' : 'Perempuan',
              rawIc ? (maskNoKp ? '******-**-****' : rawIc) : '-',
              formatTarikhLahir(effectiveDob),
              age !== null ? `${age} thn` : '-',
              s.kategoriOku || '-',
            ];
          }),
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 7.2,
      cellPadding: 1.8,
      lineColor: [15, 23, 42],
      lineWidth: 0.22,
      textColor: [15, 23, 42],
      valign: 'middle',
    },
    headStyles: {
      fillColor: [241, 245, 249],
      textColor: [15, 23, 42],
      fontStyle: 'bold',
      fontSize: 7.2,
      halign: 'center',
    },
    columnStyles: {
      0: { cellWidth: 8, halign: 'center' },
      1: { cellWidth: 48, halign: 'left' },
      2: { cellWidth: 18, halign: 'center' },
      3: { cellWidth: 14, halign: 'center' },
      4: { cellWidth: 27, halign: 'center' },
      5: { cellWidth: 20, halign: 'center' },
      6: { cellWidth: 14, halign: 'center' },
      7: { cellWidth: 37, halign: 'left' },
    },
    didParseCell: (data) => {
      if (data.section === 'head' && (data.column.index === 1 || data.column.index === 7)) {
        data.cell.styles.halign = 'left';
      }
    },
  });

  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text(
      `${SCHOOL_INFO.nama} · Dijana daripada Sistem e-HEM PPKI`,
      marginX,
      pageHeight - 8
    );
    doc.text(`Muka Surat ${p}/${totalPages}`, pageWidth - marginX, pageHeight - 8, {
      align: 'right',
    });
  }

  const label = filterKelas === 'Semua' ? 'Semua_Kelas' : filterKelas.replace(/\s+/g, '_');
  doc.save(`Pangkalan_Data_Murid_${label}.pdf`);
}

// ============================================================================
// 4. LEJAR KEWANGAN & YURAN MBPK SAMANAN (A4 Landscape, Header Hijau Zamrud)
// ============================================================================
export async function exportYuranMbpkPdf(
  fees: MbpkFeeRecord[],
  filterKelas: 'Semua' | KelasName = 'Semua',
  preserveOrder = false
): Promise<void> {
  const logos = await loadOfficialLogos();
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth(); // 297mm
  const pageHeight = doc.internal.pageSize.getHeight(); // 210mm
  const marginX = 10;

  const baseFiltered = fees.filter(
    (f) => filterKelas === 'Semua' || f.kelas === filterKelas
  );
  const filtered = preserveOrder
    ? baseFiltered
    : [...baseFiltered].sort((a, b) => {
        const cls = a.kelas.localeCompare(b.kelas, 'ms');
        return cls !== 0 ? cls : a.nama.localeCompare(b.nama, 'ms');
      });

  const totals = filtered.reduce(
    (acc, r) => {
      const jumlah = computeYuranJumlah(r);
      const dibayar = roundRm(r.dibayar);
      const baki = roundRm(jumlah - dibayar);
      return {
        baki2026: roundRm(acc.baki2026 + r.baki2026),
        kecemerlangan2027: roundRm(acc.kecemerlangan2027 + r.kecemerlangan2027),
        modul: roundRm(acc.modul + r.modul),
        yuranPibg: roundRm(acc.yuranPibg + r.yuranPibg),
        bajuPengakap: roundRm(acc.bajuPengakap + r.bajuPengakap),
        jumlah: roundRm(acc.jumlah + jumlah),
        dibayar: roundRm(acc.dibayar + dibayar),
        baki: roundRm(acc.baki + baki),
      };
    },
    {
      baki2026: 0,
      kecemerlangan2027: 0,
      modul: 0,
      yuranPibg: 0,
      bajuPengakap: 0,
      jumlah: 0,
      dibayar: 0,
      baki: 0,
    }
  );

  const labelSkop =
    filterKelas === 'Semua' ? 'Semua Kelas PPKI' : `Kelas ${filterKelas}`;

  const drawPdfHeader = () => {
    const topY = 8;
    const logoSize = 15;
    if (logos.school) {
      try {
        doc.addImage(logos.school, 'JPEG', marginX, topY, logoSize, logoSize);
      } catch {
        // Ignore invalid image
      }
    }
    const textX = marginX + logoSize + 4;
    doc.setTextColor(15, 23, 42);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.text(SCHOOL_INFO.nama, textX, topY + 4.5);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(51, 65, 85);
    doc.text(SCHOOL_INFO.alamat, textX, topY + 9);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(14, 90, 54);
    doc.text(
      `UNIT ${SCHOOL_INFO.program} — LEJAR KEWANGAN MBPK SAMANAN (${labelSkop})`,
      textX,
      topY + 13.5
    );
  };

  drawPdfHeader();

  const bodyRows =
    filtered.length === 0
      ? [['-', '-', 'Tiada rekod yuran untuk paparan ini.', '-', '-', '-', '-', '-', '-', '-', '-']]
      : filtered.map((r, idx) => {
          const jumlah = computeYuranJumlah(r);
          const dibayar = roundRm(r.dibayar);
          const baki = roundRm(jumlah - dibayar);
          return [
            String(idx + 1),
            r.kelas,
            r.nama,
            formatRm(r.baki2026),
            formatRm(r.kecemerlangan2027),
            formatRm(r.modul),
            formatRm(r.yuranPibg),
            formatRm(r.bajuPengakap),
            formatRm(jumlah),
            formatRm(dibayar),
            formatRm(baki),
          ];
        });

  if (filtered.length > 0) {
    bodyRows.push([
      '',
      '',
      'JUMLAH KESELURUHAN',
      formatRm(totals.baki2026),
      formatRm(totals.kecemerlangan2027),
      formatRm(totals.modul),
      formatRm(totals.yuranPibg),
      formatRm(totals.bajuPengakap),
      formatRm(totals.jumlah),
      formatRm(totals.dibayar),
      formatRm(totals.baki),
    ]);
  }

  autoTable(doc, {
    startY: 26,
    margin: { left: marginX, right: marginX, bottom: 16 },
    head: [
      [
        'Bil',
        'Kelas',
        'Nama Murid',
        'Baki\n2026',
        'Kecemerlangan\n2027 (250)',
        'Modul\n(25)',
        'Yuran\nPIBG',
        'Baju Pengakap',
        'Jumlah\n(RM)',
        'Dibayar\n(RM)',
        'Baki\n(RM)',
      ],
    ],
    body: bodyRows,
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 7.2,
      cellPadding: { top: 1.5, right: 1.8, bottom: 1.5, left: 1.8 },
      lineColor: [203, 213, 225],
      lineWidth: 0.2,
      textColor: [30, 41, 59],
      valign: 'middle',
    },
    headStyles: {
      fillColor: [14, 90, 54],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 7.3,
      halign: 'center',
      cellPadding: { top: 2.1, right: 1.6, bottom: 2.1, left: 1.6 },
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
    columnStyles: {
      0: { cellWidth: 10, halign: 'center' },
      1: { cellWidth: 20, halign: 'center' },
      2: { cellWidth: 85, halign: 'left' },
      3: { cellWidth: 19, halign: 'right' },
      4: { cellWidth: 26, halign: 'right' },
      5: { cellWidth: 17, halign: 'right' },
      6: { cellWidth: 17, halign: 'right' },
      7: { cellWidth: 23, halign: 'right' },
      8: { cellWidth: 20, halign: 'right' },
      9: { cellWidth: 20, halign: 'right' },
      10: { cellWidth: 20, halign: 'right' },
    },
    didParseCell: (data) => {
      if (data.section === 'body' && filtered.length > 0 && data.row.index === filtered.length) {
        data.cell.styles.fillColor = [236, 253, 245];
        data.cell.styles.fontStyle = 'bold';
        data.cell.styles.textColor = [15, 23, 42];
        data.cell.styles.lineColor = [14, 90, 54];
        data.cell.styles.lineWidth = 0.25;
      }
      if (data.section === 'head' && data.column.index === 2) {
        data.cell.styles.halign = 'left';
      }
    },
  });

  const finalY =
    (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 150;

  if (finalY < pageHeight - 28) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.2);
    doc.setTextColor(100, 116, 139);
    doc.text(
      'Nota: Jumlah (RM) = Kecemerlangan 2027 + Modul + Yuran PIBG + Baju Pengakap. Baki 2026 ialah kredit bawa hadapan yang telah ditolak daripada RM250 Kecemerlangan 2027.',
      marginX,
      finalY + 5.5
    );
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.8);
    doc.setTextColor(30, 41, 59);
    doc.text('Disahkan oleh Penyelaras HEM / Bendahari:', pageWidth - marginX - 75, finalY + 13);
    doc.line(pageWidth - marginX - 75, finalY + 21, pageWidth - marginX, finalY + 21);
  }

  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.2);
    doc.setTextColor(100, 116, 139);
    doc.text(
      `${SCHOOL_INFO.nama} · Lejar Kewangan MBPK Samanan (e-HEM PPKI)`,
      marginX,
      pageHeight - 8
    );
    doc.text(`Muka Surat ${p}/${totalPages}`, pageWidth - marginX, pageHeight - 8, {
      align: 'right',
    });
  }

  const slug =
    filterKelas === 'Semua' ? 'Semua_Kelas' : filterKelas.replace(/\s+/g, '_');
  doc.save(`Lejar_Kewangan_MBPK_Samanan_${slug}.pdf`);
}

// ============================================================================
// 5. BUKU TUNAI DIGITAL MBPK SAMANAN (A4 Portrait — Exact Official Template)
// ============================================================================
export interface CashbookPdfMeta {
  namaMurid?: string;
  kecemerlanganAmount?: number;
  bakiYuranBelumDibayar?: number;
  baki2026?: number;
}

export async function exportCashbookKelasPdf(
  kelas: KelasName,
  entries: CashbookEntryRecord[],
  meta?: CashbookPdfMeta
): Promise<void> {
  const logos = await loadOfficialLogos();
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 11;
  const contentWidth = pageWidth - marginX * 2; // 188 mm

  const sorted = [...entries]
    .map((e) => ({ entry: e, eligibleAmt: getCashbookEligibleEntryAmount(e) }))
    .filter((x) => x.eligibleAmt > 0)
    .sort((a, b) => {
      const dt = a.entry.tarikh.localeCompare(b.entry.tarikh);
      return dt !== 0 ? dt : a.entry.id.localeCompare(b.entry.id);
    });

  const namaMurid = meta?.namaMurid || 'Semua Murid (Buku Tunai Induk)';
  const kecemerlanganAmount =
    typeof meta?.kecemerlanganAmount === 'number' ? meta.kecemerlanganAmount : 250;
  const bakiYuranBelumDibayar =
    typeof meta?.bakiYuranBelumDibayar === 'number' ? meta.bakiYuranBelumDibayar : 0;
  const baki2026 = typeof meta?.baki2026 === 'number' ? roundRm(meta.baki2026) : 0;

  // Official Crest & 4-line Header (exact replica)
  const topY = 12;
  const logoSize = 20;
  if (logos.school) {
    try {
      doc.addImage(logos.school, 'JPEG', marginX, topY, logoSize, logoSize);
    } catch {
      // Ignore missing logo
    }
  }
  const textX = marginX + logoSize + 5;
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12.2);
  doc.text(SCHOOL_INFO.nama, textX, topY + 5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.8);
  doc.setTextColor(30, 41, 59);
  doc.text(SCHOOL_INFO.alamat, textX, topY + 9.8);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.4);
  doc.setTextColor(15, 23, 42);
  doc.text(`UNIT ${SCHOOL_INFO.program}`, textX, topY + 14.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.8);
  doc.setTextColor(51, 65, 85);
  doc.text('BUKU TUNAI DIGITAL MBPK SAMANAN', textX, topY + 19.2);

  // 2x2 Metadata Block
  const metaY = 39;
  const rightColX = marginX + 114;

  doc.setFontSize(9);
  doc.setTextColor(15, 23, 42);

  doc.setFont('helvetica', 'bold');
  doc.text('Nama Murid:', marginX, metaY);
  doc.setFont('helvetica', 'normal');
  doc.text(namaMurid, marginX + 25, metaY);

  doc.setFont('helvetica', 'bold');
  doc.text('Kelas:', rightColX, metaY);
  doc.setFont('helvetica', 'normal');
  doc.text(kelas, rightColX + 14, metaY);

  doc.setFont('helvetica', 'bold');
  doc.text('Bayaran Kecemerlangan:', marginX, metaY + 5.6);
  doc.setFont('helvetica', 'normal');
  doc.text(`RM ${formatRm(kecemerlanganAmount)}`, marginX + 43, metaY + 5.6);

  doc.setFont('helvetica', 'bold');
  doc.text('Baki Yuran Belum Dibayar:', rightColX, metaY + 5.6);
  doc.setFont('helvetica', 'normal');
  doc.text(`RM ${formatRm(bakiYuranBelumDibayar)}`, rightColX + 45, metaY + 5.6);

  // Row 1 MUST always be Baki 2026 dated 4/1/2027
  let running = baki2026;
  let totalDebit = baki2026;
  let totalKredit = 0;

  const filledRows: string[][] = [
    ['1', '4/1/2027', 'Baki 2026', formatRm(baki2026), '', formatRm(baki2026)],
  ];

  sorted.forEach(({ entry: e, eligibleAmt }, idx) => {
    const debit = e.jenis === 'masuk' ? eligibleAmt : 0;
    const kredit = e.jenis === 'keluar' ? eligibleAmt : 0;
    totalDebit = roundRm(totalDebit + debit);
    totalKredit = roundRm(totalKredit + kredit);
    running = roundRm(running + debit - kredit);
    const perkaraText = e.programNama
      ? `${e.butiran} (${e.programNama})`
      : e.butiran;
    filledRows.push([
      String(idx + 2),
      formatTarikhPendek(e.tarikh),
      perkaraText,
      debit > 0 ? formatRm(debit) : '',
      kredit > 0 ? formatRm(kredit) : '',
      formatRm(running),
    ]);
  });

  const minRows = 20;
  const totalDataRows = Math.max(minRows, filledRows.length);
  const bodyRows: string[][] = [];
  for (let i = 0; i < totalDataRows; i++) {
    if (i < filledRows.length) {
      bodyRows.push(filledRows[i]);
    } else {
      bodyRows.push([String(i + 1), '', '', '', '', '']);
    }
  }

  // Footer summary row
  const closingBaki = roundRm(totalDebit - totalKredit);
  bodyRows.push([
    '',
    '',
    'JUMLAH KESELURUHAN (HALAMAN INI)',
    formatRm(totalDebit),
    formatRm(totalKredit),
    formatRm(closingBaki),
  ]);

  const footerIndex = bodyRows.length - 1;

  autoTable(doc, {
    startY: 50,
    margin: { left: marginX, right: marginX, bottom: 14 },
    head: [['Bil', 'Tarikh', 'Perkara', 'Debit (RM)', 'Kredit (RM)', 'Baki (RM)']],
    body: bodyRows,
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 8.3,
      cellPadding: { top: 2.1, right: 2.4, bottom: 2.1, left: 2.4 },
      minCellHeight: 7.4,
      lineColor: [203, 213, 225],
      lineWidth: 0.25,
      textColor: [15, 23, 42],
      valign: 'middle',
    },
    headStyles: {
      fillColor: [11, 79, 50], // #0B4F32
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 8.3,
      minCellHeight: 7.6,
      halign: 'center',
      lineColor: [11, 79, 50],
      lineWidth: 0.25,
    },
    columnStyles: {
      0: { cellWidth: contentWidth * 0.055, halign: 'center' },
      1: { cellWidth: contentWidth * 0.125, halign: 'center' },
      2: { cellWidth: contentWidth * 0.49, halign: 'left' },
      3: { cellWidth: contentWidth * 0.11, halign: 'right' },
      4: { cellWidth: contentWidth * 0.11, halign: 'right' },
      5: { cellWidth: contentWidth * 0.11, halign: 'right' },
    },
    didParseCell: (data) => {
      if (data.section === 'head') {
        if (data.column.index === 0) data.cell.styles.halign = 'center';
        if (data.column.index === 1 || data.column.index === 2) data.cell.styles.halign = 'left';
        if (data.column.index >= 3) data.cell.styles.halign = 'right';
      }
      if (data.section === 'body' && data.row.index === footerIndex) {
        data.cell.styles.fillColor = [248, 250, 252];
        data.cell.styles.fontStyle = 'bold';
        data.cell.styles.textColor = [15, 23, 42];
        data.cell.styles.lineColor = [148, 163, 184];
        data.cell.styles.lineWidth = 0.25;
        if (data.column.index === 2) data.cell.styles.halign = 'left';
        if (data.column.index >= 3) data.cell.styles.halign = 'right';
      }
    },
  });

  const totalPages = doc.getNumberOfPages();
  if (totalPages > 1) {
    for (let p = 1; p <= totalPages; p++) {
      doc.setPage(p);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.2);
      doc.setTextColor(100, 116, 139);
      doc.text(`Muka Surat ${p}/${totalPages}`, pageWidth - marginX, pageHeight - 7, {
        align: 'right',
      });
    }
  }

  doc.save(`Buku_Tunai_PPKI_${kelas.replace(/\s+/g, '_')}.pdf`);
}

// ============================================================================
// 6. JADUAL GURU & PPM BERTUGAS — TAKWIM KPM KUMPULAN A (KEDAH) (A4 Portrait)
// ============================================================================
export function buildDutySchedulePdfDoc(
  rows: DutyScheduleRow[],
  tahunSesi: number,
  logos: LoadedLogos
): jsPDF {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth(); // 210mm
  const pageHeight = doc.internal.pageSize.getHeight(); // 297mm
  const marginLeft = 22; // comb-binding safe margin
  const marginRight = 10;
  const contentWidth = pageWidth - marginLeft - marginRight; // 178mm

  const title = `JADUAL GURU & PPM BERTUGAS SESI ${tahunSesi}`;
  const subtitle = `Mengikut Takwim Persekolahan KPM Kumpulan A (Kedah) ${tahunSesi}`;

  const headerEndY = drawLetterhead(
    doc,
    title,
    subtitle,
    logos,
    true,
    marginLeft,
    marginRight
  );

  type RowKind = 'school' | 'full_holiday' | 'day_holiday' | 'term_break';
  const rowKinds: RowKind[] = [];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const bodyRows: any[] = [];

  for (const r of rows) {
    const hol = getKpm2027WeekHolidayMeta(r.minggu);
    const cleanTarikh = (r.tarikh || '-').trim();

    if (hol.isFullHolidayWeek) {
      rowKinds.push('full_holiday');
      const detailLine = hol.entries.map((e) => `${e.dateLabel}: ${e.name}`).join(' · ');
      bodyRows.push([
        { content: String(r.minggu), styles: { halign: 'center', fontStyle: 'bold' } },
        { content: `M${r.minggu}\nCUTI`, styles: { halign: 'center', fontStyle: 'bold' } },
        { content: cleanTarikh, styles: { halign: 'center', fontStyle: 'bold' } },
        {
          colSpan: 2,
          content: `${(hol.fullHolidayTitle || 'CUTI PENUH').toUpperCase()} — TIADA GURU / PPM BERTUGAS\n${detailLine}`,
          styles: { halign: 'center', fontStyle: 'bold' },
        },
      ]);
    } else {
      rowKinds.push('school');
      const guruText = `1. ${r.guru1 || '-'}\n2. ${r.guru2 || '-'}`;
      const ppmText = `1. ${r.ppm1 || '-'}\n2. ${r.ppm2 || '-'}\n3. ${r.ppm3 || '-'}`;
      bodyRows.push([
        String(r.minggu),
        `M${r.minggu}`,
        cleanTarikh,
        guruText,
        ppmText,
      ]);

      if (hol.entries.length > 0) {
        rowKinds.push('day_holiday');
        const noteText =
          `Cuti (M${r.minggu}): ` +
          hol.entries.map((e) => `${e.dateLabel} — ${e.name}`).join('  ·  ') +
          (hol.schoolDayNote ? `   (${hol.schoolDayNote})` : '');
        bodyRows.push([
          {
            colSpan: 5,
            content: noteText,
            styles: { halign: 'left' },
          },
        ]);
      }
    }

    const breaksAfter = getKpm2027BreaksAfterWeek(r.minggu);
    for (const brk of breaksAfter) {
      rowKinds.push('term_break');
      const bannerText =
        `${brk.label.toUpperCase()} (${formatKpmBreakRange(brk)})` +
        (brk.note ? `\n${brk.note}` : '');
      bodyRows.push([
        {
          colSpan: 5,
          content: bannerText,
          styles: { halign: 'center', fontStyle: 'bold' },
        },
      ]);
    }
  }

  const schoolSlotsByRow: Array<{ guru: string[]; ppm: string[] } | null> = [];
  // Rebuild row slots cleanly aligned with bodyRows
  for (let i = 0; i < bodyRows.length; i++) {
    const kind = rowKinds[i];
    if (kind === 'school') {
      const guruLines = String(bodyRows[i][3] || '').split('\n');
      const ppmLines = String(bodyRows[i][4] || '').split('\n');
      schoolSlotsByRow.push({ guru: guruLines, ppm: ppmLines });
    } else {
      schoolSlotsByRow.push(null);
    }
  }

  doc.setLineHeightFactor(1.3);

  autoTable(doc, {
    startY: headerEndY + 3,
    margin: { left: marginLeft, right: marginRight, top: 14, bottom: 11 },
    showHead: 'everyPage',
    rowPageBreak: 'avoid',
    head: [
      [
        'Bil',
        'Minggu',
        'Tarikh',
        'Guru Bertugas (2 Orang)',
        'PPM Bertugas (3 Orang)',
      ],
    ],
    body: bodyRows,
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 7.2,
      cellPadding: { top: 2.2, right: 2.0, bottom: 2.2, left: 2.0 },
      lineColor: [15, 23, 42],
      lineWidth: 0.5,
      textColor: [15, 23, 42],
      valign: 'middle',
      overflow: 'linebreak',
    },
    headStyles: {
      fillColor: [91, 33, 182], // #5B21B6
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 7.5,
      halign: 'center',
      cellPadding: { top: 2.8, right: 1.8, bottom: 2.8, left: 1.8 },
      lineColor: [15, 23, 42],
      lineWidth: 0.55,
    },
    columnStyles: {
      0: { cellWidth: 9, halign: 'center' },
      1: { cellWidth: 14, halign: 'center', fontStyle: 'bold' },
      2: { cellWidth: 27, halign: 'center' },
      3: { cellWidth: 64, halign: 'left' },
      4: { cellWidth: 64, halign: 'left' },
    },
    didParseCell: (data) => {
      if (data.section === 'head') {
        if (data.column.index === 3 || data.column.index === 4) {
          data.cell.styles.halign = 'left';
        }
        return;
      }

      const kind = rowKinds[data.row.index];
      if (kind === 'school') {
        data.cell.styles.minCellHeight = 18.5;
        // Alternate soft tint per school week
        const weekNum = Number(bodyRows[data.row.index]?.[0]) || 0;
        if (weekNum % 2 === 0) {
          data.cell.styles.fillColor = [245, 243, 255]; // violet-50 subtle
        } else {
          data.cell.styles.fillColor = [255, 255, 255];
        }
        if (data.column.index === 0) {
          data.cell.styles.fontStyle = 'bold';
        }
        if (data.column.index === 1) {
          data.cell.styles.textColor = [76, 29, 149];
          data.cell.styles.fontSize = 7.4;
        }
        if (data.column.index === 2) {
          data.cell.styles.fontSize = 6.9;
        }
      } else if (kind === 'full_holiday') {
        data.cell.styles.minCellHeight = 14;
        data.cell.styles.fillColor = [255, 228, 230]; // rose-100
        data.cell.styles.textColor = [136, 19, 55]; // rose-900
        data.cell.styles.fontSize = 7.0;
        data.cell.styles.cellPadding = { top: 2.8, right: 2.4, bottom: 2.8, left: 2.4 };
      } else if (kind === 'day_holiday') {
        data.cell.styles.fillColor = [255, 241, 242]; // rose-50
        data.cell.styles.textColor = [159, 18, 57]; // rose-800
        data.cell.styles.fontSize = 6.6;
        data.cell.styles.cellPadding = { top: 1.8, right: 2.4, bottom: 1.8, left: 2.4 };
      } else if (kind === 'term_break') {
        data.cell.styles.fillColor = [252, 231, 243]; // pink-100
        data.cell.styles.textColor = [131, 24, 67]; // pink-900
        data.cell.styles.fontSize = 7.3;
        data.cell.styles.cellPadding = { top: 2.8, right: 2.4, bottom: 2.8, left: 2.4 };
      }
    },
    willDrawCell: (data) => {
      if (data.section !== 'body') return;
      if (data.column.index !== 3 && data.column.index !== 4) return;
      if (!schoolSlotsByRow[data.row.index]) return;
      data.cell.text = [];
    },
    didDrawCell: (data) => {
      if (data.section !== 'body') return;
      if (data.column.index !== 3 && data.column.index !== 4) return;
      const entry = schoolSlotsByRow[data.row.index];
      if (!entry) return;
      const lines = data.column.index === 3 ? entry.guru : entry.ppm;
      const slotH = data.cell.height / lines.length;
      lines.forEach((line, idx) => {
        const slotY = data.cell.y + idx * slotH;
        if (idx > 0) {
          doc.setDrawColor(196, 181, 253); // violet-300 subtle inner divider
          doc.setLineWidth(0.2);
          doc.line(data.cell.x + 0.3, slotY, data.cell.x + data.cell.width - 0.3, slotY);
        }
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7.1);
        doc.setTextColor(15, 23, 42);
        const textY = slotY + slotH / 2 + 0.9;
        doc.text(line, data.cell.x + 2.0, textY, {
          maxWidth: data.cell.width - 4.0,
        });
      });
    },
    didDrawPage: (data) => {
      if (data.pageNumber > 1) {
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8.2);
        doc.setTextColor(76, 29, 149);
        doc.text(
          `${SCHOOL_INFO.namaRingkas}  ·  ${title}`,
          marginLeft,
          9.5
        );
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(6.6);
        doc.setTextColor(100, 116, 139);
        doc.text(
          `Takwim KPM Kumpulan A (Kedah) ${tahunSesi}`,
          pageWidth - marginRight,
          9.5,
          { align: 'right' }
        );
        doc.setDrawColor(203, 213, 225);
        doc.setLineWidth(0.25);
        doc.line(marginLeft, 11.2, pageWidth - marginRight, 11.2);
      }
    },
  });

  // Ensure crisp outer frame width reminder
  void contentWidth;

  // Running footer with page numbers on every page
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.2);
    doc.line(marginLeft, pageHeight - 8.5, pageWidth - marginRight, pageHeight - 8.5);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.8);
    doc.setTextColor(100, 116, 139);
    doc.text(
      `${SCHOOL_INFO.program} · ${SCHOOL_INFO.namaRingkas} (e-HEM PPKI)`,
      marginLeft,
      pageHeight - 5.2
    );
    doc.text(`Muka Surat ${p} / ${totalPages}`, pageWidth - marginRight, pageHeight - 5.2, {
      align: 'right',
    });
  }

  return doc;
}

export async function exportDutySchedulePdf(
  rows: DutyScheduleRow[],
  tahunSesi?: number
): Promise<void> {
  const logos = await loadOfficialLogos();
  const year = tahunSesi || 2027;
  const doc = buildDutySchedulePdfDoc(rows, year, logos);
  doc.save(`Jadual_Guru_PPM_Bertugas_KPM_Kumpulan_A_${year}.pdf`);
}

export async function exportPerdanaDutySchedulePdf(
  rows: DutyScheduleRow[],
  tahunSesi?: number,
  ppkiRows?: DutyScheduleRow[]
): Promise<void> {
  const logos = await loadOfficialLogos();
  const year = tahunSesi || 2027;
  const ppkiByMinggu = new Map<number, DutyScheduleRow>();
  for (const p of ppkiRows || []) {
    ppkiByMinggu.set(p.minggu, p);
  }

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginLeft = 22;
  const marginRight = 10;

  const title = `JADUAL GURU BERTUGAS PERDANA SESI ${year}`;
  const subtitle = `Mengikut Takwim Persekolahan KPM Kumpulan A (Kedah) ${year}`;

  const headerEndY = drawLetterhead(
    doc,
    title,
    subtitle,
    logos,
    true,
    marginLeft,
    marginRight
  );

  const ppkiNameSet = buildPpkiTeacherNameSet(ppkiRows);

  type RowKind = 'school' | 'full_holiday' | 'day_holiday' | 'term_break';
  const rowKinds: RowKind[] = [];
  const perdanaSlotsByRow: Array<Array<{ text: string; isPpki: boolean }> | null> = [];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const bodyRows: any[] = [];

  for (const r of rows) {
    const hol = getKpm2027WeekHolidayMeta(r.minggu);
    const cleanTarikh = (r.tarikh || '-').trim();

    if (hol.isFullHolidayWeek) {
      rowKinds.push('full_holiday');
      perdanaSlotsByRow.push(null);
      const detailLine = hol.entries.map((e) => `${e.dateLabel}: ${e.name}`).join(' · ');
      bodyRows.push([
        { content: String(r.minggu), styles: { halign: 'center', fontStyle: 'bold' } },
        { content: `M${r.minggu}\nCUTI`, styles: { halign: 'center', fontStyle: 'bold' } },
        { content: cleanTarikh, styles: { halign: 'center', fontStyle: 'bold' } },
        {
          colSpan: 2,
          content: `${(hol.fullHolidayTitle || 'CUTI PENUH').toUpperCase()} — TIADA GURU BERTUGAS\n${detailLine}`,
          styles: { halign: 'center', fontStyle: 'bold' },
        },
      ]);
    } else {
      rowKinds.push('school');
      const ppki = ppkiByMinggu.get(r.minggu);
      const ppkiText = `1. ${ppki?.guru1 || '-'}\n2. ${ppki?.guru2 || '-'}`;
      const rawPerdana = [r.guru1 || '', r.guru2 || '', r.ppm1 || '', r.ppm2 || ''];
      const slotMeta = rawPerdana.map((name, idx) => ({
        text: `${idx + 1}. ${name || '-'}`,
        isPpki: isPpkiTeacherName(name, ppkiNameSet),
      }));
      perdanaSlotsByRow.push(slotMeta);
      const perdanaText = slotMeta.map((s) => s.text).join('\n');
      bodyRows.push([
        String(r.minggu),
        `M${r.minggu}`,
        cleanTarikh,
        ppkiText,
        perdanaText,
      ]);

      if (hol.entries.length > 0) {
        rowKinds.push('day_holiday');
        perdanaSlotsByRow.push(null);
        const noteText =
          `Cuti (M${r.minggu}): ` +
          hol.entries.map((e) => `${e.dateLabel} — ${e.name}`).join('  ·  ');
        bodyRows.push([
          {
            colSpan: 5,
            content: noteText,
            styles: { halign: 'left' },
          },
        ]);
      }
    }

    const breaksAfter = getKpm2027BreaksAfterWeek(r.minggu);
    for (const brk of breaksAfter) {
      rowKinds.push('term_break');
      perdanaSlotsByRow.push(null);
      const bannerText =
        `${brk.label.toUpperCase()} (${formatKpmBreakRange(brk)})` +
        (brk.note ? `\n${brk.note}` : '');
      bodyRows.push([
        {
          colSpan: 5,
          content: bannerText,
          styles: { halign: 'center', fontStyle: 'bold' },
        },
      ]);
    }
  }

  const ppkiSlotsByRow: Array<string[] | null> = [];
  for (let i = 0; i < bodyRows.length; i++) {
    if (rowKinds[i] === 'school') {
      ppkiSlotsByRow.push(String(bodyRows[i][3] || '').split('\n'));
    } else {
      ppkiSlotsByRow.push(null);
    }
  }

  doc.setLineHeightFactor(1.3);

  autoTable(doc, {
    startY: headerEndY + 3,
    margin: { left: marginLeft, right: marginRight, top: 14, bottom: 11 },
    showHead: 'everyPage',
    rowPageBreak: 'avoid',
    head: [['Bil', 'Minggu', 'Tarikh', 'Guru Bertugas PPKI (2 Orang)', 'Guru Bertugas Perdana (4 Orang)']],
    body: bodyRows,
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 7.2,
      cellPadding: { top: 2.2, right: 2.0, bottom: 2.2, left: 2.0 },
      lineColor: [15, 23, 42],
      lineWidth: 0.55,
      textColor: [15, 23, 42],
      valign: 'middle',
      overflow: 'linebreak',
    },
    headStyles: {
      fillColor: [30, 64, 175], // #1E40AF
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 7.5,
      halign: 'center',
      cellPadding: { top: 2.8, right: 1.8, bottom: 2.8, left: 1.8 },
      lineColor: [15, 23, 42],
      lineWidth: 0.55,
    },
    columnStyles: {
      0: { cellWidth: 9, halign: 'center' },
      1: { cellWidth: 14, halign: 'center', fontStyle: 'bold' },
      2: { cellWidth: 27, halign: 'center' },
      3: { cellWidth: 60, halign: 'left' },
      4: { cellWidth: 68, halign: 'left' },
    },
    didParseCell: (data) => {
      if (data.section === 'head') {
        if (data.column.index === 3) {
          data.cell.styles.fillColor = [91, 33, 182]; // #5B21B6 match dashboard
          data.cell.styles.halign = 'left';
        } else if (data.column.index === 4) {
          data.cell.styles.fillColor = [29, 78, 216]; // #1D4ED8 match dashboard
          data.cell.styles.halign = 'left';
        }
        return;
      }
      const kind = rowKinds[data.row.index];
      if (kind === 'school') {
        data.cell.styles.minCellHeight = 23;
        const weekNum = Number(bodyRows[data.row.index]?.[0]) || 0;
        if (data.column.index === 3) {
          data.cell.styles.fillColor = [250, 245, 255]; // purple-50 tint like dashboard
        } else {
          data.cell.styles.fillColor = weekNum % 2 === 0 ? [239, 246, 255] : [255, 255, 255];
        }
        if (data.column.index === 0) data.cell.styles.fontStyle = 'bold';
        if (data.column.index === 1) {
          data.cell.styles.textColor = [30, 64, 175];
          data.cell.styles.fontSize = 7.4;
        }
        if (data.column.index === 2) data.cell.styles.fontSize = 6.9;
      } else if (kind === 'full_holiday') {
        data.cell.styles.minCellHeight = 14;
        data.cell.styles.fillColor = [255, 228, 230];
        data.cell.styles.textColor = [136, 19, 55];
        data.cell.styles.fontSize = 7.0;
        data.cell.styles.cellPadding = { top: 2.8, right: 2.4, bottom: 2.8, left: 2.4 };
      } else if (kind === 'day_holiday') {
        data.cell.styles.fillColor = [255, 241, 242];
        data.cell.styles.textColor = [159, 18, 57];
        data.cell.styles.fontSize = 6.6;
        data.cell.styles.cellPadding = { top: 1.8, right: 2.4, bottom: 1.8, left: 2.4 };
      } else if (kind === 'term_break') {
        data.cell.styles.fillColor = [252, 231, 243];
        data.cell.styles.textColor = [131, 24, 67];
        data.cell.styles.fontSize = 7.3;
        data.cell.styles.cellPadding = { top: 2.8, right: 2.4, bottom: 2.8, left: 2.4 };
      }
    },
    willDrawCell: (data) => {
      if (data.section !== 'body') return;
      if (data.column.index === 3 && ppkiSlotsByRow[data.row.index]) {
        data.cell.text = [];
      } else if (data.column.index === 4 && perdanaSlotsByRow[data.row.index]) {
        data.cell.text = [];
      }
    },
    didDrawCell: (data) => {
      if (data.section !== 'body') return;
      if (data.column.index === 3) {
        const ppkiLines = ppkiSlotsByRow[data.row.index];
        if (!ppkiLines) return;
        const slotH = data.cell.height / ppkiLines.length;
        ppkiLines.forEach((line, idx) => {
          const slotY = data.cell.y + idx * slotH;
          if (idx > 0) {
            doc.setDrawColor(196, 181, 253); // purple-300 subtle divider
            doc.setLineWidth(0.2);
            doc.line(data.cell.x + 0.3, slotY, data.cell.x + data.cell.width - 0.3, slotY);
          }
          doc.setFont('helvetica', 'normal');
          doc.setFontSize(7.1);
          doc.setTextColor(15, 23, 42);
          const textY = slotY + slotH / 2 + 0.9;
          doc.text(line, data.cell.x + 2.0, textY, {
            maxWidth: data.cell.width - 4.0,
          });
        });
        return;
      }

      if (data.column.index === 4) {
        const slots = perdanaSlotsByRow[data.row.index];
        if (!slots) return;
        const slotH = data.cell.height / slots.length;
        slots.forEach((slot, idx) => {
          const slotY = data.cell.y + idx * slotH;
          if (slot.isPpki) {
            doc.setFillColor(57, 255, 20); // Hijau neon (#39FF14)
            doc.rect(
              data.cell.x + 0.3,
              slotY + 0.25,
              data.cell.width - 0.6,
              slotH - 0.5,
              'F'
            );
          }
          if (idx > 0) {
            doc.setDrawColor(148, 163, 184); // slate-400 clean inner slot divider
            doc.setLineWidth(0.2);
            doc.line(data.cell.x + 0.3, slotY, data.cell.x + data.cell.width - 0.3, slotY);
          }
          if (slot.isPpki) {
            doc.setFont('helvetica', 'bold');
            doc.setTextColor(0, 0, 0);
          } else {
            doc.setFont('helvetica', 'normal');
            doc.setTextColor(15, 23, 42);
          }
          doc.setFontSize(6.95);
          const textY = slotY + slotH / 2 + 0.85;
          doc.text(slot.text, data.cell.x + 2.0, textY, {
            maxWidth: data.cell.width - 4.0,
          });
        });
      }
    },
    didDrawPage: (data) => {
      if (data.pageNumber > 1) {
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8.2);
        doc.setTextColor(30, 64, 175);
        doc.text(`${SCHOOL_INFO.namaRingkas}  ·  ${title}`, marginLeft, 9.5);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(6.6);
        doc.setTextColor(100, 116, 139);
        doc.text(`Takwim KPM Kumpulan A (Kedah) ${year}`, pageWidth - marginRight, 9.5, {
          align: 'right',
        });
        doc.setDrawColor(203, 213, 225);
        doc.setLineWidth(0.25);
        doc.line(marginLeft, 11.2, pageWidth - marginRight, 11.2);
      }
    },
  });

  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.2);
    doc.line(marginLeft, pageHeight - 8.5, pageWidth - marginRight, pageHeight - 8.5);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.8);
    doc.setTextColor(100, 116, 139);
    doc.text(`${SCHOOL_INFO.namaRingkas} (Guru Bertugas Perdana)`, marginLeft, pageHeight - 5.2);
    doc.text(`Muka Surat ${p} / ${totalPages}`, pageWidth - marginRight, pageHeight - 5.2, {
      align: 'right',
    });
  }

  doc.save(`Jadual_Guru_Bertugas_Perdana_${year}.pdf`);
}
