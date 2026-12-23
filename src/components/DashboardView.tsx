import React from 'react';
import {
  CalendarCheck,
  CalendarDays,
  ClipboardList,
  Database,
  FileSpreadsheet,
  School,
  Settings,
  Shirt,
  UserPlus,
  Users,
  Wallet,
} from 'lucide-react';
import {
  KELAS_LIST,
  SCHOOL_INFO,
  type AnnualStatsRecord,
  type AppView,
  type DutyReportRecord,
  type KelasName,
  type MbpkFeeRecord,
  type StudentRecord,
  type WeeklyAttendanceRecord,
} from '../types';
import { formatTarikhPendek } from '../lib/dateUtils';
import { computeAttendanceStats } from '../lib/exportExcel';
import {
  computeYuranJumlah,
  formatRm,
  roundRm,
  YURAN_MBPK_PDF_DATA,
} from '../lib/yuranSeedData';
import { DieCutCrestSticker, DieCutIconSticker } from './DieCutSticker';
import { AnnualStatsSection } from './AnnualStatsSection';

interface DashboardViewProps {
  students: StudentRecord[];
  weekStartDate: string;
  dayDates: string[];
  minggu: number;
  weekLabel?: string;
  attendanceMap: Record<KelasName, WeeklyAttendanceRecord | undefined>;
  dutyReports: DutyReportRecord[];
  mbpkFees: MbpkFeeRecord[];
  annualStats: AnnualStatsRecord | null;
  lang: 'bm' | 'en';
  canEdit: boolean;
  onNavigate: (view: AppView) => void;
  onExportAttendance: () => void;
  onAnnualStatsSaved: (record: AnnualStatsRecord) => void;
  onToast: (msg: string, tone?: 'success' | 'error') => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  students,
  dayDates,
  minggu,
  weekLabel,
  attendanceMap,
  dutyReports,
  mbpkFees,
  annualStats,
  lang,
  canEdit,
  onNavigate,
  onExportAttendance,
  onAnnualStatsSaved,
  onToast,
}) => {
  const isEn = lang === 'en';
  const displayWeek = weekLabel?.trim() || (isEn ? `Week ${minggu}` : `Minggu ${minggu}`);
  const activeStudents = React.useMemo(
    () => students.filter((s) => s.statusAktif),
    [students]
  );

  const weeklyTotals = React.useMemo(() => {
    let hadir = 0;
    let tidakHadir = 0;
    let possible = 0;

    for (const kelas of KELAS_LIST) {
      const clsStudents = activeStudents.filter((s) => s.kelas === kelas);
      const rec = attendanceMap[kelas];
      const stats = computeAttendanceStats(
        clsStudents,
        rec?.entries || {},
        rec?.dayHolidays || [false, false, false, false, false]
      );
      hadir += stats.totalHadir;
      tidakHadir += stats.totalTidakHadir;
      possible += stats.totalHadir + stats.totalTidakHadir;
    }

    const peratus = possible > 0 ? Number(((hadir / possible) * 100).toFixed(1)) : 0;
    return { hadir, tidakHadir, possible, peratus };
  }, [activeStudents, attendanceMap]);

  const lelakiCount = activeStudents.filter((s) => s.jantina === 'L').length;
  const perempuanCount = activeStudents.filter((s) => s.jantina === 'P').length;

  const yuranSummary = React.useMemo(() => {
    const source =
      mbpkFees.length > 0
        ? mbpkFees
        : YURAN_MBPK_PDF_DATA.map((row) => ({
            baki2026: row.baki2026,
            kecemerlangan2027: row.kecemerlangan2027,
            modul: row.modul,
            yuranPibg: row.yuranPibg,
            bajuPengakap: row.bajuPengakap,
            dibayar: 0,
          }));
    const sums = source.reduce(
      (acc, r) => {
        const jumlah = computeYuranJumlah(r);
        const dibayar = roundRm(r.dibayar);
        return {
          jumlah: roundRm(acc.jumlah + jumlah),
          dibayar: roundRm(acc.dibayar + dibayar),
        };
      },
      { jumlah: 0, dibayar: 0 }
    );
    return { count: source.length, ...sums };
  }, [mbpkFees]);

  const moduleCards: {
    id: AppView;
    title: string;
    shortMeta: string;
    icon: 'calendar' | 'report' | 'schedule' | 'students' | 'settings' | 'wallet' | 'shirt' | 'register';
    tileBg: string;
    tabBg: string;
  }[] = [
    {
      id: 'jadual_bertugas',
      title: isEn ? 'Duty Schedule' : 'Jadual Bertugas',
      shortMeta: 'M1 – M44',
      icon: 'schedule',
      tileBg: 'bg-gradient-to-br from-violet-500 via-purple-600 to-purple-800 hover:from-violet-600 hover:to-purple-900',
      tabBg: 'bg-violet-300',
    },
    {
      id: 'kehadiran',
      title: isEn ? 'Weekly Attendance' : 'Kehadiran Mingguan',
      shortMeta: weekLabel ? (isEn ? 'BREAK' : 'CUTI') : `${weeklyTotals.peratus.toFixed(1)}%`,
      icon: 'calendar',
      tileBg: 'bg-gradient-to-br from-emerald-500 via-emerald-600 to-teal-700 hover:from-emerald-600 hover:to-teal-800',
      tabBg: 'bg-emerald-400',
    },
    {
      id: 'laporan',
      title: isEn ? 'Duty Reports' : 'Laporan Bertugas',
      shortMeta: isEn ? `${dutyReports.length} logs` : `${dutyReports.length} rekod`,
      icon: 'report',
      tileBg: 'bg-gradient-to-br from-rose-500 via-red-600 to-red-700 hover:from-rose-600 hover:to-red-800',
      tabBg: 'bg-rose-400',
    },
    {
      id: 'murid',
      title: isEn ? 'Student Data' : 'Data Murid',
      shortMeta: isEn ? `${activeStudents.length} students` : `${activeStudents.length} murid`,
      icon: 'students',
      tileBg: 'bg-gradient-to-br from-amber-400 via-amber-500 to-orange-600 hover:from-amber-500 hover:to-orange-700',
      tabBg: 'bg-amber-300',
    },
    {
      id: 'yuran',
      title: isEn ? 'MBPK Fees' : 'Yuran MBPK',
      shortMeta: `RM ${formatRm(yuranSummary.jumlah)}`,
      icon: 'wallet',
      tileBg: 'bg-gradient-to-br from-teal-500 via-cyan-600 to-teal-800 hover:from-teal-600 hover:to-cyan-800',
      tabBg: 'bg-teal-300',
    },
    {
      id: 'pembelian_baju',
      title: isEn ? 'Shirt Purchase' : 'Pembelian Baju',
      shortMeta: isEn ? 'Invoice' : 'Invois',
      icon: 'shirt',
      tileBg: 'bg-gradient-to-br from-pink-500 via-rose-600 to-fuchsia-700 hover:from-pink-600 hover:to-fuchsia-800',
      tabBg: 'bg-pink-300',
    },
    {
      id: 'pendaftaran_murid',
      title: isEn ? 'New Registration' : 'Pendaftaran Baharu',
      shortMeta: isEn ? 'New Intake' : 'Murid Baharu',
      icon: 'register',
      tileBg: 'bg-gradient-to-br from-sky-500 via-blue-600 to-cyan-700 hover:from-sky-600 hover:to-cyan-800',
      tabBg: 'bg-sky-300',
    },
    {
      id: 'tetapan',
      title: isEn ? 'Settings & Access' : 'Tetapan & Akses',
      shortMeta: 'TS25',
      icon: 'settings',
      tileBg: 'bg-gradient-to-br from-blue-500 via-indigo-600 to-indigo-800 hover:from-blue-600 hover:to-indigo-900',
      tabBg: 'bg-sky-300',
    },
  ];

  const renderModuleIcon = (
    icon: 'calendar' | 'report' | 'schedule' | 'students' | 'settings' | 'wallet' | 'shirt' | 'register'
  ) => {
    switch (icon) {
      case 'calendar':
        return <CalendarCheck className="w-5 h-5 sm:w-6 sm:h-6" />;
      case 'report':
        return <ClipboardList className="w-5 h-5 sm:w-6 sm:h-6" />;
      case 'schedule':
        return <CalendarDays className="w-5 h-5 sm:w-6 sm:h-6" />;
      case 'students':
        return <Database className="w-5 h-5 sm:w-6 sm:h-6" />;
      case 'wallet':
        return <Wallet className="w-5 h-5 sm:w-6 sm:h-6" />;
      case 'shirt':
        return <Shirt className="w-5 h-5 sm:w-6 sm:h-6" />;
      case 'register':
        return <UserPlus className="w-5 h-5 sm:w-6 sm:h-6" />;
      case 'settings':
        return <Settings className="w-5 h-5 sm:w-6 sm:h-6" />;
    }
  };

  return (
    <div className="space-y-4">
      {/* Compact Hero Banner with Bilingual Switcher */}
      <section className="relative overflow-hidden rounded-2xl sm:rounded-3xl shadow-md min-h-[146px] sm:min-h-[164px] flex items-center bg-[#0E5A36]">
        <img
          src="/assets/aistudio/IMG_20261220_072345_747_48bee713.jpg"
          alt="Barisan Guru PPKI SMK Dato' Wan Mohd Saman"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover object-[center_36%]"
        />
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background:
              'linear-gradient(100deg, rgba(11, 68, 41, 0.94) 0%, rgba(14, 90, 54, 0.82) 55%, rgba(14, 90, 54, 0.42) 100%)',
          }}
          aria-hidden="true"
        />

        <div className="relative z-10 w-full p-4 sm:px-6 sm:py-5 text-white flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1.5 max-w-2xl min-w-0">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-semibold text-amber-200 tracking-wide">
              <span>{isEn ? 'Diligence · Effort · Success' : 'Rajin · Usaha · Jaya'}</span>
              <span className="text-white/40" aria-hidden="true">|</span>
              <span className="text-white/95">{displayWeek}</span>
              <span className="text-white/40" aria-hidden="true">·</span>
              <span className="text-white/90 whitespace-nowrap">
                {formatTarikhPendek(dayDates[0])} – {formatTarikhPendek(dayDates[4])}
              </span>
            </div>

            <h1 className="text-base sm:text-xl lg:text-[22px] font-bold tracking-tight text-white leading-snug">
              {isEn
                ? "e-Student Affairs (HEM) PPKI SMK Dato' Wan Mohd Saman"
                : "e-Hal Ehwal Murid (HEM) PPKI SMK Dato' Wan Mohd Saman"}
            </h1>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => onNavigate('kehadiran')}
                className="inline-flex items-center justify-center gap-1.5 h-8 px-3.5 text-xs font-bold text-slate-950 bg-[#FACC15] hover:bg-[#FDE047] rounded-xl shadow-xs transition-colors whitespace-nowrap shrink-0"
              >
                <CalendarCheck className="w-3.5 h-3.5 shrink-0" />
                {canEdit
                  ? isEn
                    ? 'Mark Attendance'
                    : 'Tanda Kehadiran'
                  : isEn
                  ? 'View Attendance'
                  : 'Lihat Kehadiran'}
              </button>
              <button
                type="button"
                onClick={onExportAttendance}
                className="inline-flex items-center justify-center gap-1.5 h-8 px-3.5 text-xs font-semibold text-white bg-black/25 hover:bg-black/35 border border-white/30 rounded-xl backdrop-blur-sm transition-colors whitespace-nowrap shrink-0"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-amber-200 shrink-0" />
                {isEn ? 'Export Excel' : 'Eksport Excel'}
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0 self-start md:self-center">
            <DieCutCrestSticker type="school" size={48} tilt={0} />
            <DieCutCrestSticker type="ts25" size={44} tilt={0} />
          </div>
        </div>

        <div className="absolute inset-x-0 bottom-0 h-1 bg-[#FACC15] pointer-events-none z-10" />
      </section>

      {/* Empty database guidance */}
      {students.length === 0 && (
        <div className="apple-card rounded-2xl p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <DieCutIconSticker variant="gold" icon="book" size="sm" tilt={0} className="hidden sm:inline-flex shrink-0" />
            <div className="min-w-0">
              <h3 className="text-xs sm:text-sm font-bold text-slate-900">
                {isEn ? 'Student database is currently empty' : 'Pangkalan data murid masih kosong'}
              </h3>
              <p className="text-[11px] sm:text-xs text-slate-600 mt-0.5 max-w-2xl">
                {canEdit
                  ? isEn
                    ? 'Add students for Saujana 1 to Saujana 6 manually or import an Excel file.'
                    : 'Tambah senarai murid bagi kelas Saujana 1 hingga Saujana 6 secara manual atau import fail Excel.'
                  : isEn
                  ? 'No student records available at this moment.'
                  : 'Tiada rekod murid buat masa ini.'}
              </p>
            </div>
          </div>
          {canEdit && (
            <button
              type="button"
              onClick={() => onNavigate('murid')}
              className="inline-flex items-center justify-center gap-1.5 h-8 px-3 text-xs font-semibold text-white bg-[#B45309] hover:bg-[#92400E] rounded-xl transition-colors whitespace-nowrap shrink-0 self-start sm:self-center"
            >
              <Database className="w-3.5 h-3.5 shrink-0" />
              {isEn ? 'Manage Students' : 'Urus Murid'}
            </button>
          )}
        </div>
      )}

      {/* 1. Single Slim Compact Bar: Enrolmen Aktif | Kehadiran | Jumlah Kelas PPKI */}
      <section
        aria-label={isEn ? 'Key Summary' : 'Ringkasan Utama'}
        className="apple-card rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden"
      >
        <div className="grid grid-cols-3 divide-x divide-slate-200/80">
          <div className="px-2.5 sm:px-4 py-2.5 flex items-center justify-between gap-2 min-w-0 bg-amber-50/40">
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-amber-600 text-white flex items-center justify-center shrink-0">
                <Users className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-[10px] sm:text-[11px] font-semibold text-amber-900 truncate">
                  {isEn ? 'Active Enrolment' : 'Enrolmen Aktif'}
                </div>
                <div className="text-[10px] text-slate-500 font-mono tabular-nums truncate hidden sm:block">
                  {isEn ? `M: ${lelakiCount} · F: ${perempuanCount}` : `L: ${lelakiCount} · P: ${perempuanCount}`}
                </div>
              </div>
            </div>
            <div className="text-base sm:text-xl font-bold font-mono tabular-nums text-slate-900 shrink-0">
              {activeStudents.length}
            </div>
          </div>

          <div className="px-2.5 sm:px-4 py-2.5 flex items-center justify-between gap-2 min-w-0 bg-emerald-50/40">
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-[#0E5A36] text-white flex items-center justify-center shrink-0">
                <CalendarCheck className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-[10px] sm:text-[11px] font-semibold text-[#0E5A36] truncate">
                  {isEn ? 'Attendance' : 'Kehadiran'}
                </div>
                <div className="text-[10px] text-slate-500 font-mono tabular-nums truncate hidden sm:block">
                  {weekLabel ? (isEn ? 'Break' : 'Cuti') : `${isEn ? 'W' : 'M'}${minggu} · ${isEn ? 'P' : 'H'}:${weeklyTotals.hadir}`}
                </div>
              </div>
            </div>
            <div className="text-base sm:text-xl font-bold font-mono tabular-nums text-[#0E5A36] shrink-0">
              {weekLabel ? (isEn ? 'BREAK' : 'CUTI') : `${weeklyTotals.peratus.toFixed(1)}%`}
            </div>
          </div>

          <div className="px-2.5 sm:px-4 py-2.5 flex items-center justify-between gap-2 min-w-0 bg-blue-50/40">
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-blue-700 text-white flex items-center justify-center shrink-0">
                <School className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-[10px] sm:text-[11px] font-semibold text-blue-900 truncate">
                  {isEn ? 'PPKI Classes' : 'Kelas PPKI'}
                </div>
                <div className="text-[10px] text-slate-500 truncate hidden sm:block">
                  Saujana 1–6
                </div>
              </div>
            </div>
            <div className="text-base sm:text-xl font-bold font-mono tabular-nums text-blue-900 shrink-0">
              {KELAS_LIST.length}
            </div>
          </div>
        </div>
      </section>

      {/* 2. Folder Modul e-HEM — Compact Colorful Square Tiles (Preserved) */}
      <section className="apple-card rounded-2xl p-3.5 sm:p-4 space-y-3">
        <div className="flex items-baseline justify-between gap-2 px-0.5">
          <h2 className="text-sm sm:text-base font-bold text-slate-900 tracking-tight">
            {isEn ? 'e-HEM Module Folders' : 'Folder Modul e-HEM'}
          </h2>
          <span className="text-[11px] sm:text-xs text-slate-500 whitespace-nowrap">
            {isEn ? '8 quick folders' : '8 folder pantas'}
          </span>
        </div>

        <div className="grid grid-cols-4 sm:grid-cols-8 gap-2 sm:gap-2">
          {moduleCards.map((mod) => (
            <button
              key={mod.id}
              type="button"
              onClick={() => onNavigate(mod.id)}
              className={`group relative w-full aspect-square max-w-[144px] mx-auto rounded-2xl text-white shadow-sm hover:shadow-md hover:-translate-y-0.5 active:scale-[0.98] transition-all flex flex-col items-center justify-center text-center p-2.5 sm:p-3 overflow-hidden ${mod.tileBg}`}
            >
              <span
                className={`absolute top-0 left-0 h-1.5 w-10 rounded-br-lg opacity-80 ${mod.tabBg}`}
                aria-hidden="true"
              />
              <span
                className="absolute -top-6 -right-6 w-16 h-16 rounded-full bg-white/15 pointer-events-none"
                aria-hidden="true"
              />

              <div className="relative w-10 h-10 sm:w-11 sm:h-11 rounded-xl bg-white/20 backdrop-blur-xs flex items-center justify-center shadow-xs group-hover:scale-105 transition-transform">
                {renderModuleIcon(mod.icon)}
              </div>

              <div className="relative mt-2 text-[11px] sm:text-xs font-bold leading-tight tracking-tight line-clamp-2">
                {mod.title}
              </div>

              <div className="relative mt-1 text-[10px] sm:text-[11px] font-mono font-semibold text-white/90 tabular-nums whitespace-nowrap truncate max-w-full">
                {mod.shortMeta}
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* 3. Data Tahunan PPKI (2027 – 2023) — 5 Compact Horizontal Glass Chart Boxes */}
      <AnnualStatsSection
        annualStats={annualStats}
        lang={lang}
        canEdit={canEdit}
        onSaved={onAnnualStatsSaved}
        onToast={onToast}
      />

      <p className="text-[11px] text-slate-400 text-center pt-1">
        {isEn ? 'Special Education Integrated Programme (PPKI)' : SCHOOL_INFO.program} · {SCHOOL_INFO.namaRingkas}
      </p>
    </div>
  );
};
