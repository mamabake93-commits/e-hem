import { type CashbookEntryRecord, type KelasName } from '../types';

export interface YuranSeedRow {
  bil: number;
  kelas: KelasName;
  nama: string;
  baki2026: number;
  kecemerlangan2027: number;
  modul: number;
  yuranPibg: number;
  bajuPengakap: number;
}

/**
 * Transcribed directly from:
 * LEJAR KEWANGAN MBPK SAMANAN (Semua Kelas PPKI) — 66 murid, RM 19,879.40
 * Formula rasmi lejar:
 *   Jumlah (RM) = Kecemerlangan 2027 + Modul + Yuran PIBG + Baju Pengakap
 *   Baki (RM)   = Jumlah (RM) - Dibayar (RM)
 *   (Baki 2026 ialah kredit/pelarasan bawa hadapan yang sudah ditolak daripada RM250 Kecemerlangan 2027)
 */
export const YURAN_MBPK_PDF_DATA: YuranSeedRow[] = [
  // Saujana 2 (15 murid)
  { bil: 1, kelas: 'Saujana 2', nama: 'AHMAD SHAHIR BIN ABDUL HADI', baki2026: 40.0, kecemerlangan2027: 210.0, modul: 25.0, yuranPibg: 100.0, bajuPengakap: 0.0 },
  { bil: 2, kelas: 'Saujana 2', nama: 'AIDIL SYAWAL BIN SYAH REZAL', baki2026: 115.0, kecemerlangan2027: 135.0, modul: 25.0, yuranPibg: 100.0, bajuPengakap: 0.0 },
  { bil: 3, kelas: 'Saujana 2', nama: 'CAHAYA IZZATI BINTI ZAINAL ARIFFIN', baki2026: 244.5, kecemerlangan2027: 5.5, modul: 25.0, yuranPibg: 100.0, bajuPengakap: 0.0 },
  { bil: 4, kelas: 'Saujana 2', nama: 'MUHAMAD AMIRUL AZIZI BIN NASRUDIN', baki2026: 89.0, kecemerlangan2027: 161.0, modul: 25.0, yuranPibg: 100.0, bajuPengakap: 0.0 },
  { bil: 5, kelas: 'Saujana 2', nama: 'MUHAMMAD ADIB BIN ZULKEFLI', baki2026: 14.5, kecemerlangan2027: 235.5, modul: 25.0, yuranPibg: 100.0, bajuPengakap: 0.0 },
  { bil: 6, kelas: 'Saujana 2', nama: 'MUHAMMAD AIREL LUTFIE BIN MOHD YUSRI', baki2026: 80.0, kecemerlangan2027: 170.0, modul: 25.0, yuranPibg: 100.0, bajuPengakap: 0.0 },
  { bil: 7, kelas: 'Saujana 2', nama: 'MUHAMMAD DANIAL AMMAR BIN MOHD AZHAR', baki2026: 35.5, kecemerlangan2027: 214.5, modul: 25.0, yuranPibg: 100.0, bajuPengakap: 0.0 },
  { bil: 8, kelas: 'Saujana 2', nama: 'MUHAMMAD KHALISH AMSYAR BIN AZLIN AIDID', baki2026: 24.5, kecemerlangan2027: 225.5, modul: 25.0, yuranPibg: 100.0, bajuPengakap: 0.0 },
  { bil: 9, kelas: 'Saujana 2', nama: 'MUHAMMAD KHAWARIZMI ZHARFAN BIN MOHD ROZI', baki2026: 69.0, kecemerlangan2027: 181.0, modul: 25.0, yuranPibg: 100.0, bajuPengakap: 0.0 },
  { bil: 10, kelas: 'Saujana 2', nama: 'NUR AMIRA NAJWA BINTI SOBRI', baki2026: 100.0, kecemerlangan2027: 150.0, modul: 25.0, yuranPibg: 100.0, bajuPengakap: 0.0 },
  { bil: 11, kelas: 'Saujana 2', nama: 'NUR AUNI MADIHAH BINTI ABDULLAH', baki2026: 74.5, kecemerlangan2027: 175.5, modul: 25.0, yuranPibg: 100.0, bajuPengakap: 0.0 },
  { bil: 12, kelas: 'Saujana 2', nama: 'PUTERI NUR ZARIN ARISSA BINTI ZULKHAIRI', baki2026: 14.5, kecemerlangan2027: 235.5, modul: 25.0, yuranPibg: 100.0, bajuPengakap: 0.0 },
  { bil: 13, kelas: 'Saujana 2', nama: 'PUTRI NUR ZULAIKHA BINTI MOHD NASIR', baki2026: 15.0, kecemerlangan2027: 235.0, modul: 25.0, yuranPibg: 75.0, bajuPengakap: 0.0 },
  { bil: 14, kelas: 'Saujana 2', nama: 'SYAHMIE UKAIL BIN MOHD SULKHAIRIE', baki2026: 5.5, kecemerlangan2027: 244.5, modul: 25.0, yuranPibg: 100.0, bajuPengakap: 0.0 },
  { bil: 15, kelas: 'Saujana 2', nama: 'UMI UMAIRAH BINTI MOHAMMAD NASSIR', baki2026: 14.5, kecemerlangan2027: 235.5, modul: 25.0, yuranPibg: 100.0, bajuPengakap: 0.0 },

  // Saujana 3 (13 murid)
  { bil: 16, kelas: 'Saujana 3', nama: 'AHMAD AAZAD BIN JEMAIN', baki2026: 130.0, kecemerlangan2027: 120.0, modul: 25.0, yuranPibg: 100.0, bajuPengakap: 0.0 },
  { bil: 17, kelas: 'Saujana 3', nama: 'AMIRUL HAKIMI BIN NORDIN', baki2026: 100.5, kecemerlangan2027: 149.5, modul: 25.0, yuranPibg: 100.0, bajuPengakap: 0.0 },
  { bil: 18, kelas: 'Saujana 3', nama: 'AZRIL DANIAL BIN MOHD ARIFF', baki2026: 25.5, kecemerlangan2027: 224.5, modul: 25.0, yuranPibg: 100.0, bajuPengakap: 0.0 },
  { bil: 19, kelas: 'Saujana 3', nama: 'MUHAMMAD ABEED NAUFAL BIN MOHD NAZREEN', baki2026: 47.5, kecemerlangan2027: 202.5, modul: 25.0, yuranPibg: 100.0, bajuPengakap: 0.0 },
  { bil: 20, kelas: 'Saujana 3', nama: 'MUHAMMAD ADIB MUQRI BIN ROSLI', baki2026: 54.5, kecemerlangan2027: 195.5, modul: 25.0, yuranPibg: 100.0, bajuPengakap: 0.0 },
  { bil: 21, kelas: 'Saujana 3', nama: 'MUHAMMAD AKMAL HAKIM BIN MOHD SYAFARUL', baki2026: 75.5, kecemerlangan2027: 174.5, modul: 25.0, yuranPibg: 100.0, bajuPengakap: 0.0 },
  { bil: 22, kelas: 'Saujana 3', nama: 'MUHAMMAD ARSYAD BIN AMROL RIZAL', baki2026: 89.0, kecemerlangan2027: 161.0, modul: 25.0, yuranPibg: 100.0, bajuPengakap: 0.0 },
  { bil: 23, kelas: 'Saujana 3', nama: 'MUHAMMAD ASYRAF FAHMI BIN MOHD ZULKIFLI', baki2026: 29.0, kecemerlangan2027: 221.0, modul: 25.0, yuranPibg: 100.0, bajuPengakap: 0.0 },
  { bil: 24, kelas: 'Saujana 3', nama: 'MUHAMMAD FIRDAUS BIN MOHD YUSUF', baki2026: 58.5, kecemerlangan2027: 191.5, modul: 25.0, yuranPibg: 100.0, bajuPengakap: 0.0 },
  { bil: 25, kelas: 'Saujana 3', nama: "MUHAMMAD QAYYUM MU'AZZ BIN ABDULLAH", baki2026: 70.0, kecemerlangan2027: 180.0, modul: 25.0, yuranPibg: 100.0, bajuPengakap: 0.0 },
  { bil: 26, kelas: 'Saujana 3', nama: 'NUR SYABIL AFIQ BIN MOHD NOR', baki2026: 128.0, kecemerlangan2027: 122.0, modul: 25.0, yuranPibg: 100.0, bajuPengakap: 0.0 },
  { bil: 27, kelas: 'Saujana 3', nama: 'NURUL AINI ELLYANA BINTI MUHAMAD SOBRI', baki2026: 14.5, kecemerlangan2027: 235.5, modul: 25.0, yuranPibg: 100.0, bajuPengakap: 0.0 },
  { bil: 28, kelas: 'Saujana 3', nama: 'SAIDATUL BASYIRAH BINTI SHOLEHELMI', baki2026: 14.5, kecemerlangan2027: 235.5, modul: 25.0, yuranPibg: 100.0, bajuPengakap: 0.0 },

  // Saujana 4 (14 murid)
  { bil: 29, kelas: 'Saujana 4', nama: 'AMMAR AFIFF BIN AMIRUL AMRI', baki2026: 29.0, kecemerlangan2027: 221.0, modul: 25.0, yuranPibg: 100.0, bajuPengakap: 0.0 },
  { bil: 30, kelas: 'Saujana 4', nama: 'ISKANDAR ZULKARNAIN BIN SAHIMI', baki2026: 20.0, kecemerlangan2027: 230.0, modul: 25.0, yuranPibg: 100.0, bajuPengakap: 0.0 },
  { bil: 31, kelas: 'Saujana 4', nama: 'MUHAMMAD AFIF SYAHMI BIN AZIZY', baki2026: 14.5, kecemerlangan2027: 235.5, modul: 25.0, yuranPibg: 75.0, bajuPengakap: 0.0 },
  { bil: 32, kelas: 'Saujana 4', nama: 'MUHAMMAD AQIF RAYYAN BIN TARMIZI', baki2026: 70.0, kecemerlangan2027: 180.0, modul: 25.0, yuranPibg: 100.0, bajuPengakap: 0.0 },
  { bil: 33, kelas: 'Saujana 4', nama: 'MUHAMMAD AUF BIN HILMY', baki2026: 115.0, kecemerlangan2027: 135.0, modul: 25.0, yuranPibg: 100.0, bajuPengakap: 0.0 },
  { bil: 34, kelas: 'Saujana 4', nama: 'MUHAMMAD DANISH BIN MOHD FAIZAL', baki2026: 25.5, kecemerlangan2027: 224.5, modul: 25.0, yuranPibg: 100.0, bajuPengakap: 0.0 },
  { bil: 35, kelas: 'Saujana 4', nama: 'MUHAMMAD FARIEZ EZZULFY BIN MOHD FARIZUL', baki2026: 29.0, kecemerlangan2027: 221.0, modul: 25.0, yuranPibg: 100.0, bajuPengakap: 0.0 },
  { bil: 36, kelas: 'Saujana 4', nama: 'MUHAMMAD HAIKAL AYMAN BIN ROSHAIDI', baki2026: 133.0, kecemerlangan2027: 117.0, modul: 25.0, yuranPibg: 100.0, bajuPengakap: 0.0 },
  { bil: 37, kelas: 'Saujana 4', nama: 'MUHAMMAD IQBAL FAIZ BIN JAMIL', baki2026: 35.0, kecemerlangan2027: 215.0, modul: 25.0, yuranPibg: 75.0, bajuPengakap: 0.0 },
  { bil: 38, kelas: 'Saujana 4', nama: 'MUHAMMAD IQBAL IZZAT BIN JAMIL', baki2026: 60.0, kecemerlangan2027: 190.0, modul: 25.0, yuranPibg: 100.0, bajuPengakap: 0.0 },
  { bil: 39, kelas: 'Saujana 4', nama: 'MUHAMMAD NURHAFIZ BIN MOHD HALIM', baki2026: 25.5, kecemerlangan2027: 224.5, modul: 25.0, yuranPibg: 100.0, bajuPengakap: 0.0 },
  { bil: 40, kelas: 'Saujana 4', nama: 'MUHAMMAD ZULHELMI BIN ADANAN', baki2026: 31.0, kecemerlangan2027: 219.0, modul: 50.0, yuranPibg: 100.0, bajuPengakap: 0.0 },
  { bil: 41, kelas: 'Saujana 4', nama: 'NAUFAL HAZIQ BIN AZIZI', baki2026: 7.5, kecemerlangan2027: 242.5, modul: 75.0, yuranPibg: 100.0, bajuPengakap: 35.0 },
  { bil: 42, kelas: 'Saujana 4', nama: 'PUTRI NUR AINNAH BINTI MOHD NASIR', baki2026: 14.5, kecemerlangan2027: 235.5, modul: 25.0, yuranPibg: 100.0, bajuPengakap: 0.0 },

  // Saujana 5 (10 murid)
  { bil: 43, kelas: 'Saujana 5', nama: 'KHOH CHUN SEN', baki2026: 89.0, kecemerlangan2027: 161.0, modul: 25.0, yuranPibg: 65.0, bajuPengakap: 0.0 },
  { bil: 44, kelas: 'Saujana 5', nama: 'MOHAMMAD AZIZAN BIN MOHAMMAD MAZWAN', baki2026: 10.0, kecemerlangan2027: 240.0, modul: 25.0, yuranPibg: 100.0, bajuPengakap: 0.0 },
  { bil: 45, kelas: 'Saujana 5', nama: 'MUHAMMAD AFIQ DANIEL BIN ARIS', baki2026: 80.0, kecemerlangan2027: 170.0, modul: 25.0, yuranPibg: 100.0, bajuPengakap: 0.0 },
  { bil: 46, kelas: 'Saujana 5', nama: 'MUHAMMAD AIMAN MALIKKI BIN MOHD JEFFREY', baki2026: 73.5, kecemerlangan2027: 176.5, modul: 25.0, yuranPibg: 100.0, bajuPengakap: 0.0 },
  { bil: 47, kelas: 'Saujana 5', nama: 'MUHAMMAD HAFEEZ HADI BIN MOHD YAZID', baki2026: 115.0, kecemerlangan2027: 135.0, modul: 25.0, yuranPibg: 100.0, bajuPengakap: 0.0 },
  { bil: 48, kelas: 'Saujana 5', nama: 'MUHAMMAD HAIDIEL AZUAR BIN AHMAD', baki2026: 115.0, kecemerlangan2027: 135.0, modul: 25.0, yuranPibg: 100.0, bajuPengakap: 0.0 },
  { bil: 49, kelas: 'Saujana 5', nama: 'MUHAMMAD HAZIQ IMAN BIN MOHD FATHI', baki2026: 34.5, kecemerlangan2027: 215.5, modul: 25.0, yuranPibg: 100.0, bajuPengakap: 0.0 },
  { bil: 50, kelas: 'Saujana 5', nama: 'MUHAMMAD IRFAN BIN SHAMSUDDIN', baki2026: 75.0, kecemerlangan2027: 175.0, modul: 25.0, yuranPibg: 100.0, bajuPengakap: 0.0 },
  { bil: 51, kelas: 'Saujana 5', nama: 'MUHAMMAD KHALISH FAHEEM BIN MOHD FAZLI', baki2026: 104.0, kecemerlangan2027: 146.0, modul: 25.0, yuranPibg: 100.0, bajuPengakap: 0.0 },
  { bil: 52, kelas: 'Saujana 5', nama: 'RAYYAN AMSYAR BIN AZMI', baki2026: 107.0, kecemerlangan2027: 143.0, modul: 25.0, yuranPibg: 100.0, bajuPengakap: 0.0 },

  // Saujana 6 (14 murid)
  { bil: 53, kelas: 'Saujana 6', nama: 'ABDUL RAHMAN BIN SHAMSUL', baki2026: 90.0, kecemerlangan2027: 160.0, modul: 25.0, yuranPibg: 100.0, bajuPengakap: 0.0 },
  { bil: 54, kelas: 'Saujana 6', nama: 'HUSAIN BIN RADHI', baki2026: 236.0, kecemerlangan2027: 14.0, modul: 25.0, yuranPibg: 100.0, bajuPengakap: 0.0 },
  { bil: 55, kelas: 'Saujana 6', nama: 'KEOH POH WEI', baki2026: 79.1, kecemerlangan2027: 170.9, modul: 25.0, yuranPibg: 90.0, bajuPengakap: 0.0 },
  { bil: 56, kelas: 'Saujana 6', nama: 'KHOH CHUN FEI', baki2026: 104.0, kecemerlangan2027: 146.0, modul: 25.0, yuranPibg: 90.0, bajuPengakap: 0.0 },
  { bil: 57, kelas: 'Saujana 6', nama: 'MUHAMMAD AFIF BIN MOHD ZAINI', baki2026: 141.0, kecemerlangan2027: 109.0, modul: 25.0, yuranPibg: 100.0, bajuPengakap: 0.0 },
  { bil: 58, kelas: 'Saujana 6', nama: 'MUHAMMAD AJWAD BIN ROSLE', baki2026: 100.0, kecemerlangan2027: 150.0, modul: 25.0, yuranPibg: 100.0, bajuPengakap: 0.0 },
  { bil: 59, kelas: 'Saujana 6', nama: 'MUHAMMAD AMIRUL SYAZWAN BIN AHMAD', baki2026: 100.0, kecemerlangan2027: 150.0, modul: 25.0, yuranPibg: 100.0, bajuPengakap: 0.0 },
  { bil: 60, kelas: 'Saujana 6', nama: 'MUHAMMAD AQIL RAYYAN BIN NOR AZMAN', baki2026: 107.0, kecemerlangan2027: 143.0, modul: 25.0, yuranPibg: 100.0, bajuPengakap: 0.0 },
  { bil: 61, kelas: 'Saujana 6', nama: 'MUHAMMAD SYAHPUTRA BIN KHAIRUL ANUAR', baki2026: 100.0, kecemerlangan2027: 150.0, modul: 25.0, yuranPibg: 100.0, bajuPengakap: 0.0 },
  { bil: 62, kelas: 'Saujana 6', nama: 'NUR ADAWIYAH FITRIYAH BINTI MUHAMMAD RIDZUAN', baki2026: 99.0, kecemerlangan2027: 151.0, modul: 25.0, yuranPibg: 100.0, bajuPengakap: 0.0 },
  { bil: 63, kelas: 'Saujana 6', nama: 'NUR AIRIS SYAZWANA BINTI AZIZY', baki2026: 125.0, kecemerlangan2027: 0.0, modul: 25.0, yuranPibg: 100.0, bajuPengakap: 0.0 },
  { bil: 64, kelas: 'Saujana 6', nama: 'NUR YUSRA SHAHMINA BINTI PAKROR ROZI', baki2026: 100.0, kecemerlangan2027: 150.0, modul: 25.0, yuranPibg: 100.0, bajuPengakap: 0.0 },
  { bil: 65, kelas: 'Saujana 6', nama: 'ONG RUI HONG', baki2026: 115.0, kecemerlangan2027: 135.0, modul: 25.0, yuranPibg: 90.0, bajuPengakap: 0.0 },
  { bil: 66, kelas: 'Saujana 6', nama: 'SITI NUR BASHIRAH BINTI NASRUDIN', baki2026: 9.0, kecemerlangan2027: 241.0, modul: 25.0, yuranPibg: 75.0, bajuPengakap: 0.0 },
];

export function roundRm(n: number): number {
  return Math.round((Number(n) || 0) * 100) / 100;
}

export function computeYuranJumlah(row: {
  kecemerlangan2027: number;
  modul: number;
  yuranPibg: number;
  bajuPengakap: number;
}): number {
  return roundRm(
    (Number(row.kecemerlangan2027) || 0) +
      (Number(row.modul) || 0) +
      (Number(row.yuranPibg) || 0) +
      (Number(row.bajuPengakap) || 0)
  );
}

export function formatRm(value: number): string {
  return (Number(value) || 0).toLocaleString('en-MY', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function makeYuranSeedDocId(bil: number): string {
  return `yuran_2027_${String(bil).padStart(3, '0')}`;
}

/**
 * Buku Tunai Digital hanya memaparkan:
 * - Baki 2026 (dipaparkan secara automatik sebagai baris pertama daripada lejar)
 * - Bayaran masuk Kecemerlangan 2027 (Modul, Yuran PIBG & Baju Pengakap dikecualikan)
 * - Bayaran Program & Aktiviti (keseluruhan / individu / pukal)
 * - Bayaran lain yang diisi secara manual dalam Buku Tunai
 */
export function getCashbookEligibleEntryAmount(entry: CashbookEntryRecord): number {
  if (entry.sumber !== 'yuran_bayaran') {
    return roundRm(entry.amaun);
  }
  const kat = (entry.kategori || '').toLowerCase();
  const but = (entry.butiran || '').toLowerCase();
  const cat = entry.catatan || '';
  const catLower = cat.toLowerCase();

  // New Kecemerlangan-only mirrored entries
  if (kat === 'kecemerlangan 2027' || but.includes('kecemerlangan')) {
    return roundRm(entry.amaun);
  }

  // Legacy combined entries: extract only the Kecemerlangan 2027 RM amount if present
  if (catLower.includes('kecemerlangan')) {
    const match = cat.match(/kecemerlangan(?:\s*2027)?\s*RM\s*([0-9]+(?:\.[0-9]{1,2})?)/i);
    if (match && match[1]) {
      const parsed = roundRm(parseFloat(match[1]));
      return parsed > 0 ? parsed : 0;
    }
    if (
      !catLower.includes('modul') &&
      !catLower.includes('pibg') &&
      !catLower.includes('pengakap')
    ) {
      return roundRm(entry.amaun);
    }
  }

  // Exclude Modul, Yuran PIBG, Baju Pengakap, or unspecified legacy fee payments
  return 0;
}

