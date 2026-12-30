import type { DutyScheduleRow } from '../types';
import { DUTY_SCHEDULE_SEED_KPM_2027 } from './dutyScheduleSeed';

/**
 * Normalisasi nama guru (buang ruang, tanda baca & huruf kecil) supaya padanan
 * tetap tepat walaupun ada perbezaan ejaan ruang seperti "NORHAMIZA" vs "NOR HAMIZA".
 */
export function normalizeTeacherName(name?: string | null): string {
  return (name || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
}

/**
 * Bina set nama guru PPKI daripada jadual benih KPM 2027 dan data live Folder 1.
 */
export function buildPpkiTeacherNameSet(ppkiRows?: DutyScheduleRow[]): Set<string> {
  const set = new Set<string>();
  for (const seed of Object.values(DUTY_SCHEDULE_SEED_KPM_2027)) {
    const g1 = normalizeTeacherName(seed.guru1);
    const g2 = normalizeTeacherName(seed.guru2);
    if (g1) set.add(g1);
    if (g2) set.add(g2);
  }
  for (const row of ppkiRows || []) {
    const g1 = normalizeTeacherName(row.guru1);
    const g2 = normalizeTeacherName(row.guru2);
    if (g1) set.add(g1);
    if (g2) set.add(g2);
  }
  return set;
}

export function isPpkiTeacherName(
  name: string | undefined | null,
  ppkiSet: Set<string>
): boolean {
  const key = normalizeTeacherName(name);
  return key.length > 0 && ppkiSet.has(key);
}

/**
 * Senarai Nama Guru Bertugas Perdana Sesi 2027 (M1 – M44) mengikut turutan
 * daripada Manual Pengurusan dan Takwim Tahun 2027 SMK Dato' Wan Mohd Saman.
 *
 * - M6 (07/02/2027 – 11/02/2027): Minggu cuti penuh KPM (Tahun Baharu Cina & Awal Ramadan).
 * - M19 (16/05/2027 – 20/05/2027): Minggu cuti penuh KPM (Aidiladha, Cuti Tambahan KPM & Hari Wesak) — kekal kosong ikut takwim dashboard.
 */
export const PERDANA_DUTY_SCHEDULE_SEED_2027: Record<
  number,
  readonly [string, string, string, string]
> = {
  1: [
    'ABU TALIB BIN MUSA',
    'NURUL AIN BINTI ZOL',
    'AMIRA HIDAYAH BINTI MOHD',
    'ROSEMAH BINTI OTHMAN',
  ],
  2: [
    'AHMAD SYUKRI BIN MOHD JUNUS',
    'NURAZNA BINTI ISMAIL',
    'YASMIN BINTI YUSOP',
    'ZULRIDA BINTI ISMAIL',
  ],
  3: [
    'AIMAN HARIZ BIN ZAIDNUDDIN',
    'MOHD NORFERZLY BIN MOHAMED',
    'FARAH FARZANA BINTI FAIDZIL',
    'SHAMSIZA BINTI ISMAIL',
  ],
  4: [
    'AZKAMAZIZAM BIN ABU BAKAR',
    'NURFARAH AIDA BINTI MOHD HANIFFAH',
    'NUR HANISAH BINTI MOHD FUAD',
    'SAHILAH BINTI ABU YAZIB',
  ],
  5: [
    'FAIZUL HASMI BIN ABU HASAN',
    'MOHD SOFEE BIN ISMAIL',
    'NOR HAMIZA BINTI ABD KADIR',
    'ROSEMAH BINTI OTHMAN',
  ],
  // M6: Cuti Perayaan Tahun Baru Cina & Cuti Awal Ramadan (tiada guru bertugas)
  7: [
    'KHAIRULHELMI BIN HUSSAIN',
    'RIBUAN @ RIZUAN BIN ABDULLAH',
    'SUHAILA BINTI MOHD SOFI',
    'SHAZRINA BINTI AB RAHIM',
  ],
  8: [
    'LOOI TUCK',
    'SYARIFFOL ADZUAN BIN ADZNAN',
    'NUR DALILA BINTI ABDULLAH',
    'NOOR AZDIYATI BINTI AHMAD',
  ],
  9: [
    'MOHAMMAD TASNIM BIN ZAINOL',
    'YOOB NORISMAWADZI BIN YOOB ISMAIL',
    'SUHAILA BINTI MOHD SOFI',
    'SITI FATIMAH BINTI HARUN',
  ],
  10: [
    'MUHAMMAD SYAZWAN BIN AHMAD SUBRI',
    'ADILAH BINTI MOHAMAD DAUD',
    'SHAMSIZA BINTI ISMAIL',
    'SHAHRANI BINTI MOHAMMED',
  ],
  11: [
    'MOHD FIRDAUS BIN MOHD AKHIR',
    'AFIQAH BINTI AZMAN',
    'MOHD NORFERZLY BIN MOHAMED',
    'AMIRA HIDAYAH BINTI MOHD',
  ],
  12: [
    'MOHD HANAPIAH BIN AHMAD',
    'AFIDA BINTI AHMAD',
    'NURUL AIN BINTI ZOL',
    'NOR HAMIZA BINTI ABD KADIR',
  ],
  13: [
    'ZAHANA BINTI ZAINOL',
    'ABU TALIB BIN MUSA',
    'MOHD HAZNI BIN HASHIM',
    'ROS HAFIZAHYOM BINTI OSLAN',
  ],
  14: [
    'MOHD SHUKRI BIN HASHIM @ HUSSIN',
    'AHMAD SYUKRI BIN MOHD JUNUS',
    'MOHD KHAIRUL LIZAM BIN KASIM',
    "DURATUL 'AIN BINTI ZAINOL",
  ],
  15: [
    "RUHILL A'ZIMEI BINTI MOHAMMAD",
    'AIMAN HARIZ BIN ZAIDNUDDIN',
    'MOHD NORFERZLY BIN MOHAMED',
    'FARAH FARZANA BINTI FAIDZIL',
  ],
  16: [
    'SITI ZULAIHA BINTI BAHARUDIN',
    'LOOI TUCK',
    'MOHD SHUKRI BIN HASHIM @ HUSSIN',
    'NOOR AZDIYATI BINTI AHMAD',
  ],
  17: [
    'SAHILAH BINTI ABU YAZIB',
    'HAMZAH BIN DERANI',
    'SITI FATIMAH BINTI HARUN',
    'YASMIN BINTI YUSOP',
  ],
  18: [
    'SHAMSURIANI BINTI ABDUL HAMID',
    'NUR HANISAH BINTI MOHD FUAD',
    'KHAIRULHELMI BIN HUSSAIN',
    'SITI ZULAIHA BINTI BAHARUDIN',
  ],
  // M19: Kekal cuti penuh mengikut Takwim KPM Kumpulan A (Kedah) 2027 pada dashboard
  20: [
    'SHAMSIZA BINTI ISMAIL',
    'AZKAMAZIZAM BIN ABU BAKAR',
    'ROS HAFIZAHYOM BINTI OSLAN',
    'MUHAMMAD SYAZWAN BIN AHMAD SUBRI',
  ],
  21: [
    'RIBUAN @ RIZUAN BIN ABDULLAH',
    'MOHAMMAD TASNIM BIN ZAINOL',
    'ADILAH BINTI MOHAMAD DAUD',
    'NUR DALILA BINTI ABDULLAH',
  ],
  22: [
    'SITI HAJAR BINTI HUSSAIN',
    'MOHD AZRUL NASRI BIN CHE MAT',
    'YOOB NORISMAWADZI BIN YOOB ISMAIL',
    'NURAZNA BINTI ISMAIL',
  ],
  23: [
    'YASMIN BINTI YUSOP',
    'MOHD FIRDAUS BIN MOHD AKHIR',
    'AFIDA BINTI AHMAD',
    'NURFARAH AIDA BINTI MOHD HANIFFAH',
  ],
  24: [
    'SUHAILA BINTI MOHD SOFI',
    'MOHD HANAPIAH BIN AHMAD',
    'AFIQAH BINTI AZMAN',
    'NURUL AIN BINTI ZOL',
  ],
  25: [
    'SYARIFFOL ADZUAN BIN ADZNAN',
    'ROSEMAH BINTI OTHMAN',
    'ABU TALIB BIN MUSA',
    'MOHD HAZNI BIN HASHIM',
  ],
  26: [
    "DURATUL 'AIN BINTI ZAINOL",
    "RUHILL A'ZIMEI BINTI MOHAMMAD",
    'AHMAD SYUKRI BIN MOHD JUNUS',
    'MOHD KHAIRUL LIZAM BIN KASIM',
  ],
  27: [
    'FARAH FARZANA BINTI FAIDZIL',
    'ROS HAFIZAHYOM BINTI OSLAN',
    'AIMAN HARIZ BIN ZAIDNUDDIN',
    'MOHD SHUKRI BIN HASHIM @ HUSSIN',
  ],
  28: [
    'NOOR AZDIYATI BINTI AHMAD',
    'SAHILAH BINTI ABU YAZIB',
    'AZKAMAZIZAM BIN ABU BAKAR',
    'MOHD NORFERZLY BIN MOHAMED',
  ],
  29: [
    'NOR HAMIZA BINTI ABD KADIR',
    'SITI ZULAIHA BINTI BAHARUDIN',
    'FAIZUL HASMI BIN ABU HASAN',
    'MOHD SOFEE BIN ISMAIL',
  ],
  30: [
    'SHAMSURIANI BINTI ABDUL HAMID',
    'HAMZAH BIN DERANI',
    'MUHAMMAD SYAZWAN BIN AHMAD SUBRI',
    'ZULRIDA BINTI ISMAIL',
  ],
  31: [
    'NORHAFIZAH BINTI AWANG',
    'SHAZRINA BINTI AB RAHIM',
    'ZAHANA BINTI ZAINOL',
    'RIBUAN @ RIZUAN BIN ABDULLAH',
  ],
  32: [
    'NUR DALILA BINTI ABDULLAH',
    'AINNUL ATHIRAH BINTI RUSLAN',
    'LOOI TUCK',
    'SYARIFFOL ADZUAN BIN ADZNAN',
  ],
  33: [
    'NUR HANISAH BINTI MOHD FUAD',
    'SITI FATIMAH BINTI HARUN',
    'MOHAMMAD TASNIM BIN ZAINOL',
    'AFIDA BINTI AHMAD',
  ],
  34: [
    'NURAZNA BINTI ISMAIL',
    'SITI HAJAR BINTI HUSSAIN',
    'MOHD AZRUL NASRI BIN CHE MAT',
    'ADILAH BINTI MOHAMAD DAUD',
  ],
  35: [
    'NURFARAH AIDA BINTI MOHD HANIFFAH',
    'SUHAILA BINTI MOHD SOFI',
    'MOHD FIRDAUS BIN MOHD AKHIR',
    'YOOB NORISMAWADZI BIN YOOB ISMAIL',
  ],
  36: [
    'NURUL AIN BINTI ZOL',
    'YASMIN BINTI YUSOP',
    'MOHD HANAPIAH BIN AHMAD',
    'AFIQAH BINTI AZMAN',
  ],
  37: [
    'MOHD HAZNI BIN HASHIM',
    "DURATUL 'AIN BINTI ZAINOL",
    'ROSEMAH BINTI OTHMAN',
    'AIMAN HARIZ BIN ZAIDNUDDIN',
  ],
  38: [
    'MOHD KHAIRUL LIZAM BIN KASIM',
    'AMIRA HIDAYAH BINTI MOHD',
    'ZULRIDA BINTI ISMAIL',
    'AINNUL ATHIRAH BINTI RUSLAN',
  ],
  39: [
    'MOHD NORFERZLY BIN MOHAMED',
    'FARAH FARZANA BINTI FAIDZIL',
    'AINNUL ATHIRAH BINTI RUSLAN',
    'FAIZUL HASMI BIN ABU HASAN',
  ],
  40: [
    'MOHD SHUKRI BIN HASHIM @ HUSSIN',
    'NOOR AZDIYATI BINTI AHMAD',
    'SHAMSURIANI BINTI ABDUL HAMID',
    'HAMZAH BIN DERANI',
  ],
  41: [
    'MOHD SOFEE BIN ISMAIL',
    'NOR HAMIZA BINTI ABD KADIR',
    'SHAHRANI BINTI MOHAMMED',
    'KHAIRULHELMI BIN HUSSAIN',
  ],
  42: [
    'MOHD HAZNI BIN HASHIM',
    'SAHILAH BINTI ABU YAZIB',
    'MOHD AZRUL NASRI BIN CHE MAT',
    'MOHD KHAIRUL LIZAM BIN KASIM',
  ],
  43: [
    'YOOB NORISMAWADZI BIN YOOB ISMAIL',
    'NORHAFIZAH BINTI AWANG',
    'SITI BALKHIS BINTI OTHMAN',
    'ZAHANA BINTI ZAINOL',
  ],
  44: [
    'MOHAMMAD TASNIM BIN ZAINOL',
    'FAIZUL HASMI BIN ABU HASAN',
    'AINNUL ATHIRAH BINTI RUSLAN',
    'LOOI TUCK',
  ],
};
