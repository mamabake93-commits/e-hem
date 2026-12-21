import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  HARI_PERSEKOLAHAN,
  KELAS_PAIRS,
  SCHOOL_INFO,
  TAHAP_OPTIONS,
  type CashbookEntryRecord,
  type DutyReportRecord,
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
  compact = false
): number {
  const pageWidth = doc.internal.pageSize.getWidth();
  const marginX = 10;
  const topY = compact ? 5.5 : 10;
  const logoSize = compact ? 12.5 : 18;

  if (logos.school) {
    try {
      doc.addImage(logos.school, 'JPEG', marginX, topY, logoSize, logoSize);
    } catch {
      // Skip invalid image
    }
  }
  if (logos.ts25) {
    try {
      doc.addImage(logos.ts25, 'JPEG', pageWidth - marginX - logoSize, topY, logoSize, logoSize);
    } catch {
      // Skip invalid image
    }
  }

  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(compact ? 9.5 : 12);
  doc.text(SCHOOL_INFO.nama.toUpperCase(), pageWidth / 2, topY + (compact ? 3.5 : 5.5), {
    align: 'center',
  });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(compact ? 6.8 : 8.5);
  doc.setTextColor(51, 65, 85);
  doc.text(SCHOOL_INFO.alamat, pageWidth / 2, topY + (compact ? 7.1 : 10), {
    align: 'center',
  });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(compact ? 7 : 8.5);
  doc.setTextColor(15, 23, 42);
  doc.text(SCHOOL_INFO.program, pageWidth / 2, topY + (compact ? 10.6 : 14.5), {
    align: 'center',
  });

  const lineY = topY + logoSize + (compact ? 1.2 : 2.5);
  doc.setDrawColor(15, 23, 42);
  doc.setLineWidth(0.6);
  doc.line(marginX, lineY, pageWidth - marginX, lineY);
  doc.setLineWidth(0.2);
  doc.line(marginX, lineY + 1, pageWidth - marginX, lineY + 1);

  const titleY = lineY + (compact ? 4.6 : 6.8);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(compact ? 9 : 11.5);
  doc.setTextColor(15, 23, 42);
  doc.text(title.toUpperCase(), pageWidth / 2, titleY, { align: 'center' });

  let endY = titleY + (compact ? 2.2 : 3.5);
  if (subtitle) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(compact ? 6.8 : 8.2);
    doc.setTextColor(71, 85, 105);
    doc.text(subtitle, pageWidth / 2, titleY + (compact ? 3.5 : 4.8), {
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
// 1. REKOD KEHADIRAN MINGGUAN (A4 Portrait, 3 MS, 2 Kelas/MS, 20 Baris/Kelas)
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
  const marginX = 10;
  const contentWidth = pageWidth - marginX * 2; // 190mm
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

  const drawClassBlock = (kelas: KelasName, startY: number): number => {
    const clsStudents = students
      .filter((s) => s.kelas === kelas && s.statusAktif)
      .sort((a, b) => a.nama.localeCompare(b.nama, 'ms'));
    const rec = attendanceMap[kelas];
    const holidays = HARI_PERSEKOLAHAN.map((_, i) =>
      isHolidayWeek || Boolean(dayHolidayLabels?.[i]) || Boolean(rec?.dayHolidays?.[i])
    );
    const rowCount = Math.max(MIN_CLASS_ROWS, clsStudents.length);

    // Header bar
    doc.setFillColor(241, 245, 249);
    doc.setDrawColor(15, 23, 42);
    doc.setLineWidth(0.3);
    doc.rect(marginX, startY, contentWidth, 5.5, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(15, 23, 42);
    doc.text(
      isHolidayWeek
        ? `KELAS: ${kelas.toUpperCase()}  —  ${cleanHoliday.toUpperCase()}`
        : `KELAS: ${kelas.toUpperCase()}`,
      marginX + 2.5,
      startY + 3.9
    );

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(51, 65, 85);
    doc.text(
      `Bil. Murid: ${clsStudents.length} orang`,
      pageWidth - marginX - 2.5,
      startY + 3.8,
      { align: 'right' }
    );

    const dayHeaders = HARI_PERSEKOLAHAN.map(
      (h, i) => `${h.slice(0, 3).toUpperCase()}\n${formatTarikhPendek(dayDates[i])}`
    );

    const bodyRows: string[][] = [];
    for (let idx = 0; idx < rowCount; idx++) {
      const stu = clsStudents[idx];
      bodyRows.push([
        String(idx + 1),
        stu ? stu.nama : '',
        ...HARI_PERSEKOLAHAN.map((_, i) => (holidays[i] ? 'CUTI' : '')),
      ]);
    }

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

    // Keep row height compact so 2 x 20 rows + Rumusan Keseluruhan on Page 3 fit cleanly on A4
    const rowPadY = rowCount > 22 ? 0.35 : 0.45;
    const minRowH = rowCount > 22 ? 3.5 : 3.9;

    autoTable(doc, {
      startY: startY + 5.2,
      margin: { left: marginX, right: marginX },
      tableWidth: contentWidth,
      head: [['Bil', 'Senarai Nama Murid', ...dayHeaders]],
      body: bodyRows,
      foot: footRows,
      theme: 'grid',
      styles: {
        font: 'helvetica',
        fontSize: 7.2,
        cellPadding: { top: rowPadY, right: 1.4, bottom: rowPadY, left: 1.4 },
        lineColor: [15, 23, 42],
        lineWidth: 0.22,
        textColor: [15, 23, 42],
        minCellHeight: minRowH,
        overflow: 'ellipsize',
        valign: 'middle',
      },
      headStyles: {
        fillColor: [248, 250, 252],
        textColor: [15, 23, 42],
        fontStyle: 'bold',
        fontSize: 6.8,
        halign: 'center',
        cellPadding: { top: 0.9, right: 1, bottom: 0.9, left: 1 },
      },
      footStyles: {
        fillColor: [248, 250, 252],
        textColor: [15, 23, 42],
        fontStyle: 'bold',
        fontSize: 7,
        minCellHeight: 4.3,
        cellPadding: { top: 0.6, right: 1.4, bottom: 0.6, left: 1.4 },
      },
      columnStyles: {
        0: { cellWidth: 9, halign: 'center' },
        1: { cellWidth: 116, halign: 'left' },
        2: { cellWidth: 13, halign: 'center' },
        3: { cellWidth: 13, halign: 'center' },
        4: { cellWidth: 13, halign: 'center' },
        5: { cellWidth: 13, halign: 'center' },
        6: { cellWidth: 13, halign: 'center' },
      },
      didParseCell: (data) => {
        if (data.section === 'head' && data.column.index === 1) {
          data.cell.styles.halign = 'left';
        }
        if (data.section === 'body' && data.column.index >= 2) {
          const dayIdx = data.column.index - 2;
          if (holidays[dayIdx]) {
            data.cell.styles.fillColor = [241, 245, 249];
            data.cell.styles.fontSize = 5.8;
            data.cell.styles.textColor = [71, 85, 105];
            data.cell.styles.fontStyle = 'bold';
          }
        }
        if (data.section === 'body' && data.column.index === 1) {
          const text = String(data.cell.raw || '');
          // Slight shrink only for exceptionally long names so every name stays on 1 line
          if (text.length > 48) {
            data.cell.styles.fontSize = 6.2;
          } else if (text.length > 40) {
            data.cell.styles.fontSize = 6.8;
          }
        }
      },
    });

    const afterMainY =
      (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? startY + 95;

    // Rumusan Mingguan Kelas (H / TH / %) — blank for manual pen entry
    autoTable(doc, {
      startY: afterMainY,
      margin: { left: marginX, right: marginX },
      tableWidth: contentWidth,
      head: [
        [
          `Rumusan Mingguan Kelas (${kelas})`,
          'H (Jumlah Hadir)',
          'TH (Tidak Hadir)',
          '% (Peratus)',
        ],
      ],
      body: [
        isHolidayWeek
          ? [`Catatan: ${cleanHoliday}`, 'CUTI', 'CUTI', 'CUTI']
          : ['Jumlah keseluruhan kehadiran minggu ini', '', '', '%'],
      ],
      theme: 'grid',
      styles: {
        font: 'helvetica',
        fontSize: 7,
        lineColor: [15, 23, 42],
        lineWidth: 0.22,
        textColor: [15, 23, 42],
        cellPadding: { top: 0.85, right: 2, bottom: 0.85, left: 2 },
      },
      headStyles: {
        fillColor: [241, 245, 249],
        textColor: [15, 23, 42],
        fontStyle: 'bold',
        halign: 'center',
      },
      bodyStyles: {
        minCellHeight: 4.8,
      },
      columnStyles: {
        0: { cellWidth: 98, halign: 'left', textColor: [71, 85, 105] },
        1: { cellWidth: 30.6, halign: 'center' },
        2: { cellWidth: 30.6, halign: 'center' },
        3: { cellWidth: 30.8, halign: isHolidayWeek ? 'center' : 'right', fontStyle: 'bold' },
      },
      didParseCell: (data) => {
        if (data.section === 'head' && data.column.index === 0) {
          data.cell.styles.halign = 'left';
        }
      },
    });

    return (
      (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ??
      afterMainY + 10
    );
  };

  KELAS_PAIRS.forEach(([kelasA, kelasB], pageIdx) => {
    if (pageIdx > 0) doc.addPage();
    const isLastPage = pageIdx === KELAS_PAIRS.length - 1;

    let y = drawLetterhead(
      doc,
      'REKOD KEHADIRAN MURID',
      `${isHolidayWeek ? cleanHoliday.toUpperCase() : `Minggu ${minggu}`} · ${formatTarikhMelayu(dayDates[0])} hingga ${formatTarikhMelayu(dayDates[4])} · ${kelasA} & ${kelasB} (Muka Surat ${pageIdx + 1}/3)`,
      logos,
      true
    );

    y = drawClassBlock(kelasA, y);

    // Subtle dashed spacer line (NO "Pemisah Kelas" text)
    const divY = y + 2.4;
    doc.setDrawColor(148, 163, 184);
    doc.setLineDashPattern([1.8, 1.5], 0);
    doc.setLineWidth(0.25);
    doc.line(marginX, divY, pageWidth - marginX, divY);
    doc.setLineDashPattern([], 0);

    y = drawClassBlock(kelasB, divY + 2.4);

    if (isLastPage) {
      // Rumusan Keseluruhan Mingguan PPKI — ONLY on Page 3
      const boxY = Math.min(Math.max(y + 3, pageHeight - 28.5), pageHeight - 26.5);
      doc.setFillColor(248, 250, 252);
      doc.setDrawColor(15, 23, 42);
      doc.setLineWidth(0.3);
      doc.rect(marginX, boxY, contentWidth, 21, 'FD');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.5);
      doc.setTextColor(15, 23, 42);
      doc.text(
        isHolidayWeek
          ? `RUMUSAN KESELURUHAN MINGGUAN PPKI — CATATAN: ${cleanHoliday.toUpperCase()}`
          : `RUMUSAN KESELURUHAN MINGGUAN PPKI (SAUJANA 1 HINGGA SAUJANA 6 — MINGGU ${minggu})`,
        marginX + 2.5,
        boxY + 3.9
      );

      const cardW = (contentWidth - 10) / 3;
      const cards = [
        { label: 'JUMLAH MURID HADIR', value: isHolidayWeek ? 'CUTI' : '', suffix: '' },
        { label: 'JUMLAH MURID TIDAK HADIR', value: isHolidayWeek ? 'CUTI' : '', suffix: '' },
        { label: 'PERATUS KEHADIRAN MURID', value: isHolidayWeek ? cleanHoliday : '', suffix: isHolidayWeek ? '' : '%' },
      ];
      cards.forEach((c, idx) => {
        const cx = marginX + 2.5 + idx * (cardW + 2.5);
        doc.setFillColor(255, 255, 255);
        doc.rect(cx, boxY + 5.2, cardW, 9.8, 'FD');
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(6.2);
        doc.setTextColor(71, 85, 105);
        doc.text(c.label, cx + cardW / 2, boxY + 8.1, { align: 'center' });
        if (c.value) {
          doc.setFontSize(idx === 2 && c.value.length > 14 ? 6.8 : 8.2);
          doc.setTextColor(15, 23, 42);
          doc.text(c.value, cx + cardW / 2, boxY + 13.1, { align: 'center' });
        } else if (c.suffix) {
          doc.setFontSize(8.5);
          doc.text(c.suffix, cx + cardW - 2.5, boxY + 13.4, { align: 'right' });
        }
      });

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(partialHolidayNote && !isHolidayWeek ? 5.8 : 6.7);
      doc.setTextColor(71, 85, 105);
      doc.text(
        isHolidayWeek
          ? `Catatan: ${cleanHoliday} (Pengisian kehadiran dibekukan)`
          : partialHolidayNote
          ? partialHolidayNote
          : 'Petunjuk: ( / ) Hadir · ( 0 ) Tidak Hadir · ( S ) Sakit/MC · ( C ) Cuti Bersebab',
        marginX + 2.5,
        boxY + 18.8,
        { maxWidth: contentWidth - 78 }
      );
      doc.text(
        'Tandatangan Penyelaras HEM: ________________________',
        pageWidth - marginX - 2.5,
        boxY + 18.8,
        { align: 'right' }
      );
    } else {
      const footY = pageHeight - 8;
      doc.setDrawColor(203, 213, 225);
      doc.setLineWidth(0.2);
      doc.line(marginX, footY - 3, pageWidth - marginX, footY - 3);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(partialHolidayNote && !isHolidayWeek ? 6 : 7);
      doc.setTextColor(71, 85, 105);
      doc.text(
        isHolidayWeek
          ? `Catatan: ${cleanHoliday}`
          : partialHolidayNote
          ? partialHolidayNote
          : 'Petunjuk: ( / ) Hadir · ( 0 ) Tidak Hadir · ( S ) Sakit/MC · ( C ) Cuti Bersebab',
        marginX,
        footY,
        { maxWidth: contentWidth - 28 }
      );
      doc.text(`Muka Surat ${pageIdx + 1}/3`, pageWidth - marginX, footY, {
        align: 'right',
      });
    }
  });

  const safeSlug = isHolidayWeek
    ? cleanHoliday.replace(/[^a-zA-Z0-9]+/g, '_')
    : `Minggu_${minggu}`;
  doc.save(`Rekod_Kehadiran_${safeSlug}_${weekStartDate}.pdf`);
}

// ============================================================================
// 2. LAPORAN GURU BERTUGAS (Harian & Gabungan Mingguan Ahad–Khamis)
// ============================================================================
function renderDutyReportPage(
  doc: jsPDF,
  report: Omit<DutyReportRecord, 'id' | 'schoolCode' | 'ownerId' | 'createdAt' | 'updatedAt'>,
  logos: LoadedLogos,
  holidayLabel?: string
): void {
  const pageWidth = doc.internal.pageSize.getWidth();
  const marginX = 12;
  const contentWidth = pageWidth - marginX * 2; // 186mm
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

  let y = drawLetterhead(
    doc,
    'LAPORAN GURU BERTUGAS MINGGUAN',
    isHolidayWeek
      ? `${report.hari}, ${formatTarikhMelayu(report.tarikh)} · ${cleanHoliday.toUpperCase()} · Status: MINGGU CUTI`
      : `${report.hari}, ${formatTarikhMelayu(report.tarikh)} (Minggu ${report.minggu}) · Status: ${
          isBlankSlot
            ? 'Borang Sedia Cetak'
            : report.status === 'disahkan'
            ? 'Disemak / Dihantar'
            : 'Menunggu Semakan'
        }`,
    logos,
    false
  );

  if (isHolidayWeek) {
    doc.setFillColor(241, 245, 249);
    doc.setDrawColor(15, 23, 42);
    doc.setLineWidth(0.35);
    doc.rect(marginX, y, contentWidth, 8, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(15, 23, 42);
    doc.text(
      `CATATAN MINGGU CUTI SEKOLAH: ${cleanHoliday.toUpperCase()}`,
      pageWidth / 2,
      y + 5.2,
      { align: 'center' }
    );
    y += 10;
  }

  // Maklumat Guru & PPM Bertugas
  autoTable(doc, {
    startY: y,
    margin: { left: marginX, right: marginX },
    tableWidth: contentWidth,
    body: [
      [
        { content: 'Hari', styles: { fillColor: [241, 245, 249], fontStyle: 'bold' } },
        report.hari,
        { content: 'Tarikh', styles: { fillColor: [241, 245, 249], fontStyle: 'bold' } },
        `${formatTarikhMelayu(report.tarikh)} (${isHolidayWeek ? cleanHoliday : `M${report.minggu}`})`,
      ],
      [
        {
          content: 'Guru Bertugas\n(2 orang)',
          styles: { fillColor: [241, 245, 249], fontStyle: 'bold' },
        },
        {
          content: isHolidayWeek
            ? `CATATAN: ${cleanHoliday}`
            : `1. ${report.guruBertugas1 || (isBlankSlot ? '' : '-')}\n2. ${report.guruBertugas2 || (isBlankSlot ? '' : '-')}`,
          colSpan: 3,
        },
      ],
      [
        { content: 'PPM Bertugas', styles: { fillColor: [241, 245, 249], fontStyle: 'bold' } },
        { content: isHolidayWeek ? 'CUTI SEKOLAH' : report.ppmBertugas || (isBlankSlot ? '' : '-'), colSpan: 3 },
      ],
      [
        {
          content: 'Guru Tidak Hadir /\nSebab',
          styles: { fillColor: [241, 245, 249], fontStyle: 'bold' },
        },
        { content: isHolidayWeek ? '-' : report.guruTidakHadir || (isBlankSlot ? '' : '-'), colSpan: 3 },
      ],
      [
        {
          content: 'PPM Tidak Hadir /\nSebab',
          styles: { fillColor: [241, 245, 249], fontStyle: 'bold' },
        },
        { content: isHolidayWeek ? '-' : report.ppmTidakHadir || (isBlankSlot ? '' : '-'), colSpan: 3 },
      ],
      [
        {
          content: 'Jumlah Kehadiran\nGuru',
          styles: { fillColor: [241, 245, 249], fontStyle: 'bold' },
        },
        isHolidayWeek
          ? 'CUTI'
          : isBlankSlot
          ? `_____ / ${report.jumlahPenuhGuru}`
          : `${report.jumlahKehadiranGuru} / ${report.jumlahPenuhGuru}`,
        {
          content: 'Jumlah Kehadiran\nPPM',
          styles: { fillColor: [241, 245, 249], fontStyle: 'bold' },
        },
        isHolidayWeek
          ? 'CUTI'
          : isBlankSlot
          ? `_____ / ${report.jumlahPenuhPpm}`
          : `${report.jumlahKehadiranPpm} / ${report.jumlahPenuhPpm}`,
      ],
    ],
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 8.5,
      lineColor: [15, 23, 42],
      lineWidth: 0.25,
      textColor: [15, 23, 42],
      cellPadding: 2.4,
      valign: 'middle',
      minCellHeight: isBlankSlot ? 6.5 : 5.5,
    },
    columnStyles: {
      0: { cellWidth: 42 },
      1: { cellWidth: 51 },
      2: { cellWidth: 42 },
      3: { cellWidth: 51 },
    },
  });

  y = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? y + 60;

  // Statistik Kehadiran Pelajar
  y += 5;
  doc.setFillColor(15, 23, 42);
  doc.rect(marginX, y, contentWidth, 6.5, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(255, 255, 255);
  doc.text('STATISTIK KEHADIRAN PELAJAR', marginX + 3, y + 4.4);

  autoTable(doc, {
    startY: y + 6.5,
    margin: { left: marginX, right: marginX },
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
            isBlankSlot && report.jumlahPenuhPelajar === 0 ? '' : String(report.jumlahPenuhPelajar),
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
      fontSize: 8,
      cellPadding: 2.2,
    },
    bodyStyles: {
      fontStyle: 'bold',
      fontSize: 12,
      textColor: [15, 23, 42],
      cellPadding: 4,
      minCellHeight: 12,
    },
  });

  y = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? y + 25;

  // Laporan Guru Bertugas (1. Disiplin, 2. Kebersihan, 3. Hal-hal lain)
  y += 5;
  doc.setFillColor(15, 23, 42);
  doc.rect(marginX, y, contentWidth, 6.5, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(255, 255, 255);
  doc.text('LAPORAN GURU BERTUGAS', marginX + 3, y + 4.4);
  y += 6.5;

  const drawReviewBox = (
    heading: string,
    text: string,
    minHeight: number,
    tickLabel?: string,
    tickValue?: TahapRating
  ) => {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    const displayText = isHolidayWeek
      ? text || `Cuti Sekolah: ${cleanHoliday}`
      : text || (isBlankSlot ? '' : '-');
    const wrapped = displayText ? (doc.splitTextToSize(displayText, contentWidth - 10) as string[]) : [];
    const textHeight = Math.max(minHeight, wrapped.length * 4.3 + 5);
    const boxTotalHeight = 7 + textHeight + (tickLabel ? 10 : 4);

    doc.setDrawColor(15, 23, 42);
    doc.setLineWidth(0.25);
    doc.rect(marginX, y, contentWidth, boxTotalHeight);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(15, 23, 42);
    doc.text(heading, marginX + 3.5, y + 5);

    doc.setDrawColor(148, 163, 184);
    doc.setLineWidth(0.2);
    doc.rect(marginX + 3.5, y + 7, contentWidth - 7, textHeight);

    if (wrapped.length > 0) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(30, 41, 59);
      doc.text(wrapped, marginX + 5.5, y + 11.5);
    }

    if (tickLabel) {
      drawTickRow(doc, tickLabel, tickValue || '', marginX + 3.5, y + 9.5 + textHeight);
    }

    y += boxTotalHeight;
  };

  drawReviewBox(
    '1. Disiplin Pelajar : Ulasan',
    report.ulasanDisiplin,
    isHolidayWeek ? 17 : 20,
    'Tahap Keseluruhan Disiplin :',
    report.tahapDisiplin
  );
  drawReviewBox(
    '2. Kebersihan : Ulasan',
    report.ulasanKebersihan,
    isHolidayWeek ? 17 : 20,
    'Tahap Kebersihan Keseluruhan Kelas :',
    report.tahapKebersihan
  );
  drawReviewBox('3. Hal-hal lain :', report.halHalLain, isHolidayWeek ? 19 : 22);

  // Signature block
  const sigY = Math.min(Math.max(y + 10, 234), 258);
  const colW = (contentWidth - 18) / 2;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(15, 23, 42);
  doc.text('Laporan disediakan oleh :', marginX, sigY);
  doc.text('Laporan Disemak oleh :', marginX + colW + 18, sigY);

  doc.setDrawColor(30, 41, 59);
  doc.setLineDashPattern([0.8, 1], 0);
  doc.setLineWidth(0.25);
  doc.line(marginX, sigY + 18, marginX + colW, sigY + 18);
  doc.line(marginX + colW + 18, sigY + 18, pageWidth - marginX, sigY + 18);
  doc.setLineDashPattern([], 0);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.text(
    `(${report.disediakanOleh || '............................................'})`,
    marginX,
    sigY + 23
  );
  doc.text(
    `(${report.disemakOleh || '............................................'})`,
    marginX + colW + 18,
    sigY + 23
  );

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(71, 85, 105);
  doc.text('Guru Bertugas PPKI', marginX, sigY + 27);
  doc.text('Penolong Kanan PPKI / Pentadbir', marginX + colW + 18, sigY + 27);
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



