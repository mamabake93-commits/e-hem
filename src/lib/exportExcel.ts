import * as XLSX from 'xlsx';
import {
  ATTENDANCE_META,
  HARI_PERSEKOLAHAN,
  KELAS_LIST,
  SCHOOL_INFO,
  type AttendanceChar,
  type DutyReportRecord,
  type KelasName,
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
