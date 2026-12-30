import type { DutyScheduleRow } from '../types';
import {
  KPM_2027_DAY_HOLIDAYS,
  KPM_2027_PENGGAL_BREAKS,
  getKpm2027WeekByNumber,
  type KpmPenggalBreak,
} from './academicCalendar2027';

/**
 * Data Jadual Guru & PPM Bertugas diselaraskan tepat mengikut
 * Takwim Persekolahan KPM Kumpulan A (Kedah) 2027 (M1 – M44).
 *
 * - M6 (07/02/2027 – 11/02/2027): Cuti penuh (Tahun Baharu Cina & Awal Ramadan) — TIADA guru/PPM bertugas.
 * - M19 (16/05/2027 – 20/05/2027): Minggu persekolahan dengan cuti penuh KPM (16 Mei Cuti KPM Aidiladha,
 *   17–18 Mei Aidiladha, Rabu 19 Mei Cuti Tambahan KPM, 20 Mei Hari Wesak) — TIADA guru/PPM bertugas.
 * - Cuti Pertengahan Tahun bermula 21/05/2027 – 05/06/2027 (selepas M19).
 * - Oleh itu 06/06/2027 – 10/06/2027 ialah M20 hingga 28/11/2027 – 02/12/2027 ialah M44.
 * - Baris merah pendua tahun 2026 (29.11.2026 – 03.12.2026) diabaikan.
 */
export const DUTY_SCHEDULE_SEED_KPM_2027: Record<
  number,
  Omit<DutyScheduleRow, 'minggu'>
> = {
  1: {
    tarikh: '03/01/2027 -\n07/01/2027',
    guru1: 'AFIDA BINTI AHMAD',
    guru2: 'AFIQAH BINTI AZMAN',
    ppm1: '',
    ppm2: '',
    ppm3: '',
  },
  2: {
    tarikh: '10/01/2027 -\n14/01/2027',
    guru1: 'MOHD SOFEE BIN ISMAIL',
    guru2: "RUHILL A'ZIMEI BINTI MOHAMMAD",
    ppm1: '',
    ppm2: '',
    ppm3: '',
  },
  3: {
    tarikh: '17/01/2027 -\n21/01/2027',
    guru1: 'MOHD FIRDAUS BIN MOHD AKHIR',
    guru2: 'MOHD AZRUL NASRI BIN CHE MAT',
    ppm1: '',
    ppm2: '',
    ppm3: '',
  },
  4: {
    tarikh: '24/01/2027 -\n28/01/2027',
    guru1: 'ZULRIDA BINTI ISMAIL',
    guru2: 'NORHAFIZAH BINTI AWANG',
    ppm1: '',
    ppm2: '',
    ppm3: '',
  },
  5: {
    tarikh: '31/01/2027 -\n04/02/2027',
    guru1: 'AFIDA BINTI AHMAD',
    guru2: "RUHILL A'ZIMEI BINTI MOHAMMAD",
    ppm1: '',
    ppm2: '',
    ppm3: '',
  },
  // M6 (07/02/2027 – 11/02/2027) ialah minggu cuti penuh KPM (Tahun Baharu Cina & Awal Ramadan).
  7: {
    tarikh: '14/02/2027 -\n18/02/2027',
    guru1: 'NORHAMIZA BINTI ABD KADIR',
    guru2: 'MOHD SOFEE BIN ISMAIL',
    ppm1: '',
    ppm2: '',
    ppm3: '',
  },
  8: {
    tarikh: '21/02/2027 -\n25/02/2027',
    guru1: 'MOHD FIRDAUS BIN MOHD AKHIR',
    guru2: 'AFIQAH BINTI AZMAN',
    ppm1: '',
    ppm2: '',
    ppm3: '',
  },
  9: {
    tarikh: '28/02/2027 -\n04/03/2027',
    guru1: 'ZULRIDA BINTI ISMAIL',
    guru2: 'MOHD AZRUL NASRI BIN CHE MAT',
    ppm1: '',
    ppm2: '',
    ppm3: '',
  },
  // Cuti Penggal 1: 05/03/2027 – 13/03/2027
  10: {
    tarikh: '14/03/2027 -\n18/03/2027',
    guru1: 'MOHD FIRDAUS BIN MOHD AKHIR',
    guru2: 'AFIQAH BINTI AZMAN',
    ppm1: '',
    ppm2: '',
    ppm3: '',
  },
  11: {
    tarikh: '21/03/2027 -\n25/03/2027',
    guru1: 'NORHAMIZA BINTI ABD KADIR',
    guru2: 'NORHAFIZAH BINTI AWANG',
    ppm1: 'MUHAMMAD IKWAN BIN SHUBUHI',
    ppm2: 'NOORAFIDAH BINTI ZAINOL',
    ppm3: 'SHAFI LIZA BINTI SAID',
  },
  12: {
    tarikh: '28/03/2027 -\n01/04/2027',
    guru1: 'ZULRIDA BINTI ISMAIL',
    guru2: "RUHILL A'ZIMEI BINTI MOHAMMAD",
    ppm1: 'NOORAFIDAH BINTI ZAINOL',
    ppm2: 'SHAFI LIZA BINTI SAID',
    ppm3: 'MUHAMMAD IKWAN BIN SHUBUHI',
  },
  13: {
    tarikh: '04/04/2027 -\n08/04/2027',
    guru1: 'MOHD SOFEE BIN ISMAIL',
    guru2: 'AFIDA BINTI AHMAD',
    ppm1: 'SHAFI LIZA BINTI SAID',
    ppm2: 'MUHAMMAD IKWAN BIN SHUBUHI',
    ppm3: 'NOORAFIDAH BINTI ZAINOL',
  },
  14: {
    tarikh: '11/04/2027 -\n15/04/2027',
    guru1: 'NORHAFIZAH BINTI AWANG',
    guru2: 'AFIQAH BINTI AZMAN',
    ppm1: 'MUHAMMAD IKWAN BIN SHUBUHI',
    ppm2: 'NOORAFIDAH BINTI ZAINOL',
    ppm3: 'SHAFI LIZA BINTI SAID',
  },
  15: {
    tarikh: '18/04/2027 -\n22/04/2027',
    guru1: 'NORHAMIZA BINTI ABD KADIR',
    guru2: 'MOHD AZRUL NASRI BIN CHE MAT',
    ppm1: 'NOORAFIDAH BINTI ZAINOL',
    ppm2: 'SHAFI LIZA BINTI SAID',
    ppm3: 'MUHAMMAD IKWAN BIN SHUBUHI',
  },
  16: {
    tarikh: '25/04/2027 -\n29/04/2027',
    guru1: 'MOHD FIRDAUS BIN MOHD AKHIR',
    guru2: 'AFIDA BINTI AHMAD',
    ppm1: 'SHAFI LIZA BINTI SAID',
    ppm2: 'MUHAMMAD IKWAN BIN SHUBUHI',
    ppm3: 'NOORAFIDAH BINTI ZAINOL',
  },
  17: {
    tarikh: '02/05/2027 -\n06/05/2027',
    guru1: 'NORHAFIZAH BINTI AWANG',
    guru2: "RUHILL A'ZIMEI BINTI MOHAMMAD",
    ppm1: 'MUHAMMAD IKWAN BIN SHUBUHI',
    ppm2: 'NOORAFIDAH BINTI ZAINOL',
    ppm3: 'SHAFI LIZA BINTI SAID',
  },
  18: {
    tarikh: '09/05/2027 -\n13/05/2027',
    guru1: 'ZULRIDA BINTI ISMAIL',
    guru2: 'MOHD SOFEE BIN ISMAIL',
    ppm1: 'NOORAFIDAH BINTI ZAINOL',
    ppm2: 'SHAFI LIZA BINTI SAID',
    ppm3: 'MUHAMMAD IKWAN BIN SHUBUHI',
  },
  // M19 (16/05/2027 – 20/05/2027) ialah minggu cuti penuh KPM (termasuk Rabu 19/05/2027).
  // Selepas Cuti Pertengahan Tahun (21/05/2027 – 05/06/2027):
  20: {
    tarikh: '06/06/2027 -\n10/06/2027',
    guru1: 'MOHD FIRDAUS BIN MOHD AKHIR',
    guru2: 'NORHAMIZA BINTI ABD KADIR',
    ppm1: 'SHAFI LIZA BINTI SAID',
    ppm2: 'MUHAMMAD IKWAN BIN SHUBUHI',
    ppm3: 'NOORAFIDAH BINTI ZAINOL',
  },
  21: {
    tarikh: '13/06/2027 -\n17/06/2027',
    guru1: 'MOHD AZRUL NASRI BIN CHE MAT',
    guru2: 'AFIQAH BINTI AZMAN',
    ppm1: 'MUHAMMAD IKWAN BIN SHUBUHI',
    ppm2: 'NOORAFIDAH BINTI ZAINOL',
    ppm3: 'SHAFI LIZA BINTI SAID',
  },
  22: {
    tarikh: '20/06/2027 -\n24/06/2027',
    guru1: 'NORHAFIZAH BINTI AWANG',
    guru2: 'AFIDA BINTI AHMAD',
    ppm1: 'NOORAFIDAH BINTI ZAINOL',
    ppm2: 'SHAFI LIZA BINTI SAID',
    ppm3: 'MUHAMMAD IKWAN BIN SHUBUHI',
  },
  23: {
    tarikh: '27/06/2027 -\n01/07/2027',
    guru1: 'MOHD SOFEE BIN ISMAIL',
    guru2: 'AFIQAH BINTI AZMAN',
    ppm1: 'SHAFI LIZA BINTI SAID',
    ppm2: 'MUHAMMAD IKWAN BIN SHUBUHI',
    ppm3: 'NOORAFIDAH BINTI ZAINOL',
  },
  24: {
    tarikh: '04/07/2027 -\n08/07/2027',
    guru1: 'MOHD FIRDAUS BIN MOHD AKHIR',
    guru2: 'ZULRIDA BINTI ISMAIL',
    ppm1: 'MUHAMMAD IKWAN BIN SHUBUHI',
    ppm2: 'NOORAFIDAH BINTI ZAINOL',
    ppm3: 'SHAFI LIZA BINTI SAID',
  },
  25: {
    tarikh: '11/07/2027 -\n15/07/2027',
    guru1: 'NORHAMIZA BINTI ABD KADIR',
    guru2: 'AFIDA BINTI AHMAD',
    ppm1: 'NOORAFIDAH BINTI ZAINOL',
    ppm2: 'SHAFI LIZA BINTI SAID',
    ppm3: 'MUHAMMAD IKWAN BIN SHUBUHI',
  },
  26: {
    tarikh: '18/07/2027 -\n22/07/2027',
    guru1: 'MOHD AZRUL NASRI BIN CHE MAT',
    guru2: 'NORHAFIZAH BINTI AWANG',
    ppm1: 'SHAFI LIZA BINTI SAID',
    ppm2: 'MUHAMMAD IKWAN BIN SHUBUHI',
    ppm3: 'NOORAFIDAH BINTI ZAINOL',
  },
  27: {
    tarikh: '25/07/2027 -\n29/07/2027',
    guru1: 'NORHAMIZA BINTI ABD KADIR',
    guru2: "RUHILL A'ZIMEI BINTI MOHAMMAD",
    ppm1: 'MUHAMMAD IKWAN BIN SHUBUHI',
    ppm2: 'NOORAFIDAH BINTI ZAINOL',
    ppm3: 'SHAFI LIZA BINTI SAID',
  },
  28: {
    tarikh: '01/08/2027 -\n05/08/2027',
    guru1: 'ZULRIDA BINTI ISMAIL',
    guru2: 'AFIQAH BINTI AZMAN',
    ppm1: 'NOORAFIDAH BINTI ZAINOL',
    ppm2: 'SHAFI LIZA BINTI SAID',
    ppm3: 'MUHAMMAD IKWAN BIN SHUBUHI',
  },
  29: {
    tarikh: '08/08/2027 -\n12/08/2027',
    guru1: 'MOHD AZRUL NASRI BIN CHE MAT',
    guru2: "RUHILL A'ZIMEI BINTI MOHAMMAD",
    ppm1: 'SHAFI LIZA BINTI SAID',
    ppm2: 'MUHAMMAD IKWAN BIN SHUBUHI',
    ppm3: 'NOORAFIDAH BINTI ZAINOL',
  },
  30: {
    tarikh: '15/08/2027 -\n19/08/2027',
    guru1: 'MOHD FIRDAUS BIN MOHD AKHIR',
    guru2: 'MOHD SOFEE BIN ISMAIL',
    ppm1: 'MUHAMMAD IKWAN BIN SHUBUHI',
    ppm2: 'NOORAFIDAH BINTI ZAINOL',
    ppm3: 'SHAFI LIZA BINTI SAID',
  },
  31: {
    tarikh: '22/08/2027 -\n26/08/2027',
    guru1: 'MOHD AZRUL NASRI BIN CHE MAT',
    guru2: 'AFIDA BINTI AHMAD',
    ppm1: 'NOORAFIDAH BINTI ZAINOL',
    ppm2: 'SHAFI LIZA BINTI SAID',
    ppm3: 'MUHAMMAD IKWAN BIN SHUBUHI',
  },
  // Cuti Penggal 2: 27/08/2027 – 04/09/2027
  32: {
    tarikh: '05/09/2027 -\n09/09/2027',
    guru1: "RUHILL A'ZIMEI BINTI MOHAMMAD",
    guru2: 'AFIQAH BINTI AZMAN',
    ppm1: 'SHAFI LIZA BINTI SAID',
    ppm2: 'MUHAMMAD IKWAN BIN SHUBUHI',
    ppm3: 'NOORAFIDAH BINTI ZAINOL',
  },
  33: {
    tarikh: '12/09/2027 -\n16/09/2027',
    guru1: 'MOHD FIRDAUS BIN MOHD AKHIR',
    guru2: 'NORHAFIZAH BINTI AWANG',
    ppm1: 'MUHAMMAD IKWAN BIN SHUBUHI',
    ppm2: 'NOORAFIDAH BINTI ZAINOL',
    ppm3: 'SHAFI LIZA BINTI SAID',
  },
  34: {
    tarikh: '19/09/2027 -\n23/09/2027',
    guru1: 'ZULRIDA BINTI ISMAIL',
    guru2: 'AFIDA BINTI AHMAD',
    ppm1: 'NOORAFIDAH BINTI ZAINOL',
    ppm2: 'SHAFI LIZA BINTI SAID',
    ppm3: 'MUHAMMAD IKWAN BIN SHUBUHI',
  },
  35: {
    tarikh: '26/09/2027 -\n30/09/2027',
    guru1: 'NORHAMIZA BINTI ABD KADIR',
    guru2: 'AFIQAH BINTI AZMAN',
    ppm1: 'SHAFI LIZA BINTI SAID',
    ppm2: 'MUHAMMAD IKWAN BIN SHUBUHI',
    ppm3: 'NOORAFIDAH BINTI ZAINOL',
  },
  36: {
    tarikh: '03/10/2027 -\n07/10/2027',
    guru1: 'MOHD SOFEE BIN ISMAIL',
    guru2: 'NORHAFIZAH BINTI AWANG',
    ppm1: 'MUHAMMAD IKWAN BIN SHUBUHI',
    ppm2: 'NOORAFIDAH BINTI ZAINOL',
    ppm3: 'SHAFI LIZA BINTI SAID',
  },
  37: {
    tarikh: '10/10/2027 -\n14/10/2027',
    guru1: 'NORHAMIZA BINTI ABD KADIR',
    guru2: 'ZULRIDA BINTI ISMAIL',
    ppm1: 'NOORAFIDAH BINTI ZAINOL',
    ppm2: 'SHAFI LIZA BINTI SAID',
    ppm3: 'MUHAMMAD IKWAN BIN SHUBUHI',
  },
  38: {
    tarikh: '17/10/2027 -\n21/10/2027',
    guru1: 'MOHD AZRUL NASRI BIN CHE MAT',
    guru2: 'MOHD SOFEE BIN ISMAIL',
    ppm1: 'SHAFI LIZA BINTI SAID',
    ppm2: 'MUHAMMAD IKWAN BIN SHUBUHI',
    ppm3: 'NOORAFIDAH BINTI ZAINOL',
  },
  39: {
    tarikh: '24/10/2027 -\n28/10/2027',
    guru1: 'MOHD FIRDAUS BIN MOHD AKHIR',
    guru2: "RUHILL A'ZIMEI BINTI MOHAMMAD",
    ppm1: 'MUHAMMAD IKWAN BIN SHUBUHI',
    ppm2: 'NOORAFIDAH BINTI ZAINOL',
    ppm3: 'SHAFI LIZA BINTI SAID',
  },
  40: {
    tarikh: '31/10/2027 -\n04/11/2027',
    guru1: 'MOHD AZRUL NASRI BIN CHE MAT',
    guru2: 'AFIDA BINTI AHMAD',
    ppm1: 'NOORAFIDAH BINTI ZAINOL',
    ppm2: 'SHAFI LIZA BINTI SAID',
    ppm3: 'MUHAMMAD IKWAN BIN SHUBUHI',
  },
  41: {
    tarikh: '07/11/2027 -\n11/11/2027',
    guru1: 'MOHD FIRDAUS BIN MOHD AKHIR',
    guru2: 'ZULRIDA BINTI ISMAIL',
    ppm1: 'SHAFI LIZA BINTI SAID',
    ppm2: 'MUHAMMAD IKWAN BIN SHUBUHI',
    ppm3: 'NOORAFIDAH BINTI ZAINOL',
  },
  42: {
    tarikh: '14/11/2027 -\n18/11/2027',
    guru1: 'NORHAFIZAH BINTI AWANG',
    guru2: 'AFIQAH BINTI AZMAN',
    ppm1: 'MUHAMMAD IKWAN BIN SHUBUHI',
    ppm2: 'NOORAFIDAH BINTI ZAINOL',
    ppm3: 'SHAFI LIZA BINTI SAID',
  },
  43: {
    tarikh: '21/11/2027 -\n25/11/2027',
    guru1: 'AFIDA BINTI AHMAD',
    guru2: "RUHILL A'ZIMEI BINTI MOHAMMAD",
    ppm1: 'NOORAFIDAH BINTI ZAINOL',
    ppm2: 'SHAFI LIZA BINTI SAID',
    ppm3: 'MUHAMMAD IKWAN BIN SHUBUHI',
  },
  44: {
    tarikh: '28/11/2027 -\n02/12/2027',
    guru1: 'NORHAMIZA BINTI ABD KADIR',
    guru2: 'MOHD SOFEE BIN ISMAIL',
    ppm1: 'SHAFI LIZA BINTI SAID',
    ppm2: 'MUHAMMAD IKWAN BIN SHUBUHI',
    ppm3: 'NOORAFIDAH BINTI ZAINOL',
  },
};

export function hasDutyRowStaff(row?: Partial<DutyScheduleRow> | null): boolean {
  if (!row) return false;
  return Boolean(
    row.guru1?.trim() ||
      row.guru2?.trim() ||
      row.ppm1?.trim() ||
      row.ppm2?.trim() ||
      row.ppm3?.trim()
  );
}

function formatSlashDate(iso: string): string {
  if (!iso || !iso.includes('-')) return iso;
  const [y, m, d] = iso.split('-');
  return `${d.padStart(2, '0')}/${m.padStart(2, '0')}/${y}`;
}

export interface WeekHolidayMeta {
  isFullHolidayWeek: boolean;
  fullHolidayTitle: string;
  entries: Array<{ dateLabel: string; name: string }>;
  schoolDayNote: string;
}

/**
 * Mengembalikan maklumat cuti bagi minggu persekolahan KPM Kumpulan A 2027.
 */
export function getKpm2027WeekHolidayMeta(minggu: number): WeekHolidayMeta {
  const entry = getKpm2027WeekByNumber(minggu);
  if (!entry || entry.holidayDates.length === 0) {
    return {
      isFullHolidayWeek: false,
      fullHolidayTitle: '',
      entries: [],
      schoolDayNote: '',
    };
  }

  const entries = entry.holidayDates.map((iso) => ({
    dateLabel: formatSlashDate(iso),
    name: KPM_2027_DAY_HOLIDAYS[iso]?.name || 'Cuti',
  }));

  return {
    isFullHolidayWeek: entry.isFullHolidayWeek,
    fullHolidayTitle: entry.holidayLabel || '',
    entries,
    schoolDayNote: '',
  };
}

/**
 * Mengembalikan senarai Cuti Penggal yang jatuh tepat selepas minggu persekolahan tertentu.
 */
export function getKpm2027BreaksAfterWeek(minggu: number): KpmPenggalBreak[] {
  return KPM_2027_PENGGAL_BREAKS.filter((b) => b.afterWeek === minggu);
}

export function formatKpmBreakRange(brk: KpmPenggalBreak): string {
  return `${formatSlashDate(brk.startDate)} – ${formatSlashDate(brk.endDate)}`;
}
