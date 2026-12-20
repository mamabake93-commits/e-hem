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
import { formatTarikhMelayu, formatTarikhPendek } from './dateUtils';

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
  attendanceMap: Record<KelasName, WeeklyAttendanceRecord | undefined>
): void {
  const wb = XLSX.utils.book_new();

  // Sheet 1: Rumusan Keseluruhan
  const summaryRows: (string | number)[][] = [
    [SCHOOL_INFO.nama],
    [SCHOOL_INFO.alamat],
    [SCHOOL_INFO.program],
    [`RUMUSAN KEHADIRAN MINGGUAN — MINGGU ${minggu} (${formatTarikhMelayu(dayDates[0])} hingga ${formatTarikhMelayu(dayDates[4])})`],
    [],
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
    const holidays = rec?.dayHolidays || [false, false, false, false, false];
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
    ...grandDailyHadir,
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
    const holidays = rec?.dayHolidays || [false, false, false, false, false];
    const stats = computeAttendanceStats(classStudents, entries, holidays);

    const rows: (string | number)[][] = [
      [SCHOOL_INFO.nama],
      [SCHOOL_INFO.program],
      [`REKOD KEHADIRAN MURID — ${kelas.toUpperCase()} | MINGGU ${minggu}`],
      [`Tempoh: ${formatTarikhMelayu(dayDates[0])} hingga ${formatTarikhMelayu(dayDates[4])}`],
      [],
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

export function exportStudentsExcel(students: StudentRecord[]): void {
  const wb = XLSX.utils.book_new();
  const sorted = [...students].sort((a, b) => {
    const cls = a.kelas.localeCompare(b.kelas, 'ms');
    return cls !== 0 ? cls : a.nama.localeCompare(b.nama, 'ms');
  });

  const rows: (string | number)[][] = [
    [SCHOOL_INFO.nama],
    [SCHOOL_INFO.program],
    ['PANGKALAN DATA MURID PPKI (SAUJANA 1 - SAUJANA 6)'],
    [],
    ['Bil', 'Nama Murid', 'Kelas', 'Jantina', 'Kategori OKU', 'Status'],
    ...sorted.map((s, idx) => [
      idx + 1,
      s.nama,
      s.kelas,
      s.jantina === 'L' ? 'Lelaki' : 'Perempuan',
      s.kategoriOku || '-',
      s.statusAktif ? 'Aktif' : 'Tidak Aktif',
    ]),
  ];

  const ws = XLSX.utils.aoa_to_sheet(rows);
  ws['!cols'] = [
    { wch: 6 },
    { wch: 38 },
    { wch: 14 },
    { wch: 12 },
    { wch: 22 },
    { wch: 14 },
  ];
  XLSX.utils.book_append_sheet(wb, ws, 'Senarai Murid');
  XLSX.writeFile(wb, 'Pangkalan_Data_Murid_PPKI_SMKDWMS.xlsx');
}

export interface ImportedStudentRow {
  nama: string;
  kelas: KelasName;
  jantina: 'L' | 'P';
  kategoriOku: string;
}

export async function parseStudentsExcelFile(file: File): Promise<ImportedStudentRow[]> {
  const buffer = await file.arrayBuffer();
  const wb = XLSX.read(buffer, { type: 'array' });
  const sheetName = wb.SheetNames[0];
  if (!sheetName) return [];
  const sheet = wb.Sheets[sheetName];
  const json = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: '' });

  const results: ImportedStudentRow[] = [];
  for (const row of json) {
    const keys = Object.keys(row);
    const getVal = (patterns: string[]) => {
      const k = keys.find((key) =>
        patterns.some((p) => key.toLowerCase().trim().includes(p))
      );
      return k ? String(row[k]).trim() : '';
    };

    const nama = getVal(['nama murid', 'nama pelajar', 'nama', 'name']);
    if (!nama || nama.length < 2) continue;

    const rawKelas = getVal(['kelas', 'class']).toLowerCase();
    let kelas: KelasName = 'Saujana 1';
    for (const k of KELAS_LIST) {
      if (rawKelas.includes(k.toLowerCase()) || rawKelas.includes(k.replace('Saujana ', ''))) {
        kelas = k;
        break;
      }
    }

    const rawJantina = getVal(['jantina', 'gender', 'l/p']).toUpperCase();
    const jantina: 'L' | 'P' = rawJantina.startsWith('P') || rawJantina.includes('PEREMPUAN') ? 'P' : 'L';
    const kategoriOku = getVal(['kategori', 'oku', 'jenis']).slice(0, 80);

    results.push({ nama: nama.slice(0, 140), kelas, jantina, kategoriOku });
  }

  return results;
}
