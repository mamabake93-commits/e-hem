import { HARI_PERSEKOLAHAN, type HariPersekolahan, type KelasName } from '../types';

const BULAN_PENUH = [
  'Januari',
  'Februari',
  'Mac',
  'April',
  'Mei',
  'Jun',
  'Julai',
  'Ogos',
  'September',
  'Oktober',
  'November',
  'Disember',
];

const BULAN_RINGKAS = [
  'Jan',
  'Feb',
  'Mac',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Ogo',
  'Sep',
  'Okt',
  'Nov',
  'Dis',
];

export function toDateStr(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function parseDateStr(dateStr: string): Date {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

/**
 * Returns the Sunday (Ahad) start date of the Kedah school week containing `date`.
 * In Kedah, the school week runs Sunday (0) to Thursday (4).
 * Friday (5) and Saturday (6) snap to the most recent Sunday.
 */
export function getWeekStartSunday(date: Date = new Date()): string {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const day = d.getDay(); // 0 = Sunday
  d.setDate(d.getDate() - day);
  return toDateStr(d);
}

export function getSchoolWeekDates(sundayDateStr: string): string[] {
  const start = parseDateStr(sundayDateStr);
  const dates: string[] = [];
  for (let i = 0; i < 5; i++) {
    const d = new Date(start);
    d.setDate(start.getDate() + i);
    dates.push(toDateStr(d));
  }
  return dates;
}

export function addDaysToDateStr(dateStr: string, days: number): string {
  const d = parseDateStr(dateStr);
  d.setDate(d.getDate() + days);
  return toDateStr(d);
}

export function getSchoolWeekNumber(dateStr: string): number {
  const d = parseDateStr(dateStr);
  const startOfYear = new Date(d.getFullYear(), 0, 1);
  const firstSunday = new Date(startOfYear);
  const dayOffset = startOfYear.getDay();
  if (dayOffset !== 0) {
    firstSunday.setDate(startOfYear.getDate() - dayOffset);
  }
  const diffDays = Math.floor((d.getTime() - firstSunday.getTime()) / (1000 * 60 * 60 * 24));
  const week = Math.floor(diffDays / 7) + 1;
  return Math.max(1, Math.min(53, week));
}

export function formatTarikhPendek(dateStr: string): string {
  if (!dateStr || !dateStr.includes('-')) return dateStr;
  const d = parseDateStr(dateStr);
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export function formatTarikhMelayu(dateStr: string): string {
  if (!dateStr || !dateStr.includes('-')) return dateStr;
  const d = parseDateStr(dateStr);
  return `${d.getDate()} ${BULAN_PENUH[d.getMonth()]} ${d.getFullYear()}`;
}

export function formatTarikhRingkas(dateStr: string): string {
  if (!dateStr || !dateStr.includes('-')) return dateStr;
  const d = parseDateStr(dateStr);
  return `${d.getDate()} ${BULAN_RINGKAS[d.getMonth()]} ${d.getFullYear()}`;
}

export function getHariFromDateStr(dateStr: string): HariPersekolahan {
  const day = parseDateStr(dateStr).getDay();
  if (day >= 0 && day <= 4) {
    return HARI_PERSEKOLAHAN[day];
  }
  return 'Ahad';
}

/**
 * Returns 0 (Ahad) .. 4 (Khamis) for Kedah school days, or -1 for Jumaat/Sabtu.
 */
export function getSchoolDayIndex(dateStr: string): number {
  const day = parseDateStr(dateStr).getDay();
  return day >= 0 && day <= 4 ? day : -1;
}

export function getDefaultSchoolDateStr(): string {
  const now = new Date();
  const day = now.getDay();
  // If Friday (5) or Saturday (6), default to Thursday (4) of current week
  if (day === 5) {
    const d = new Date(now);
    d.setDate(now.getDate() - 1);
    return toDateStr(d);
  }
  if (day === 6) {
    const d = new Date(now);
    d.setDate(now.getDate() - 2);
    return toDateStr(d);
  }
  return toDateStr(now);
}

export function kelasToSlug(kelas: KelasName): string {
  return kelas.toLowerCase().replace(/\s+/g, '-');
}

export function makeAttendanceDocId(weekStartDate: string, kelas: KelasName): string {
  return `${weekStartDate}_${kelasToSlug(kelas)}`;
}

export function makeDutyReportDocId(tarikh: string): string {
  return `rpt_${tarikh}`;
}
