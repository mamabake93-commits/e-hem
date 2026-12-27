import { HARI_PERSEKOLAHAN } from '../types';
import { addDaysToDateStr, formatTarikhPendek } from './dateUtils';

export type KpmHolidayCategory = 'penggal' | 'kpm' | 'umum';

export interface KpmDayHoliday {
  name: string;
  shortName: string;
  category: KpmHolidayCategory;
}

export interface KpmWeekEntry {
  weekStartDate: string; // Sunday YYYY-MM-DD
  weekEndDate: string; // Thursday YYYY-MM-DD
  minggu: number; // 1..44 for school weeks; preceding school week number for Cuti Penggal breaks
  penggal: 'Penggal 1' | 'Penggal 2' | 'Penggal 3' | 'Penggal Akhir' | 'Cuti';
  isSchoolWeek: boolean;
  isFullHolidayWeek: boolean;
  holidayLabel: string;
  holidayKind?: 'penggal' | 'perayaan';
  holidayDates: string[]; // Sun..Thu dates within this week that are holidays
  displayLabel: string;
}

export interface KpmPenggalBreak {
  id: string;
  label: string;
  startDate: string; // Actual KPM break start (Friday)
  endDate: string; // Actual KPM break end (Saturday/Friday)
  afterWeek: number; // School week immediately before this break
  weekStartDates: string[]; // Sunday start dates of full Sun–Thu weeks inside this break
  note: string;
}

export const CALENDAR_2027_KUMPULAN_A_INFO = {
  tahun: 2027,
  kumpulan: 'A',
  negeri: 'Kedah',
  tarikhMula: '2027-01-04',
  tarikhTamat: '2027-12-02',
  jumlahMinggu: 44,
  jumlahHariSekolah: 200,
} as const;

export const KPM_2027_PENGGAL_BREAKS: KpmPenggalBreak[] = [
  {
    id: 'cuti-penggal-1',
    label: 'Cuti Penggal 1',
    startDate: '2027-03-05',
    endDate: '2027-03-13',
    afterWeek: 9,
    weekStartDates: ['2027-03-07'],
    note: 'Termasuk Hari Raya Aidilfitri (10 & 11 Mac 2027)',
  },
  {
    id: 'cuti-pertengahan-tahun',
    label: 'Cuti Pertengahan Tahun',
    startDate: '2027-05-21',
    endDate: '2027-06-05',
    afterWeek: 19,
    weekStartDates: ['2027-05-23', '2027-05-30'],
    note: 'Cuti Pertengahan Tahun 2027 (termasuk Pesta Kaamatan & Hari Gawai)',
  },
  {
    id: 'cuti-penggal-2',
    label: 'Cuti Penggal 2',
    startDate: '2027-08-27',
    endDate: '2027-09-04',
    afterWeek: 31,
    weekStartDates: ['2027-08-29'],
    note: 'Termasuk Hari Kebangsaan (31 Ogos 2027)',
  },
  {
    id: 'cuti-akhir-persekolahan',
    label: 'Cuti Akhir Persekolahan',
    startDate: '2027-12-03',
    endDate: '2027-12-31',
    afterWeek: 44,
    weekStartDates: ['2027-12-05', '2027-12-12', '2027-12-19', '2027-12-26'],
    note: 'Cuti Akhir Persekolahan 2027 (termasuk Israk & Mikraj 26 Dis 2027)',
  },
];

// All school-day (Ahad–Khamis) holidays for Kedah (Kumpulan A) in Academic Calendar 2027
export const KPM_2027_DAY_HOLIDAYS: Record<string, KpmDayHoliday> = {
  // Penggal 1
  '2027-01-03': {
    name: 'Cuti Akhir Persekolahan 2026',
    shortName: 'Cuti 2026',
    category: 'penggal',
  },
  '2027-01-06': {
    name: 'Israk dan Mikraj (Cuti Negeri Kedah)',
    shortName: 'Israk & Mikraj',
    category: 'umum',
  },
  // Minggu 6 — Cuti Perayaan TBC & Awal Ramadan (5/5 hari cuti di Kedah)
  '2027-02-07': {
    name: 'Tahun Baharu Cina (Hari Kedua)',
    shortName: 'TBC Hari 2',
    category: 'umum',
  },
  '2027-02-08': {
    name: 'Awal Ramadan (Cuti Negeri Kedah)',
    shortName: 'Awal Ramadan',
    category: 'umum',
  },
  '2027-02-09': {
    name: 'Cuti Tambahan KPM (Tahun Baharu Cina)',
    shortName: 'Cuti KPM TBC',
    category: 'kpm',
  },
  '2027-02-10': {
    name: 'Cuti Tambahan KPM (Tahun Baharu Cina)',
    shortName: 'Cuti KPM TBC',
    category: 'kpm',
  },
  '2027-02-11': {
    name: 'Cuti Tambahan KPM (Tahun Baharu Cina)',
    shortName: 'Cuti KPM TBC',
    category: 'kpm',
  },
  // Cuti Penggal 1 (5 Mac – 13 Mac 2027)
  '2027-03-07': {
    name: 'Cuti Penggal 1',
    shortName: 'Cuti Penggal 1',
    category: 'penggal',
  },
  '2027-03-08': {
    name: 'Cuti Penggal 1',
    shortName: 'Cuti Penggal 1',
    category: 'penggal',
  },
  '2027-03-09': {
    name: 'Cuti Penggal 1',
    shortName: 'Cuti Penggal 1',
    category: 'penggal',
  },
  '2027-03-10': {
    name: 'Cuti Penggal 1 / Hari Raya Aidilfitri (Hari 1)',
    shortName: 'Aidilfitri (H1)',
    category: 'penggal',
  },
  '2027-03-11': {
    name: 'Cuti Penggal 1 / Hari Raya Aidilfitri (Hari 2)',
    shortName: 'Aidilfitri (H2)',
    category: 'penggal',
  },
  // Penggal 2
  '2027-03-14': {
    name: 'Cuti Tambahan KPM (Hari Raya Aidilfitri)',
    shortName: 'Cuti KPM Raya',
    category: 'kpm',
  },
  '2027-05-16': {
    name: 'Cuti Tambahan KPM (Hari Raya Aidiladha)',
    shortName: 'Cuti KPM Haji',
    category: 'kpm',
  },
  '2027-05-17': {
    name: 'Hari Raya Aidiladha (Hari Pertama)',
    shortName: 'Aidiladha (H1)',
    category: 'umum',
  },
  '2027-05-18': {
    name: 'Hari Raya Aidiladha (Hari Kedua - Kedah)',
    shortName: 'Aidiladha (H2)',
    category: 'umum',
  },
  '2027-05-19': {
    name: 'Cuti Tambahan KPM',
    shortName: 'Cuti KPM',
    category: 'kpm',
  },
  '2027-05-20': {
    name: 'Hari Wesak',
    shortName: 'Hari Wesak',
    category: 'umum',
  },
  // Cuti Pertengahan Tahun (21 Mei – 5 Jun 2027)
  '2027-05-23': {
    name: 'Cuti Pertengahan Tahun',
    shortName: 'Cuti Pert. Thn',
    category: 'penggal',
  },
  '2027-05-24': {
    name: 'Cuti Pertengahan Tahun',
    shortName: 'Cuti Pert. Thn',
    category: 'penggal',
  },
  '2027-05-25': {
    name: 'Cuti Pertengahan Tahun',
    shortName: 'Cuti Pert. Thn',
    category: 'penggal',
  },
  '2027-05-26': {
    name: 'Cuti Pertengahan Tahun',
    shortName: 'Cuti Pert. Thn',
    category: 'penggal',
  },
  '2027-05-27': {
    name: 'Cuti Pertengahan Tahun',
    shortName: 'Cuti Pert. Thn',
    category: 'penggal',
  },
  '2027-05-30': {
    name: 'Cuti Pertengahan Tahun',
    shortName: 'Cuti Pert. Thn',
    category: 'penggal',
  },
  '2027-05-31': {
    name: 'Cuti Pertengahan Tahun',
    shortName: 'Cuti Pert. Thn',
    category: 'penggal',
  },
  '2027-06-01': {
    name: 'Cuti Pertengahan Tahun',
    shortName: 'Cuti Pert. Thn',
    category: 'penggal',
  },
  '2027-06-02': {
    name: 'Cuti Pertengahan Tahun',
    shortName: 'Cuti Pert. Thn',
    category: 'penggal',
  },
  '2027-06-03': {
    name: 'Cuti Pertengahan Tahun',
    shortName: 'Cuti Pert. Thn',
    category: 'penggal',
  },
  // Penggal 3
  '2027-06-06': {
    name: 'Awal Muharram (Maal Hijrah)',
    shortName: 'Awal Muharram',
    category: 'umum',
  },
  '2027-06-07': {
    name: 'Hari Keputeraan Rasmi YDP Agong',
    shortName: 'Keputeraan Agong',
    category: 'umum',
  },
  '2027-06-20': {
    name: 'Hari Keputeraan Sultan Kedah',
    shortName: 'Keputeraan Sultan',
    category: 'umum',
  },
  '2027-08-15': {
    name: 'Maulidur Rasul',
    shortName: 'Maulidur Rasul',
    category: 'umum',
  },
  // Cuti Penggal 2 (27 Ogos – 4 September 2027)
  '2027-08-29': {
    name: 'Cuti Penggal 2',
    shortName: 'Cuti Penggal 2',
    category: 'penggal',
  },
  '2027-08-30': {
    name: 'Cuti Penggal 2',
    shortName: 'Cuti Penggal 2',
    category: 'penggal',
  },
  '2027-08-31': {
    name: 'Cuti Penggal 2 / Hari Kebangsaan',
    shortName: 'Hari Kebangsaan',
    category: 'penggal',
  },
  '2027-09-01': {
    name: 'Cuti Penggal 2',
    shortName: 'Cuti Penggal 2',
    category: 'penggal',
  },
  '2027-09-02': {
    name: 'Cuti Penggal 2',
    shortName: 'Cuti Penggal 2',
    category: 'penggal',
  },
  // Penggal Akhir
  '2027-09-16': {
    name: 'Hari Malaysia',
    shortName: 'Hari Malaysia',
    category: 'umum',
  },
  '2027-10-27': {
    name: 'Cuti Tambahan KPM (Hari Deepavali)',
    shortName: 'Cuti KPM Deepavali',
    category: 'kpm',
  },
  '2027-10-28': {
    name: 'Hari Deepavali',
    shortName: 'Hari Deepavali',
    category: 'umum',
  },
  // Cuti Akhir Persekolahan (3 Disember – 31 Disember 2027)
  ...buildFinalHolidayDays(),
};

function buildFinalHolidayDays(): Record<string, KpmDayHoliday> {
  const map: Record<string, KpmDayHoliday> = {};
  const weeks = ['2027-12-05', '2027-12-12', '2027-12-19', '2027-12-26'];
  for (const sun of weeks) {
    for (let i = 0; i < 5; i++) {
      const dt = addDaysToDateStr(sun, i);
      if (dt === '2027-12-26') {
        map[dt] = {
          name: 'Cuti Akhir Persekolahan / Israk dan Mikraj',
          shortName: 'Cuti Akhir / Israk',
          category: 'penggal',
        };
      } else {
        map[dt] = {
          name: 'Cuti Akhir Persekolahan',
          shortName: 'Cuti Akhir',
          category: 'penggal',
        };
      }
    }
  }
  return map;
}

const PENGGAL_BREAK_BY_WEEK_START: Record<string, KpmPenggalBreak> = {};
for (const brk of KPM_2027_PENGGAL_BREAKS) {
  for (const ws of brk.weekStartDates) {
    PENGGAL_BREAK_BY_WEEK_START[ws] = brk;
  }
}

function resolvePenggal(minggu: number, isBreak: boolean): KpmWeekEntry['penggal'] {
  if (isBreak) return 'Cuti';
  if (minggu <= 9) return 'Penggal 1';
  if (minggu <= 19) return 'Penggal 2';
  if (minggu <= 31) return 'Penggal 3';
  return 'Penggal Akhir';
}

function buildWeeks2027(): KpmWeekEntry[] {
  const list: KpmWeekEntry[] = [];
  let schoolWeekCounter = 0;
  let currentSunday = '2027-01-03';

  for (let i = 0; i < 52; i++) {
    const endDate = addDaysToDateStr(currentSunday, 4);
    const brk = PENGGAL_BREAK_BY_WEEK_START[currentSunday];
    const holidayDates: string[] = [];
    for (let d = 0; d < 5; d++) {
      const dt = addDaysToDateStr(currentSunday, d);
      if (KPM_2027_DAY_HOLIDAYS[dt]) holidayDates.push(dt);
    }

    if (brk) {
      const idxInBreak = brk.weekStartDates.indexOf(currentSunday);
      const partLabel =
        brk.weekStartDates.length > 1
          ? `${brk.label} (M${idxInBreak + 1}/${brk.weekStartDates.length})`
          : brk.label;
      list.push({
        weekStartDate: currentSunday,
        weekEndDate: endDate,
        minggu: brk.afterWeek,
        penggal: 'Cuti',
        isSchoolWeek: false,
        isFullHolidayWeek: true,
        holidayLabel: brk.label,
        holidayKind: 'penggal',
        holidayDates,
        displayLabel: partLabel,
      });
    } else {
      schoolWeekCounter++;
      const isAllFiveHolidays = holidayDates.length === 5;
      const isTbcWeek = currentSunday === '2027-02-07';
      const isAidiladhaWesakWeek = currentSunday === '2027-05-16';
      const holidayLabel = isTbcWeek
        ? 'Cuti Tahun Baharu Cina & Awal Ramadan'
        : isAidiladhaWesakWeek
        ? 'Cuti Aidiladha, Cuti KPM & Hari Wesak'
        : isAllFiveHolidays
        ? 'Cuti Perayaan'
        : '';
      list.push({
        weekStartDate: currentSunday,
        weekEndDate: endDate,
        minggu: schoolWeekCounter,
        penggal: resolvePenggal(schoolWeekCounter, false),
        isSchoolWeek: true,
        isFullHolidayWeek: isAllFiveHolidays,
        holidayLabel,
        holidayKind: isAllFiveHolidays ? 'perayaan' : undefined,
        holidayDates,
        displayLabel: isAllFiveHolidays
          ? `Minggu ${schoolWeekCounter} — ${holidayLabel}`
          : `Minggu ${schoolWeekCounter}`,
      });
    }

    currentSunday = addDaysToDateStr(currentSunday, 7);
  }

  return list;
}

export const KPM_2027_WEEKS: KpmWeekEntry[] = buildWeeks2027();

const WEEK_BY_START: Record<string, KpmWeekEntry> = {};
const WEEK_BY_NUMBER: Record<number, KpmWeekEntry> = {};
for (const entry of KPM_2027_WEEKS) {
  WEEK_BY_START[entry.weekStartDate] = entry;
  if (entry.isSchoolWeek) {
    WEEK_BY_NUMBER[entry.minggu] = entry;
  }
}

export function getKpm2027Week(weekStartDate: string): KpmWeekEntry | null {
  return WEEK_BY_START[weekStartDate] || null;
}

export function getKpm2027WeekByNumber(minggu: number): KpmWeekEntry | null {
  return WEEK_BY_NUMBER[minggu] || null;
}

export function getKpm2027DayHoliday(dateStr: string): KpmDayHoliday | null {
  return KPM_2027_DAY_HOLIDAYS[dateStr] || null;
}

export function getKpm2027WeekDayHolidays(dayDates: string[]): (KpmDayHoliday | null)[] {
  return dayDates.slice(0, 5).map((d) => KPM_2027_DAY_HOLIDAYS[d] || null);
}

export function getKpm2027HolidayLabels(dayDates: string[]): (string | null)[] {
  return dayDates.slice(0, 5).map((d) => KPM_2027_DAY_HOLIDAYS[d]?.name || null);
}

export function formatKpm2027HolidaySummary(dayDates: string[]): string {
  const parts: string[] = [];
  dayDates.slice(0, 5).forEach((d, idx) => {
    const hol = KPM_2027_DAY_HOLIDAYS[d];
    if (hol) {
      const hariShort = (HARI_PERSEKOLAHAN[idx] || '').slice(0, 3);
      parts.push(`${hariShort} ${formatTarikhPendek(d)}: ${hol.name}`);
    }
  });
  return parts.join(' · ');
}
