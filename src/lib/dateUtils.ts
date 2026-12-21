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

export function isHolidayWeekLabel(label?: string | null): boolean {
  const clean = (label || '').trim();
  if (!clean) return false;
  if (/^\d+$/.test(clean)) return false;
  if (/^(m|minggu)\s*\d+$/i.test(clean)) return false;
  return true;
}

export function parseWeekInput(
  raw: string,
  fallbackMinggu: number
): { minggu: number; labelMinggu: string; isCuti: boolean } {
  const clean = raw.trim().slice(0, 80);
  if (!clean) {
    return {
      minggu: Math.max(1, Math.min(53, Math.round(fallbackMinggu))),
      labelMinggu: '',
      isCuti: false,
    };
  }
  if (/^\d+$/.test(clean)) {
    const n = Math.max(1, Math.min(53, Math.round(Number(clean) || fallbackMinggu)));
    return { minggu: n, labelMinggu: '', isCuti: false };
  }
  const mMatch = clean.match(/^(?:m|minggu)\s*(\d+)$/i);
  if (mMatch) {
    const n = Math.max(1, Math.min(53, Math.round(Number(mMatch[1]) || fallbackMinggu)));
    return { minggu: n, labelMinggu: '', isCuti: false };
  }
  return {
    minggu: Math.max(1, Math.min(53, Math.round(fallbackMinggu))),
    labelMinggu: clean,
    isCuti: true,
  };
}

export function formatMingguDisplay(minggu: number, labelMinggu?: string | null): string {
  const clean = (labelMinggu || '').trim();
  if (isHolidayWeekLabel(clean)) return clean;
  return `Minggu ${minggu}`;
}

/**
 * Normalizes common Malaysian DOB formats (YYYY-MM-DD, DD/MM/YYYY, DD-MM-YYYY, or Excel serial numbers)
 * into a strict YYYY-MM-DD string, or '' if unrecognized/invalid.
 */
export function normalizeDobInput(raw: unknown): string {
  if (raw === null || raw === undefined) return '';

  // Handle Excel numeric date serial (days since 1899-12-30)
  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 1000 && raw < 80000) {
    const utcMs = Math.round((raw - 25569) * 86400 * 1000);
    const dt = new Date(utcMs);
    const y = dt.getUTCFullYear();
    const m = dt.getUTCMonth() + 1;
    const d = dt.getUTCDate();
    if (y >= 1980 && y <= new Date().getFullYear()) {
      return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    }
    return '';
  }

  const s = String(raw).trim();
  if (!s) return '';

  // YYYY-MM-DD or YYYY/MM/DD
  let match = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);
  if (match) {
    const y = Number(match[1]);
    const m = Number(match[2]);
    const d = Number(match[3]);
    if (isValidCalendarDate(y, m, d)) {
      return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    }
    return '';
  }

  // DD/MM/YYYY or DD-MM-YYYY or DD.MM.YYYY
  match = s.match(/^(\d{1,2})[/.\-](\d{1,2})[/.\-](\d{4})$/);
  if (match) {
    const d = Number(match[1]);
    const m = Number(match[2]);
    const y = Number(match[3]);
    if (isValidCalendarDate(y, m, d)) {
      return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    }
    return '';
  }

  return '';
}

function isValidCalendarDate(y: number, m: number, d: number): boolean {
  if (y < 1980 || y > new Date().getFullYear()) return false;
  if (m < 1 || m > 12 || d < 1 || d > 31) return false;
  const dt = new Date(y, m - 1, d);
  return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d;
}

export function formatTarikhLahir(dateStr?: string | null): string {
  const norm = normalizeDobInput(dateStr);
  if (!norm) return '-';
  const [y, m, d] = norm.split('-');
  return `${d}/${m}/${y}`;
}

export function calculateAgeFromDob(dateStr?: string | null): number | null {
  const norm = normalizeDobInput(dateStr);
  if (!norm) return null;
  const dob = parseDateStr(norm);
  const now = new Date();
  let age = now.getFullYear() - dob.getFullYear();
  const monthDiff = now.getMonth() - dob.getMonth();
  if (monthDiff < 0 || (monthDiff === 0 && now.getDate() < dob.getDate())) {
    age--;
  }
  return age >= 0 && age <= 50 ? age : null;
}

export interface ParsedMalaysianIc {
  formatted: string;
  digits: string;
  dob: string; // YYYY-MM-DD
  age: number | null;
  jantina: 'L' | 'P' | null;
}

/**
 * Strips spaces/non-digits for matching and normalizes a 12-digit Malaysian IC (MyKad/MyKid).
 */
export function normalizeNoKp(raw?: string | null): string {
  return (raw || '').replace(/\D/g, '');
}

/**
 * Formats a 12-digit Malaysian IC as YYMMDD-PB-####; otherwise returns trimmed string (max 24 chars).
 */
export function formatNoKp(raw?: string | null): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) return '';
  const digits = trimmed.replace(/\D/g, '');
  if (digits.length === 12) {
    return `${digits.slice(0, 6)}-${digits.slice(6, 8)}-${digits.slice(8, 12)}`;
  }
  return trimmed.slice(0, 24);
}

/**
 * Extracts DOB (YYYY-MM-DD), age, and optional gender hint from a Malaysian IC string.
 * Accepts 12-digit IC with or without dashes/spaces (or >=6 leading YYMMDD digits when typing).
 */
export function parseMalaysianIc(raw?: string | null): ParsedMalaysianIc | null {
  const digits = normalizeNoKp(raw);
  if (digits.length < 6) return null;
  // Require strictly numeric-ish IC (reject phone numbers starting with 01x unless full 12 digits)
  const cleanTrim = (raw || '').trim();
  if (!/^[0-9\-\s]+$/.test(cleanTrim)) return null;
  if (digits.length !== 12 && digits.length !== 6) {
    // Only auto-derive while typing full 12-digit IC or exact YYMMDD; ignore partial arbitrary numbers like 10-digit phone numbers
    return null;
  }

  const yy = Number(digits.slice(0, 2));
  const mm = Number(digits.slice(2, 4));
  const dd = Number(digits.slice(4, 6));
  const currentYY = new Date().getFullYear() % 100;
  const year = yy <= currentYY ? 2000 + yy : 1900 + yy;

  if (!isValidCalendarDate(year, mm, dd)) return null;

  const dob = `${year}-${String(mm).padStart(2, '0')}-${String(dd).padStart(2, '0')}`;
  const age = calculateAgeFromDob(dob);
  const jantina: 'L' | 'P' | null =
    digits.length === 12 ? (Number(digits[11]) % 2 === 1 ? 'L' : 'P') : null;

  return {
    formatted: digits.length === 12 ? `${digits.slice(0, 6)}-${digits.slice(6, 8)}-${digits.slice(8, 12)}` : cleanTrim.slice(0, 24),
    digits,
    dob,
    age,
    jantina,
  };
}

/**
 * Returns the effective DOB (YYYY-MM-DD): prefers a valid DOB derived from Malaysian IC when present,
 * falling back to the stored `tarikhLahir`.
 */
export function getEffectiveDob(tarikhLahir?: string | null, noKp?: string | null): string {
  const parsed = parseMalaysianIc(noKp);
  if (parsed?.dob) return parsed.dob;
  return normalizeDobInput(tarikhLahir);
}

/**
 * Returns the automatically calculated age in years from `noKp` (preferred when valid) or `tarikhLahir`.
 */
export function getEffectiveAge(tarikhLahir?: string | null, noKp?: string | null): number | null {
  const dob = getEffectiveDob(tarikhLahir, noKp);
  return dob ? calculateAgeFromDob(dob) : null;
}

/**
 * Detects whether a raw text token looks like a 12-digit Malaysian IC (with or without dashes).
 */
export function isLikelyMalaysianIcToken(raw?: string | null): boolean {
  const clean = (raw || '').trim();
  if (!/^[0-9\-\s]+$/.test(clean)) return false;
  const digits = clean.replace(/\D/g, '');
  return digits.length === 12 && parseMalaysianIc(clean) !== null;
}
