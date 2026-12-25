export const SCHOOL_CODE = 'PPKI_SMKDWMS' as const;
export const ADMIN_EMAIL = 'mamabake93@gmail.com' as const;

export const SCHOOL_INFO = {
  nama: "SEKOLAH MENENGAH KEBANGSAAN DATO' WAN MOHD SAMAN",
  alamat: 'KM7 JALAN SUNGAI PETANI, 05400 ALOR SETAR, KEDAH',
  program: 'PROGRAM PENDIDIKAN KHAS INTEGRASI',
  namaRingkas: "PPKI SMK Dato' Wan Mohd Saman",
} as const;

export const KELAS_LIST = [
  'Saujana 1',
  'Saujana 2',
  'Saujana 3',
  'Saujana 4',
  'Saujana 5',
  'Saujana 6',
] as const;

export type KelasName = (typeof KELAS_LIST)[number];

export const KELAS_PAIRS: [KelasName, KelasName][] = [
  ['Saujana 1', 'Saujana 2'],
  ['Saujana 3', 'Saujana 4'],
  ['Saujana 5', 'Saujana 6'],
];

export const HARI_PERSEKOLAHAN = ['Ahad', 'Isnin', 'Selasa', 'Rabu', 'Khamis'] as const;
export type HariPersekolahan = (typeof HARI_PERSEKOLAHAN)[number];

export const TAHAP_OPTIONS = ['Cemerlang', 'Baik', 'Sederhana', 'Lemah'] as const;
export type TahapRating = '' | (typeof TAHAP_OPTIONS)[number];

export type AttendanceChar = 'H' | 'T' | 'S' | 'C' | '-';

export const ATTENDANCE_META: Record<
  AttendanceChar,
  { label: string; shortLabel: string; colorClass: string; printSymbol: string }
> = {
  H: {
    label: 'Hadir',
    shortLabel: 'H',
    colorClass: 'bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100',
    printSymbol: '/',
  },
  T: {
    label: 'Tidak Hadir',
    shortLabel: 'T',
    colorClass: 'bg-red-50 text-red-800 border-red-200 hover:bg-red-100',
    printSymbol: '0',
  },
  S: {
    label: 'Sakit / MC',
    shortLabel: 'S',
    colorClass: 'bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100',
    printSymbol: 'S',
  },
  C: {
    label: 'Cuti Bersebab',
    shortLabel: 'C',
    colorClass: 'bg-sky-50 text-sky-800 border-sky-200 hover:bg-sky-100',
    printSymbol: 'C',
  },
  '-': {
    label: 'Belum Ditanda',
    shortLabel: '·',
    colorClass: 'bg-white text-slate-400 border-slate-200 hover:bg-slate-50',
    printSymbol: '',
  },
};

export const MAX_LENGTHS = {
  id: 128,
  nama: 140,
  email: 160,
  kategoriOku: 80,
  noKp: 24,
  noOku: 40,
  noTel: 24,
  catatanKesihatan: 400,
  catatanMingguan: 600,
  labelMinggu: 80,
  sebabTidakHadir: 500,
  laporanText: 1500,
} as const;

export const WEEK_HOLIDAY_SUGGESTIONS = [
  'Cuti Penggal 1',
  'Cuti Pertengahan Tahun',
  'Cuti Penggal 2',
  'Cuti Akhir Persekolahan',
  'Cuti Perayaan',
] as const;

export const ID_PATTERN = /^[a-zA-Z0-9_-]+$/;
export const DATE_PATTERN = /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/;

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface StudentRecord {
  id: string;
  nama: string;
  kelas: KelasName;
  jantina: 'L' | 'P';
  noKp?: string;
  tarikhLahir?: string;
  kategoriOku?: string;
  statusAktif: boolean;
  schoolCode: typeof SCHOOL_CODE;
  ownerId: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface StudentPrivateInfo {
  noKp?: string;
  noOku?: string;
  namaWaris?: string;
  noTelWaris?: string;
  catatanKesihatan?: string;
  schoolCode: typeof SCHOOL_CODE;
  ownerId: string;
  updatedAt?: unknown;
}

export interface WeeklyAttendanceRecord {
  id: string;
  weekStartDate: string;
  weekEndDate: string;
  minggu: number;
  kelas: KelasName;
  dayDates: string[]; // length 5 (Ahad..Khamis)
  entries: Record<string, string>; // studentId -> 5-char string e.g. "HHHTH"
  dayHolidays: boolean[]; // length 5
  catatanMingguan?: string;
  totalMurid: number;
  totalHadir: number;
  totalTidakHadir: number;
  peratusKehadiran: number;
  schoolCode: typeof SCHOOL_CODE;
  ownerId: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface DutyReportRecord {
  id: string;
  tarikh: string;
  hari: HariPersekolahan;
  minggu: number;
  guruBertugas1: string;
  guruBertugas2: string;
  ppmBertugas: string;
  guruTidakHadir: string;
  ppmTidakHadir: string;
  jumlahKehadiranGuru: number;
  jumlahPenuhGuru: number;
  jumlahKehadiranPpm: number;
  jumlahPenuhPpm: number;
  jumlahPenuhPelajar: number;
  jumlahKedatanganHariIni: number;
  jumlahPelajarTidakHadir: number;
  peratusKehadiranPelajar: number;
  ulasanDisiplin: string;
  tahapDisiplin: TahapRating;
  ulasanKebersihan: string;
  tahapKebersihan: TahapRating;
  halHalLain: string;
  disediakanOleh: string;
  disemakOleh: string;
  status: 'draf' | 'disahkan';
  schoolCode: typeof SCHOOL_CODE;
  ownerId: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface StaffMemberRecord {
  id: string;
  nama: string;
  jawatan: 'Guru' | 'PPM';
  schoolCode: typeof SCHOOL_CODE;
  ownerId: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type UserRole = 'admin' | 'editor' | 'viewer';

export interface SchoolMemberRecord {
  uid: string;
  displayName: string;
  email?: string;
  role: UserRole;
  active: boolean;
  schoolCode: typeof SCHOOL_CODE;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SchoolSettingsRecord {
  namaPengetua?: string;
  namaPkPpki?: string;
  namaPenyelarasHem?: string;
  tahunSesi?: number;
  jumlahGuruDefault?: number;
  jumlahPpmDefault?: number;
  schoolCode: typeof SCHOOL_CODE;
  ownerId: string;
  updatedAt?: unknown;
}

export interface WeekMetaRecord {
  id: string;
  weekStartDate: string;
  minggu: number;
  labelMinggu: string;
  isCuti: boolean;
  schoolCode: typeof SCHOOL_CODE;
  ownerId: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export const PAYMENT_METHODS = [
  'Tunai',
  'QR / DuitNow',
  'Pindahan Bank',
  'Lain-lain',
] as const;

export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export interface MbpkFeeRecord {
  id: string;
  nama: string;
  kelas: KelasName;
  baki2026: number;
  kecemerlangan2027: number;
  modul: number;
  yuranPibg: number;
  bajuPengakap: number;
  jumlah: number;
  dibayar: number;
  baki: number;
  catatan?: string;
  tarikhBayarTerakhir?: string;
  schoolCode: typeof SCHOOL_CODE;
  ownerId: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type FeeItemKey = 'kecemerlangan2027' | 'modul' | 'yuranPibg' | 'bajuPengakap';

export interface PaymentItemAllocation {
  key: FeeItemKey;
  label: string;
  amaun: number;
  tarikh: string;
}

export interface FeePaymentRecord {
  id: string;
  feeId: string;
  tarikh: string;
  amaun: number;
  kaedah: PaymentMethod;
  noResit?: string;
  catatan?: string;
  isBayaranPenuh?: boolean;
  items?: PaymentItemAllocation[];
  direkodOleh: string;
  schoolCode: typeof SCHOOL_CODE;
  ownerId: string;
  createdAt?: unknown;
}

export type AppView =
  | 'dashboard'
  | 'kehadiran'
  | 'laporan'
  | 'jadual_bertugas'
  | 'murid'
  | 'yuran'
  | 'pembelian_baju'
  | 'pendaftaran_murid'
  | 'tetapan';

export type YuranFolderId = 'hub' | 'lejar' | 'maklumat' | 'buku_tunai' | 'program';

export type CashbookEntryType = 'masuk' | 'keluar';

export const CASHBOOK_SOURCES = [
  'yuran_bayaran',
  'program',
  'baki_awal',
  'lain',
] as const;
export type CashbookSource = (typeof CASHBOOK_SOURCES)[number];

export interface CashbookEntryRecord {
  id: string;
  kelas: KelasName;
  tarikh: string;
  jenis: CashbookEntryType;
  amaun: number;
  butiran: string;
  noRujukan?: string;
  sumber: CashbookSource;
  kategori?: string;
  programId?: string;
  programNama?: string;
  studentName?: string;
  feeId?: string;
  paymentId?: string;
  catatan?: string;
  direkodOleh: string;
  schoolCode: typeof SCHOOL_CODE;
  ownerId: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export const PROGRAM_STATUS_OPTIONS = [
  'Dirancang',
  'Berjalan',
  'Selesai',
] as const;
export type ProgramStatus = (typeof PROGRAM_STATUS_OPTIONS)[number];

export interface YuranProgramRecord {
  id: string;
  nama: string;
  tarikhMula: string;
  tarikhTamat?: string;
  kelasTerlibat: KelasName[];
  bajet: number;
  status: ProgramStatus;
  penyelaras?: string;
  catatan?: string;
  schoolCode: typeof SCHOOL_CODE;
  ownerId: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface YuranInfoTableRow {
  id: string;
  perkara: string;
  muridBaharu: string;
  muridLama: string;
  catatan: string;
}

export interface YuranInfoRecord {
  sesi: string;
  kadarKecemerlangan: number;
  kadarModul: number;
  kadarPibg: number;
  kadarBajuPengakap: number;
  tarikhAkhirBayaran?: string;
  penyelarasYuran?: string;
  maklumatAkaun?: string;
  kaedahBayaranNota?: string;
  notaBaki2026?: string;
  rows?: YuranInfoTableRow[];
  schoolCode: typeof SCHOOL_CODE;
  ownerId: string;
  updatedAt?: unknown;
}

export const ANNUAL_STAT_YEARS = [2027, 2026, 2025, 2024, 2023] as const;
export type AnnualStatYear = (typeof ANNUAL_STAT_YEARS)[number];

export interface AnnualStatYearEntry {
  kemasukan: number;
  daftarMasuk: number;
  tamatSekolah: number;
  lelaki: number;
  perempuan: number;
  guruLelaki: number;
  guruPerempuan: number;
  ppm: number;
  tamatPasm: number;
}

export interface AnnualStatsRecord {
  years: Record<string, AnnualStatYearEntry>;
  schoolCode: typeof SCHOOL_CODE;
  ownerId: string;
  updatedAt?: unknown;
}

export interface DutyScheduleRow {
  minggu: number;
  tarikh: string;
  guru1: string;
  guru2: string;
  ppm1: string;
  ppm2: string;
  ppm3: string;
}

export interface DutyScheduleRecord {
  rows: DutyScheduleRow[];
  schoolCode: typeof SCHOOL_CODE;
  ownerId: string;
  updatedAt?: unknown;
}

export const BAJU_ORDER_STATUSES = [
  'Belum Bayar',
  'Sudah Bayar',
  'Diserahkan',
] as const;
export type BajuOrderStatus = (typeof BAJU_ORDER_STATUSES)[number];

export interface BajuSizePriceVariant {
  id: string;
  saiz: string;
  harga: number;
}

export interface BajuCatalogItem {
  id: string;
  namaBaju: string;
  saiz: string;
  harga: number;
  variants?: BajuSizePriceVariant[];
  senaraiHarga?: string;
  catatan: string;
}

export interface BajuCatalogRecord {
  items: BajuCatalogItem[];
  schoolCode: typeof SCHOOL_CODE;
  ownerId: string;
  updatedAt?: unknown;
}

export interface BajuOrderItem {
  id: string;
  jenisBaju: string;
  saiz: string;
  kuantiti: number;
  harga: number;
  jumlah: number;
}

export interface BajuOrderRecord {
  id: string;
  noInvois: string;
  tarikh: string;
  namaMurid: string;
  kelas: string;
  namaWaris: string;
  noTelefon: string;
  items: BajuOrderItem[];
  jumlahBayaran: number;
  catatan?: string;
  status: BajuOrderStatus;
  schoolCode: typeof SCHOOL_CODE;
  ownerId: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface NewStudentRegistrationRecord {
  id: string;
  tarikhDaftar: string;
  namaWaris: string;
  noTelIbu: string;
  noTelAyah: string;
  namaMurid: string;
  sekolahRendah: string;
  schoolCode: typeof SCHOOL_CODE;
  ownerId: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ReturnedItemCheck {
  id: string;
  label: string;
  returned: boolean;
}

export const DEFAULT_GRADUATION_RETURN_ITEMS: readonly string[] = [
  'Sijil Berhenti Sekolah',
  'Sijil / Slip Keputusan PASM',
  'Fail Peribadi & Rekod Kesihatan Murid',
  'Kad OKU / Salinan Dokumen Asal',
  'Buku Teks / Barangan Sekolah (SPBT)',
] as const;

export interface GraduatedStudentRecord {
  id: string;
  nama: string;
  kelasTerakhir: KelasName;
  tahunTamat: number;
  returnedItems: ReturnedItemCheck[];
  signatureDataUrl: string;
  namaWaris: string;
  tarikhPengesahan: string;
  catatan: string;
  schoolCode: typeof SCHOOL_CODE;
  ownerId: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}
