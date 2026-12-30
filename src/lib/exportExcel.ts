import * as XLSX from 'xlsx';
import {
  ATTENDANCE_META,
  HARI_PERSEKOLAHAN,
  KELAS_LIST,
  SCHOOL_INFO,
  type AttendanceChar,
  type BajuOrderRecord,
  type CashbookEntryRecord,
  type DutyReportRecord,
  type DutyScheduleRow,
  type KelasName,
  type MbpkFeeRecord,
  type NewStudentRegistrationRecord,
  type StudentRecord,
  type WeeklyAttendanceRecord,
} from '../types';
import {
  formatNoKp,
  formatTarikhLahir,
  formatTarikhMelayu,
  formatTarikhPendek,
  getEffectiveAge,
  getEffectiveDob,
  isLikelyMalaysianIcToken,
  normalizeDobInput,
  parseMalaysianIc,
} from './dateUtils';
import {
  computeYuranJumlah,
  getCashbookEligibleEntryAmount,
  roundRm,
} from './yuranSeedData';
import {
  formatKpmBreakRange,
  getKpm2027BreaksAfterWeek,
  getKpm2027WeekHolidayMeta,
} from './dutyScheduleSeed';

export function computeAttendanceStats(
  students: StudentRecord[],
  entries: Record<string, string>,
  dayHolidays: boolean[]
) {
  const activeStudents = students.filter((s) => s.statusAktif);
  const dailyHadir = [0, 0, 0, 0, 0];
  const dailyTidakHadir = [0, 0, 0, 0, 0];
  const dailyMarked = [0, 0, 0, 0, 0];

  let totalHadir = 0;
  let totalTidakHadir = 0;
  let totalPossible = 0;

  for (const stu of activeStudents) {
    const raw = (entries[stu.id] || '-----').padEnd(5, '-');
    for (let i = 0; i < 5; i++) {
      if (dayHolidays[i]) continue;
      const ch = raw[i] as AttendanceChar;
      if (ch === 'H') {
        dailyHadir[i]++;
        dailyMarked[i]++;
        totalHadir++;
        totalPossible++;
      } else if (ch === 'T' || ch === 'S' || ch === 'C') {
        dailyTidakHadir[i]++;
        dailyMarked[i]++;
        totalTidakHadir++;
        totalPossible++;
      }
    }
  }

  const peratusKehadiran =
    totalPossible > 0 ? Number(((totalHadir / totalPossible) * 100).toFixed(1)) : 0;

  return {
    totalMurid: activeStudents.length,
    totalHadir,
    totalTidakHadir,
    totalPossible,
    peratusKehadiran,
    dailyHadir,
    dailyTidakHadir,
    dailyMarked,
  };
}

export function exportWeeklyAttendanceExcel(
  weekStartDate: string,
  dayDates: string[],
  minggu: number,
  students: StudentRecord[],
  attendanceMap: Record<KelasName, WeeklyAttendanceRecord | undefined>,
  holidayLabel?: string,
  dayHolidayLabels?: (string | null)[]
): void {
  const wb = XLSX.utils.book_new();
  const cleanHoliday = (holidayLabel || '').trim();
  const isFullHoliday = Boolean(cleanHoliday);
  const partialNotes = !isFullHoliday && dayHolidayLabels
    ? dayHolidayLabels
        .map((lbl, i) =>
          lbl ? `${HARI_PERSEKOLAHAN[i]} ${formatTarikhPendek(dayDates[i])}: ${lbl}` : ''
        )
        .filter(Boolean)
        .join(' | ')
    : '';
  const headingTitle = isFullHoliday
    ? `RUMUSAN KEHADIRAN MINGGUAN — ${cleanHoliday.toUpperCase()} (${formatTarikhMelayu(dayDates[0])} hingga ${formatTarikhMelayu(dayDates[4])})`
    : `RUMUSAN KEHADIRAN MINGGUAN — MINGGU ${minggu} (${formatTarikhMelayu(dayDates[0])} hingga ${formatTarikhMelayu(dayDates[4])})`;

  // Sheet 1: Rumusan Keseluruhan
  const summaryRows: (string | number)[][] = [
    [SCHOOL_INFO.nama],
    [SCHOOL_INFO.alamat],
    [SCHOOL_INFO.program],
    [headingTitle],
    partialNotes ? [`Catatan Cuti KPM 2027 (Kumpulan A): ${partialNotes}`] : [],
    [
      'Kelas',
      'Bil. Murid Aktif',
      ...HARI_PERSEKOLAHAN.map((h, i) => `${h} (${formatTarikhPendek(dayDates[i])}) Hadir`),
      'Jumlah Murid Hadir',
      'Jumlah Murid Tidak Hadir',
      'Peratus Kehadiran (%)',
    ],
  ];

  let grandMurid = 0;
  let grandHadir = 0;
  let grandTidakHadir = 0;
  let grandPossible = 0;
  const grandDailyHadir = [0, 0, 0, 0, 0];

  for (const kelas of KELAS_LIST) {
    const classStudents = students.filter((s) => s.kelas === kelas && s.statusAktif);
    const rec = attendanceMap[kelas];
    const entries = rec?.entries || {};
    const holidays = HARI_PERSEKOLAHAN.map((_, i) =>
      isFullHoliday || Boolean(dayHolidayLabels?.[i]) || Boolean(rec?.dayHolidays?.[i])
    );
    const stats = computeAttendanceStats(classStudents, entries, holidays);

    grandMurid += stats.totalMurid;
    grandHadir += stats.totalHadir;
    grandTidakHadir += stats.totalTidakHadir;
    grandPossible += stats.totalPossible;
    for (let i = 0; i < 5; i++) {
      grandDailyHadir[i] += stats.dailyHadir[i];
    }

    summaryRows.push([
      kelas,
      stats.totalMurid,
      ...stats.dailyHadir.map((n, i) => (holidays[i] ? 'CUTI' : n)),
      stats.totalHadir,
      stats.totalTidakHadir,
      stats.peratusKehadiran,
    ]);
  }

  const grandPercent =
    grandPossible > 0 ? Number(((grandHadir / grandPossible) * 100).toFixed(1)) : 0;

  summaryRows.push([
    'JUMLAH KESELURUHAN',
    grandMurid,
    ...grandDailyHadir.map((n, i) => (isFullHoliday || Boolean(dayHolidayLabels?.[i]) ? 'CUTI' : n)),
    grandHadir,
    grandTidakHadir,
    grandPercent,
  ]);

  const wsSummary = XLSX.utils.aoa_to_sheet(summaryRows);
  wsSummary['!cols'] = [
    { wch: 22 },
    { wch: 15 },
    { wch: 16 },
    { wch: 16 },
    { wch: 16 },
    { wch: 16 },
    { wch: 16 },
    { wch: 19 },
    { wch: 22 },
    { wch: 20 },
  ];
  XLSX.utils.book_append_sheet(wb, wsSummary, 'Rumusan');

  // Individual class sheets (Saujana 1 .. Saujana 6)
  for (const kelas of KELAS_LIST) {
    const classStudents = students
      .filter((s) => s.kelas === kelas && s.statusAktif)
      .sort((a, b) => a.nama.localeCompare(b.nama, 'ms'));
    const rec = attendanceMap[kelas];
    const entries = rec?.entries || {};
    const holidays = HARI_PERSEKOLAHAN.map((_, i) =>
      isFullHoliday || Boolean(dayHolidayLabels?.[i]) || Boolean(rec?.dayHolidays?.[i])
    );
    const stats = computeAttendanceStats(classStudents, entries, holidays);

    const rows: (string | number)[][] = [
      [SCHOOL_INFO.nama],
      [SCHOOL_INFO.program],
      [
        isFullHoliday
          ? `REKOD KEHADIRAN MURID — ${kelas.toUpperCase()} | ${cleanHoliday.toUpperCase()}`
          : `REKOD KEHADIRAN MURID — ${kelas.toUpperCase()} | MINGGU ${minggu}`,
      ],
      [`Tempoh: ${formatTarikhMelayu(dayDates[0])} hingga ${formatTarikhMelayu(dayDates[4])}`],
      partialNotes ? [`Catatan Cuti: ${partialNotes}`] : [],
      [
        'Bil',
        'Nama Murid',
        'Jantina',
        ...HARI_PERSEKOLAHAN.map((h, i) => `${h} (${formatTarikhPendek(dayDates[i])})`),
        'Jumlah Hadir',
        'Jumlah Tidak Hadir',
        'Peratus (%)',
      ],
    ];

    classStudents.forEach((stu, idx) => {
      const code = (entries[stu.id] || '-----').padEnd(5, '-');
      let stuHadir = 0;
      let stuTidak = 0;
      const dayLabels = HARI_PERSEKOLAHAN.map((_, i) => {
        if (holidays[i]) return 'CUTI';
        const c = code[i] as AttendanceChar;
        if (c === 'H') stuHadir++;
        if (c === 'T' || c === 'S' || c === 'C') stuTidak++;
        return c === '-' ? '' : ATTENDANCE_META[c].label;
      });
      const denom = stuHadir + stuTidak;
      const pct = denom > 0 ? Number(((stuHadir / denom) * 100).toFixed(1)) : 0;

      rows.push([idx + 1, stu.nama, stu.jantina, ...dayLabels, stuHadir, stuTidak, pct]);
    });

    rows.push([]);
    rows.push([
      '',
      'JUMLAH MURID HADIR',
      '',
      ...stats.dailyHadir.map((n, i) => (holidays[i] ? 'CUTI' : n)),
      stats.totalHadir,
      '',
      '',
    ]);
    rows.push([
      '',
      'JUMLAH MURID TIDAK HADIR',
      '',
      ...stats.dailyTidakHadir.map((n, i) => (holidays[i] ? 'CUTI' : n)),
      '',
      stats.totalTidakHadir,
      '',
    ]);
    rows.push([
      '',
      'PERATUS KEHADIRAN MINGGUAN (%)',
      '',
      ...stats.dailyMarked.map((m, i) =>
        holidays[i] ? 'CUTI' : m > 0 ? Number(((stats.dailyHadir[i] / m) * 100).toFixed(1)) : 0
      ),
      '',
      '',
      stats.peratusKehadiran,
    ]);

    const ws = XLSX.utils.aoa_to_sheet(rows);
    ws['!cols'] = [
      { wch: 6 },
      { wch: 36 },
      { wch: 9 },
      { wch: 16 },
      { wch: 16 },
      { wch: 16 },
      { wch: 16 },
      { wch: 16 },
      { wch: 13 },
      { wch: 17 },
      { wch: 12 },
    ];
    XLSX.utils.book_append_sheet(wb, ws, kelas);
  }

  XLSX.writeFile(wb, `Kehadiran_PPKI_SMKDWMS_Minggu${minggu}_${weekStartDate}.xlsx`);
}

export function exportDutyReportsExcel(reports: DutyReportRecord[]): void {
  const wb = XLSX.utils.book_new();
  const rows: (string | number)[][] = [
    [SCHOOL_INFO.nama],
    [SCHOOL_INFO.alamat],
    [SCHOOL_INFO.program],
    ['REKOD LAPORAN GURU BERTUGAS'],
    [],
    [
      'Tarikh',
      'Hari',
      'Minggu',
      'Guru Bertugas 1',
      'Guru Bertugas 2',
      'PPM Bertugas',
      'Guru Tidak Hadir & Sebab',
      'PPM Tidak Hadir & Sebab',
      'Kehadiran Guru',
      'Kehadiran PPM',
      'Jumlah Penuh Pelajar',
      'Hadir Hari Ini',
      'Tidak Hadir',
      'Peratus Kehadiran (%)',
      'Tahap Disiplin',
      'Ulasan Disiplin',
      'Tahap Kebersihan',
      'Ulasan Kebersihan',
      'Hal-Hal Lain',
      'Disediakan Oleh',
      'Disemak Oleh',
      'Status',
    ],
  ];

  const sorted = [...reports].sort((a, b) => b.tarikh.localeCompare(a.tarikh));
  for (const r of sorted) {
    rows.push([
      r.tarikh,
      r.hari,
      r.minggu,
      r.guruBertugas1,
      r.guruBertugas2,
      r.ppmBertugas,
      r.guruTidakHadir,
      r.ppmTidakHadir,
      `${r.jumlahKehadiranGuru}/${r.jumlahPenuhGuru}`,
      `${r.jumlahKehadiranPpm}/${r.jumlahPenuhPpm}`,
      r.jumlahPenuhPelajar,
      r.jumlahKedatanganHariIni,
      r.jumlahPelajarTidakHadir,
      r.peratusKehadiranPelajar,
      r.tahapDisiplin || '-',
      r.ulasanDisiplin,
      r.tahapKebersihan || '-',
      r.ulasanKebersihan,
      r.halHalLain,
      r.disediakanOleh,
      r.disemakOleh,
      r.status === 'disahkan' ? 'Disahkan' : 'Draf',
    ]);
  }

  const ws = XLSX.utils.aoa_to_sheet(rows);
  ws['!cols'] = [
    { wch: 12 },
    { wch: 10 },
    { wch: 8 },
    { wch: 24 },
    { wch: 24 },
    { wch: 22 },
    { wch: 26 },
    { wch: 24 },
    { wch: 14 },
    { wch: 14 },
    { wch: 16 },
    { wch: 14 },
    { wch: 12 },
    { wch: 18 },
    { wch: 14 },
    { wch: 30 },
    { wch: 15 },
    { wch: 30 },
    { wch: 30 },
    { wch: 22 },
    { wch: 22 },
    { wch: 11 },
  ];
  XLSX.utils.book_append_sheet(wb, ws, 'Laporan Guru Bertugas');
  XLSX.writeFile(wb, `Laporan_Guru_Bertugas_PPKI_SMKDWMS.xlsx`);
}

export function exportStudentsExcel(
  students: StudentRecord[],
  preserveOrder = false,
  maskNoKp = false
): void {
  const wb = XLSX.utils.book_new();
  const list = preserveOrder
    ? students
    : [...students].sort((a, b) => {
        const cls = a.kelas.localeCompare(b.kelas, 'ms');
        return cls !== 0 ? cls : a.nama.localeCompare(b.nama, 'ms');
      });

  const rows: (string | number)[][] = [
    [SCHOOL_INFO.nama],
    [SCHOOL_INFO.program],
    ['PANGKALAN DATA MURID PPKI (SAUJANA 1 - SAUJANA 6)'],
    [],
    ['Bil', 'Nama Murid', 'Kelas', 'Jantina', 'No. KP', 'Tarikh Lahir', 'Umur', 'Kategori OKU'],
    ...list.map((s, idx) => {
      const effectiveDob = getEffectiveDob(s.tarikhLahir, s.noKp);
      const age = getEffectiveAge(s.tarikhLahir, s.noKp);
      const rawIc = formatNoKp(s.noKp);
      return [
        idx + 1,
        s.nama,
        s.kelas,
        s.jantina === 'L' ? 'Lelaki' : 'Perempuan',
        rawIc ? (maskNoKp ? '******-**-****' : rawIc) : '-',
        formatTarikhLahir(effectiveDob),
        age !== null ? `${age} tahun` : '-',
        s.kategoriOku || '-',
      ];
    }),
  ];

  const ws = XLSX.utils.aoa_to_sheet(rows);
  ws['!cols'] = [
    { wch: 6 },
    { wch: 36 },
    { wch: 14 },
    { wch: 12 },
    { wch: 18 },
    { wch: 14 },
    { wch: 12 },
    { wch: 24 },
  ];
  XLSX.utils.book_append_sheet(wb, ws, 'Senarai Murid');
  XLSX.writeFile(wb, 'Pangkalan_Data_Murid_PPKI_SMKDWMS.xlsx');
}

export interface ImportedStudentRow {
  nama: string;
  kelas: KelasName;
  jantina: 'L' | 'P';
  noKp: string;
  tarikhLahir: string;
  kategoriOku: string;
}

function parseKelasToken(raw: string, fallback: KelasName): KelasName {
  const clean = raw.toLowerCase().trim();
  if (!clean) return fallback;
  for (const k of KELAS_LIST) {
    const num = k.replace('Saujana ', '');
    if (
      clean === k.toLowerCase() ||
      clean.includes(k.toLowerCase()) ||
      clean === `s${num}` ||
      clean === `saujana${num}` ||
      clean === num
    ) {
      return k;
    }
  }
  return fallback;
}

function parseJantinaToken(raw: string): 'L' | 'P' | null {
  const clean = raw.toUpperCase().trim();
  if (!clean) return null;
  if (clean === 'L' || clean === 'M' || clean === 'LELAKI' || clean === 'L/B' || clean === 'BOY') {
    return 'L';
  }
  if (clean === 'P' || clean === 'F' || clean === 'PEREMPUAN' || clean === 'GIRL') {
    return 'P';
  }
  return null;
}

function isHeaderToken(val: string): boolean {
  const lower = val.toLowerCase().trim();
  return (
    lower === 'nama' ||
    lower === 'nama murid' ||
    lower === 'nama pelajar' ||
    lower === 'nama penuh' ||
    lower === 'bil' ||
    lower === 'no' ||
    lower === 'student name'
  );
}

export function downloadStudentsTemplateExcel(): void {
  const wb = XLSX.utils.book_new();
  const rows: string[][] = [
    ['Nama Murid', 'Kelas', 'Jantina', 'No. KP', 'Tarikh Lahir', 'Kategori OKU'],
    ...Array.from({ length: 20 }, () => ['', '', '', '', '', '']),
  ];
  const ws = XLSX.utils.aoa_to_sheet(rows);
  ws['!cols'] = [
    { wch: 40 },
    { wch: 16 },
    { wch: 12 },
    { wch: 18 },
    { wch: 16 },
    { wch: 28 },
  ];

  const guideRows: string[][] = [
    ['PANDUAN PENGISIAN TEMPLAT IMPORT MURID PPKI'],
    ['Lajur', 'Keterangan / Format Sah'],
    ['Nama Murid', 'Wajib diisi. Sekurang-kurangnya 2 aksara (contoh: MUHAMMAD ALI BIN ABU).'],
    ['Kelas', 'Saujana 1, Saujana 2, Saujana 3, Saujana 4, Saujana 5, atau Saujana 6 (atau 1–6).'],
    ['Jantina', 'L / Lelaki atau P / Perempuan (akan dikesan automatik daripada No. KP jika dikosongkan).'],
    ['No. KP', 'Pilihan. 12 digit MyKad/MyKid (contoh: 120514-02-5431). Tarikh Lahir & Umur akan dijana automatik.'],
    ['Tarikh Lahir', 'Pilihan (automatik daripada No. KP). Format DD/MM/YYYY atau YYYY-MM-DD.'],
    ['Kategori OKU', 'Pilihan (contoh: Masalah Pembelajaran, Autisme, Disleksia, ADHD).'],
    ['Had Sekali Import', 'Maksimum 150 rekod murid bagi setiap kali simpan pukal.'],
  ];
  const wsGuide = XLSX.utils.aoa_to_sheet(guideRows);
  wsGuide['!cols'] = [{ wch: 22 }, { wch: 78 }];

  XLSX.utils.book_append_sheet(wb, ws, 'Templat Murid');
  XLSX.utils.book_append_sheet(wb, wsGuide, 'Panduan');
  XLSX.writeFile(wb, 'Templat_Import_Murid_PPKI_SMKDWMS.xlsx');
}

export function parseBulkStudentsText(
  rawText: string,
  defaults: {
    kelas: KelasName;
    jantina: 'L' | 'P';
    kategoriOku: string;
  }
): ImportedStudentRow[] {
  const lines = rawText.split(/\r?\n/);
  const results: ImportedStudentRow[] = [];

  for (const rawLine of lines) {
    let line = rawLine.trim();
    if (!line) continue;

    // Strip leading numbering like "1. ", "1) ", "1 - "
    line = line.replace(/^\d+\s*[.)\-:]\s+/, '');
    if (!line) continue;

    // Split by tab (Excel/Google Sheets), semicolon, pipe, or comma
    const delimiter = line.includes('\t')
      ? '\t'
      : line.includes('|')
      ? '|'
      : line.includes(';')
      ? ';'
      : line.includes(',')
      ? ','
      : null;

    let parts = delimiter ? line.split(delimiter).map((p) => p.trim()) : [line];

    // If first column is purely a running number ("Bil") and there's a second column, skip it
    if (parts.length >= 2 && /^\d+$/.test(parts[0])) {
      parts = parts.slice(1);
    }

    const namaRaw = (parts[0] || '').trim();
    if (!namaRaw || namaRaw.length < 2 || isHeaderToken(namaRaw)) continue;

    let kelas: KelasName = defaults.kelas;
    let jantina: 'L' | 'P' = defaults.jantina;
    let noKp = '';
    let tarikhLahir = '';
    let kategoriOku = defaults.kategoriOku.trim();

    let kelasFound = false;
    let jantinaFound = false;
    let icFound = false;
    let dobFound = false;

    for (const token of parts.slice(1)) {
      if (!token) continue;
      if (!icFound && isLikelyMalaysianIcToken(token)) {
        const parsedIc = parseMalaysianIc(token);
        if (parsedIc) {
          noKp = parsedIc.formatted;
          icFound = true;
          if (!dobFound && parsedIc.dob) {
            tarikhLahir = parsedIc.dob;
            dobFound = true;
          }
          if (!jantinaFound && parsedIc.jantina) {
            jantina = parsedIc.jantina;
          }
          continue;
        }
      }
      if (!dobFound) {
        const parsedDob = normalizeDobInput(token);
        if (parsedDob) {
          tarikhLahir = parsedDob;
          dobFound = true;
          continue;
        }
      }
      if (!jantinaFound) {
        const parsedJ = parseJantinaToken(token);
        if (parsedJ) {
          jantina = parsedJ;
          jantinaFound = true;
          continue;
        }
      }
      if (!kelasFound) {
        const maybeKelas = parseKelasToken(token, defaults.kelas);
        const tokenLower = token.toLowerCase();
        const isExplicitKelas =
          tokenLower.includes('saujana') ||
          /^s[1-6]$/i.test(tokenLower) ||
          /^[1-6]$/.test(tokenLower);
        if (isExplicitKelas) {
          kelas = maybeKelas;
          kelasFound = true;
          continue;
        }
      }
      // Treat remaining non-empty token as Kategori OKU
      kategoriOku = token;
    }

    results.push({
      nama: namaRaw.slice(0, 140).toUpperCase(),
      kelas,
      jantina,
      noKp,
      tarikhLahir: getEffectiveDob(tarikhLahir, noKp),
      kategoriOku: kategoriOku.slice(0, 80),
    });
  }

  return results;
}

export async function parseStudentsExcelFile(
  file: File,
  fallbackKelas: KelasName = 'Saujana 1',
  fallbackJantina: 'L' | 'P' = 'L',
  fallbackKategori = ''
): Promise<ImportedStudentRow[]> {
  const buffer = await file.arrayBuffer();
  const wb = XLSX.read(buffer, { type: 'array' });
  const sheetName = wb.SheetNames[0];
  if (!sheetName) return [];
  const sheet = wb.Sheets[sheetName];

  // Scan top 10 rows to detect the actual header row (supports exported letterhead files)
  const matrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, defval: '' });
  let headerRowIdx = 0;
  for (let i = 0; i < Math.min(matrix.length, 10); i++) {
    const row = matrix[i] || [];
    const hasNameCol = row.some((cell) => {
      const s = String(cell || '').toLowerCase().trim();
      return s.includes('nama murid') || s.includes('nama pelajar') || s === 'nama' || s.includes('name');
    });
    if (hasNameCol) {
      headerRowIdx = i;
      break;
    }
  }

  const json = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
    defval: '',
    range: headerRowIdx,
  });

  const results: ImportedStudentRow[] = [];
  for (const row of json) {
    const keys = Object.keys(row);
    const getVal = (patterns: string[]) => {
      const k = keys.find((key) =>
        patterns.some((p) => key.toLowerCase().trim().includes(p))
      );
      return k ? String(row[k]).trim() : '';
    };

    const getRawVal = (patterns: string[]): unknown => {
      const k = keys.find((key) =>
        patterns.some((p) => key.toLowerCase().trim().includes(p))
      );
      return k ? row[k] : '';
    };

    const nama = getVal(['nama murid', 'nama pelajar', 'nama penuh', 'nama', 'name']);
    if (!nama || nama.length < 2 || isHeaderToken(nama)) continue;

    const rawKelas = getVal(['kelas', 'class']);
    const kelas = parseKelasToken(rawKelas, fallbackKelas);

    const rawNoKp = getVal([
      'no. kp',
      'no kp',
      'no. kad pengenalan',
      'no kad pengenalan',
      'kad pengenalan',
      'mykad',
      'mykid',
      'no. ic',
      'no ic',
      'ic',
    ]);
    const cleanRawNoKp = rawNoKp && rawNoKp !== '-' ? rawNoKp : '';
    const noKp = formatNoKp(cleanRawNoKp);
    const parsedIc = parseMalaysianIc(noKp);

    const rawJantina = getVal(['jantina', 'gender', 'l/p']);
    const jantina = parseJantinaToken(rawJantina) ?? parsedIc?.jantina ?? fallbackJantina;

    const rawDob = getRawVal(['tarikh lahir', 'lahir', 'dob', 'birth', 't.lahir']);
    const tarikhLahir = getEffectiveDob(normalizeDobInput(rawDob), noKp);

    const rawKategori = getVal(['kategori', 'oku', 'jenis']);
    const kategoriOku = (rawKategori && rawKategori !== '-' ? rawKategori : fallbackKategori).slice(
      0,
      80
    );

    results.push({
      nama: nama.slice(0, 140).toUpperCase(),
      kelas,
      jantina,
      noKp,
      tarikhLahir,
      kategoriOku,
    });
  }

  return results;
}

export function exportYuranMbpkExcel(
  fees: MbpkFeeRecord[],
  filterKelas: 'Semua' | KelasName = 'Semua',
  preserveOrder = false
): void {
  const wb = XLSX.utils.book_new();
  const baseFiltered = fees.filter(
    (f) => filterKelas === 'Semua' || f.kelas === filterKelas
  );
  const list = preserveOrder
    ? baseFiltered
    : [...baseFiltered].sort((a, b) => {
        const cls = a.kelas.localeCompare(b.kelas, 'ms');
        return cls !== 0 ? cls : a.nama.localeCompare(b.nama, 'ms');
      });

  const totals = list.reduce(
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

  const rows: (string | number)[][] = [
    [SCHOOL_INFO.nama],
    [SCHOOL_INFO.alamat],
    [`UNIT ${SCHOOL_INFO.program} — LEJAR KEWANGAN MBPK SAMANAN (${labelSkop})`],
    [],
    [
      'Bil',
      'Kelas',
      'Nama Murid',
      'Baki 2026',
      'Kecemerlangan 2027 (250)',
      'Modul (25)',
      'Yuran PIBG',
      'Baju Pengakap',
      'Jumlah (RM)',
      'Dibayar (RM)',
      'Baki (RM)',
      'Status',
      'Catatan',
    ],
    ...list.map((r, idx) => {
      const jumlah = computeYuranJumlah(r);
      const dibayar = roundRm(r.dibayar);
      const baki = roundRm(jumlah - dibayar);
      const status =
        baki <= 0 && jumlah >= 0
          ? 'Lunas'
          : dibayar > 0
          ? 'Separa'
          : 'Belum Bayar';
      return [
        idx + 1,
        r.kelas,
        r.nama,
        roundRm(r.baki2026),
        roundRm(r.kecemerlangan2027),
        roundRm(r.modul),
        roundRm(r.yuranPibg),
        roundRm(r.bajuPengakap),
        jumlah,
        dibayar,
        baki,
        status,
        r.catatan || '',
      ];
    }),
    [
      '',
      '',
      'JUMLAH KESELURUHAN',
      totals.baki2026,
      totals.kecemerlangan2027,
      totals.modul,
      totals.yuranPibg,
      totals.bajuPengakap,
      totals.jumlah,
      totals.dibayar,
      totals.baki,
      '',
      '',
    ],
  ];

  const ws = XLSX.utils.aoa_to_sheet(rows);
  ws['!cols'] = [
    { wch: 6 },
    { wch: 12 },
    { wch: 40 },
    { wch: 12 },
    { wch: 20 },
    { wch: 12 },
    { wch: 12 },
    { wch: 14 },
    { wch: 14 },
    { wch: 14 },
    { wch: 14 },
    { wch: 14 },
    { wch: 26 },
  ];

  // Format currency columns cleanly (cols D..K, index 3..10)
  for (let r = 5; r < rows.length; r++) {
    for (let c = 3; c <= 10; c++) {
      const ref = XLSX.utils.encode_cell({ r, c });
      if (ws[ref] && typeof ws[ref].v === 'number') {
        ws[ref].z = '#,##0.00';
      }
    }
  }

  XLSX.utils.book_append_sheet(wb, ws, 'Lejar Yuran MBPK');
  const slug =
    filterKelas === 'Semua' ? 'Semua_Kelas' : filterKelas.replace(/\s+/g, '_');
  XLSX.writeFile(wb, `Lejar_Kewangan_MBPK_Samanan_${slug}.xlsx`);
}

export interface CashbookExcelMeta {
  namaMurid?: string;
  kecemerlanganAmount?: number;
  bakiYuranBelumDibayar?: number;
  baki2026?: number;
}

export function exportCashbookKelasExcel(
  kelas: KelasName,
  entries: CashbookEntryRecord[],
  meta?: CashbookExcelMeta
): void {
  const wb = XLSX.utils.book_new();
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

  let running = baki2026;
  let totalDebit = baki2026;
  let totalKredit = 0;

  const filledRows: (string | number)[][] = [
    [1, '4/1/2027', 'Baki 2026', baki2026, '', baki2026],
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
      idx + 2,
      formatTarikhPendek(e.tarikh),
      perkaraText,
      debit > 0 ? debit : '',
      kredit > 0 ? kredit : '',
      running,
    ]);
  });

  const totalDataRows = Math.max(20, filledRows.length);
  const bodyRows: (string | number)[][] = [];
  for (let i = 0; i < totalDataRows; i++) {
    bodyRows.push(i < filledRows.length ? filledRows[i] : [i + 1, '', '', '', '', '']);
  }

  const rows: (string | number)[][] = [
    [SCHOOL_INFO.nama],
    [SCHOOL_INFO.alamat],
    [`UNIT ${SCHOOL_INFO.program}`],
    ['BUKU TUNAI DIGITAL MBPK SAMANAN'],
    [],
    ['Nama Murid:', namaMurid, '', 'Kelas:', kelas, ''],
    [
      'Bayaran Kecemerlangan:',
      `RM ${kecemerlanganAmount.toFixed(2)}`,
      '',
      'Baki Yuran Belum Dibayar:',
      `RM ${bakiYuranBelumDibayar.toFixed(2)}`,
      '',
    ],
    [],
    ['Bil', 'Tarikh', 'Perkara', 'Debit (RM)', 'Kredit (RM)', 'Baki (RM)'],
    ...bodyRows,
    [
      '',
      '',
      'JUMLAH KESELURUHAN (HALAMAN INI)',
      totalDebit,
      totalKredit,
      roundRm(totalDebit - totalKredit),
    ],
  ];

  const ws = XLSX.utils.aoa_to_sheet(rows);
  ws['!cols'] = [
    { wch: 6 },
    { wch: 15 },
    { wch: 48 },
    { wch: 15 },
    { wch: 15 },
    { wch: 15 },
  ];

  for (let r = 9; r < rows.length; r++) {
    for (let c = 3; c <= 5; c++) {
      const ref = XLSX.utils.encode_cell({ r, c });
      if (ws[ref] && typeof ws[ref].v === 'number') {
        ws[ref].z = '#,##0.00';
      }
    }
  }

  XLSX.utils.book_append_sheet(wb, ws, kelas);
  XLSX.writeFile(wb, `Buku_Tunai_PPKI_${kelas.replace(/\s+/g, '_')}.xlsx`);
}

export function exportDutyScheduleExcel(rows: DutyScheduleRow[], tahunSesi?: number): void {
  const wb = XLSX.utils.book_new();
  const titleYear = tahunSesi || new Date().getFullYear();

  const sheetRows: (string | number)[][] = [
    [SCHOOL_INFO.nama],
    [SCHOOL_INFO.program],
    [`JADUAL GURU & PPM BERTUGAS — TAKWIM KPM KUMPULAN A (KEDAH) ${titleYear}`],
    [],
    ['Bil', 'Minggu', 'Tarikh', 'Guru Bertugas (2 Orang)', 'PPM Bertugas (3 Orang)', 'Catatan Cuti (KPM 2027)'],
  ];

  const merges: XLSX.Range[] = [
    { s: { r: 0, c: 0 }, e: { r: 0, c: 5 } },
    { s: { r: 1, c: 0 }, e: { r: 1, c: 5 } },
    { s: { r: 2, c: 0 }, e: { r: 2, c: 5 } },
  ];

  rows.forEach((r, idx) => {
    const hol = getKpm2027WeekHolidayMeta(r.minggu);
    const holidayText = hol.entries.map((e) => `${e.dateLabel}: ${e.name}`).join('; ');

    if (hol.isFullHolidayWeek) {
      sheetRows.push([
        idx + 1,
        `M${r.minggu} (CUTI)`,
        r.tarikh || '',
        `${hol.fullHolidayTitle} — TIADA GURU / PPM BERTUGAS`,
        '',
        holidayText,
      ]);
    } else {
      const guruLines = [`1. ${r.guru1 || ''}`.trimEnd(), `2. ${r.guru2 || ''}`.trimEnd()].join('\n');
      const ppmLines = [
        `1. ${r.ppm1 || ''}`.trimEnd(),
        `2. ${r.ppm2 || ''}`.trimEnd(),
        `3. ${r.ppm3 || ''}`.trimEnd(),
      ].join('\n');
      const note = hol.schoolDayNote
        ? `${holidayText} (${hol.schoolDayNote})`
        : holidayText;
      sheetRows.push([idx + 1, `M${r.minggu}`, r.tarikh || '', guruLines, ppmLines, note]);
    }

    const breaksAfter = getKpm2027BreaksAfterWeek(r.minggu);
    for (const brk of breaksAfter) {
      const rowIdx = sheetRows.length;
      sheetRows.push([
        `${brk.label.toUpperCase()} (${formatKpmBreakRange(brk)})${brk.note ? ` — ${brk.note}` : ''}`,
        '',
        '',
        '',
        '',
        '',
      ]);
      merges.push({ s: { r: rowIdx, c: 0 }, e: { r: rowIdx, c: 5 } });
    }
  });

  const ws = XLSX.utils.aoa_to_sheet(sheetRows);
  ws['!cols'] = [
    { wch: 6 },
    { wch: 10 },
    { wch: 22 },
    { wch: 36 },
    { wch: 36 },
    { wch: 44 },
  ];
  ws['!merges'] = merges;

  XLSX.utils.book_append_sheet(wb, ws, 'Jadual KPM 2027');
  XLSX.writeFile(wb, `Jadual_Guru_PPM_Bertugas_KPM_Kumpulan_A_${titleYear}.xlsx`);
}

export function exportPerdanaDutyScheduleExcel(
  rows: DutyScheduleRow[],
  tahunSesi?: number,
  ppkiRows?: DutyScheduleRow[]
): void {
  const wb = XLSX.utils.book_new();
  const titleYear = tahunSesi || new Date().getFullYear();
  const ppkiByMinggu = new Map<number, DutyScheduleRow>();
  for (const p of ppkiRows || []) {
    ppkiByMinggu.set(p.minggu, p);
  }

  const sheetRows: (string | number)[][] = [
    [SCHOOL_INFO.nama],
    [`JADUAL GURU BERTUGAS PERDANA — TAKWIM KPM KUMPULAN A (KEDAH) ${titleYear}`],
    [],
    ['Bil', 'Minggu', 'Tarikh', 'Guru Bertugas PPKI (2 Orang)', 'Guru Bertugas Perdana (4 Orang)'],
  ];

  const merges: XLSX.Range[] = [
    { s: { r: 0, c: 0 }, e: { r: 0, c: 4 } },
    { s: { r: 1, c: 0 }, e: { r: 1, c: 4 } },
  ];

  rows.forEach((r, idx) => {
    const hol = getKpm2027WeekHolidayMeta(r.minggu);
    const holidayText = hol.entries.map((e) => `${e.dateLabel}: ${e.name}`).join('; ');

    if (hol.isFullHolidayWeek) {
      const rowIdx = sheetRows.length;
      sheetRows.push([
        idx + 1,
        `M${r.minggu} (CUTI)`,
        r.tarikh || '',
        `${hol.fullHolidayTitle} — TIADA GURU BERTUGAS${holidayText ? ` (${holidayText})` : ''}`,
        '',
      ]);
      merges.push({ s: { r: rowIdx, c: 3 }, e: { r: rowIdx, c: 4 } });
    } else {
      const ppki = ppkiByMinggu.get(r.minggu);
      const ppkiLines = [
        `1. ${ppki?.guru1 || ''}`.trimEnd(),
        `2. ${ppki?.guru2 || ''}`.trimEnd(),
      ].join('\n');
      const perdanaLines = [
        `1. ${r.guru1 || ''}`.trimEnd(),
        `2. ${r.guru2 || ''}`.trimEnd(),
        `3. ${r.ppm1 || ''}`.trimEnd(),
        `4. ${r.ppm2 || ''}`.trimEnd(),
      ].join('\n');
      sheetRows.push([idx + 1, `M${r.minggu}`, r.tarikh || '', ppkiLines, perdanaLines]);
    }

    const breaksAfter = getKpm2027BreaksAfterWeek(r.minggu);
    for (const brk of breaksAfter) {
      const rowIdx = sheetRows.length;
      sheetRows.push([
        `${brk.label.toUpperCase()} (${formatKpmBreakRange(brk)})${brk.note ? ` — ${brk.note}` : ''}`,
        '',
        '',
        '',
        '',
      ]);
      merges.push({ s: { r: rowIdx, c: 0 }, e: { r: rowIdx, c: 4 } });
    }
  });

  const ws = XLSX.utils.aoa_to_sheet(sheetRows);
  ws['!cols'] = [
    { wch: 6 },
    { wch: 10 },
    { wch: 22 },
    { wch: 38 },
    { wch: 42 },
  ];
  ws['!merges'] = merges;

  XLSX.utils.book_append_sheet(wb, ws, 'Guru Bertugas Perdana');
  XLSX.writeFile(wb, `Jadual_Guru_Bertugas_Perdana_${titleYear}.xlsx`);
}

function buildBajuSupplierBreakdown(orders: BajuOrderRecord[]) {
  const summaryMap = new Map<
    string,
    { jenisBaju: string; saiz: string; harga: number; kuantiti: number; jumlah: number }
  >();
  let totalPieces = 0;
  let totalAmount = 0;

  for (const o of orders) {
    for (const it of o.items) {
      const jenisBaju = it.jenisBaju.trim();
      const saiz = (it.saiz || '-').trim();
      const harga = roundRm(Number(it.harga) || 0);
      const kuantiti = Number(it.kuantiti) || 0;
      const jumlah = roundRm(Number(it.jumlah) || qtyPriceFallback(kuantiti, harga));
      totalPieces += kuantiti;
      totalAmount = roundRm(totalAmount + jumlah);

      const key = `${jenisBaju.toLowerCase()}||${saiz.toLowerCase()}||${harga.toFixed(2)}`;
      const existing = summaryMap.get(key);
      if (existing) {
        existing.kuantiti += kuantiti;
        existing.jumlah = roundRm(existing.jumlah + jumlah);
      } else {
        summaryMap.set(key, {
          jenisBaju,
          saiz,
          harga,
          kuantiti,
          jumlah,
        });
      }
    }
  }

  const rows = Array.from(summaryMap.values()).sort(
    (a, b) =>
      a.jenisBaju.localeCompare(b.jenisBaju, 'ms') ||
      a.saiz.localeCompare(b.saiz, 'ms') ||
      a.harga - b.harga
  );

  return { rows, totalPieces, totalAmount };
}

function qtyPriceFallback(qty: number, price: number): number {
  return roundRm(qty * price);
}

export function exportBajuOrdersExcel(orders: BajuOrderRecord[], includeSummary = false): void {
  const wb = XLSX.utils.book_new();
  const detailRows: (string | number)[][] = [
    [SCHOOL_INFO.nama],
    [SCHOOL_INFO.program],
    ['SENARAI PEMBELIAN BAJU PPKI'],
    [],
    ['Bil', 'No. Invois', 'Tarikh', 'Nama Murid', 'Nama Waris', 'No. Telefon', 'Butiran Baju', 'Jumlah (RM)', 'Status', 'Catatan'],
    ...orders.map((o, idx) => [
      idx + 1,
      o.noInvois,
      o.tarikh,
      o.namaMurid,
      o.namaWaris,
      o.noTelefon || '-',
      o.items
        .map((it) => `${it.jenisBaju} (${it.saiz || '-'}) x${it.kuantiti} @ RM${it.harga.toFixed(2)}`)
        .join('\n'),
      o.jumlahBayaran,
      o.status,
      o.catatan || '',
    ]),
  ];

  const ws1 = XLSX.utils.aoa_to_sheet(detailRows);
  ws1['!cols'] = [
    { wch: 6 },
    { wch: 18 },
    { wch: 12 },
    { wch: 30 },
    { wch: 24 },
    { wch: 16 },
    { wch: 38 },
    { wch: 14 },
    { wch: 14 },
    { wch: 24 },
  ];
  XLSX.utils.book_append_sheet(wb, ws1, 'Senarai Pesanan');

  if (includeSummary) {
    const { rows, totalPieces, totalAmount } = buildBajuSupplierBreakdown(orders);
    const summaryRows: (string | number)[][] = [
      [SCHOOL_INFO.nama],
      [SCHOOL_INFO.program],
      ['RUMUSAN PEMBELIAN BAJU MENGIKUT JENIS, SAIZ & HARGA (UNTUK PENGEDAR)'],
      [],
      ['Bil', 'Jenis Baju', 'Saiz', 'Harga Seunit (RM)', 'Jumlah Kuantiti (Helai)', 'Jumlah Harga (RM)'],
      ...rows.map((s, idx) => [idx + 1, s.jenisBaju, s.saiz, s.harga, s.kuantiti, s.jumlah]),
      ['', 'JUMLAH KESELURUHAN', '', '', totalPieces, totalAmount],
    ];
    const ws2 = XLSX.utils.aoa_to_sheet(summaryRows);
    ws2['!cols'] = [{ wch: 6 }, { wch: 32 }, { wch: 12 }, { wch: 18 }, { wch: 22 }, { wch: 18 }];
    XLSX.utils.book_append_sheet(wb, ws2, 'Rumusan Pengedar');
  }

  XLSX.writeFile(wb, 'Senarai_Pembelian_Baju_PPKI_SMKDWMS.xlsx');
}

export function exportBajuSupplierSummaryExcel(orders: BajuOrderRecord[]): void {
  const wb = XLSX.utils.book_new();
  const { rows, totalPieces, totalAmount } = buildBajuSupplierBreakdown(orders);
  const today = new Date().toLocaleDateString('ms-MY');

  const summaryRows: (string | number)[][] = [
    [SCHOOL_INFO.nama],
    [SCHOOL_INFO.program],
    ['RUMUSAN TEMPAHAN BAJU UNTUK PENGEDAR (JENIS, SAIZ & HARGA)'],
    [`Tarikh Dijana: ${today}`],
    [],
    ['Bil', 'Jenis Baju', 'Saiz', 'Harga Seunit (RM)', 'Jumlah Kuantiti (Helai)', 'Jumlah Harga (RM)'],
    ...rows.map((s, idx) => [idx + 1, s.jenisBaju, s.saiz, s.harga, s.kuantiti, s.jumlah]),
    ['', 'JUMLAH KESELURUHAN', '', '', totalPieces, totalAmount],
  ];

  const ws = XLSX.utils.aoa_to_sheet(summaryRows);
  ws['!cols'] = [{ wch: 6 }, { wch: 32 }, { wch: 12 }, { wch: 18 }, { wch: 22 }, { wch: 18 }];
  XLSX.utils.book_append_sheet(wb, ws, 'Rumusan Pengedar');

  XLSX.writeFile(wb, 'Rumusan_Pengedar_Baju_PPKI_SMKDWMS.xlsx');
}

export function exportNewStudentRegistrationsExcel(
  records: NewStudentRegistrationRecord[]
): void {
  const wb = XLSX.utils.book_new();
  const rows: (string | number)[][] = [
    [SCHOOL_INFO.nama],
    [SCHOOL_INFO.program],
    ['SENARAI PENDAFTARAN MURID BAHARU'],
    [],
    ['Bil', 'Tarikh Daftar', 'Nama Penuh Murid', 'Sekolah Rendah', 'Nama Penuh Waris', 'No. Telefon Ibu', 'No. Telefon Ayah'],
    ...records.map((r, idx) => [
      idx + 1,
      r.tarikhDaftar,
      r.namaMurid,
      r.sekolahRendah,
      r.namaWaris,
      r.noTelIbu || '-',
      r.noTelAyah || '-',
    ]),
  ];
  const ws = XLSX.utils.aoa_to_sheet(rows);
  ws['!cols'] = [
    { wch: 6 },
    { wch: 14 },
    { wch: 34 },
    { wch: 32 },
    { wch: 28 },
    { wch: 18 },
    { wch: 18 },
  ];
  XLSX.utils.book_append_sheet(wb, ws, 'Pendaftaran Murid Baharu');
  XLSX.writeFile(wb, 'Senarai_Pendaftaran_Murid_Baharu_PPKI_SMKDWMS.xlsx');
}





