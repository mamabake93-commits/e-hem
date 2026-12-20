import React from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowUpRight,
  CalendarCheck,
  ClipboardList,
  Database,
  FileSpreadsheet,
  Settings,
  Users,
} from 'lucide-react';
import {
  HARI_PERSEKOLAHAN,
  KELAS_LIST,
  SCHOOL_INFO,
  type AppView,
  type DutyReportRecord,
  type KelasName,
  type StudentRecord,
  type WeeklyAttendanceRecord,
} from '../types';
import { formatTarikhMelayu, formatTarikhPendek } from '../lib/dateUtils';
import { computeAttendanceStats } from '../lib/exportExcel';
import { DieCutCrestSticker, DieCutIconSticker } from './DieCutSticker';

interface DashboardViewProps {
  students: StudentRecord[];
  weekStartDate: string;
  dayDates: string[];
  minggu: number;
  weekLabel?: string;
  attendanceMap: Record<KelasName, WeeklyAttendanceRecord | undefined>;
  dutyReports: DutyReportRecord[];
  canEdit: boolean;
  onNavigate: (view: AppView) => void;
  onExportAttendance: () => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  students,
  dayDates,
  minggu,
  weekLabel,
  attendanceMap,
  dutyReports,
  canEdit,
  onNavigate,
  onExportAttendance,
}) => {
  const displayWeek = weekLabel?.trim() || `Minggu ${minggu}`;
  const activeStudents = React.useMemo(
    () => students.filter((s) => s.statusAktif),
    [students]
  );

  const classBreakdown = React.useMemo(() => {
    return KELAS_LIST.map((kelas) => {
      const clsStudents = activeStudents.filter((s) => s.kelas === kelas);
      const rec = attendanceMap[kelas];
      const stats = computeAttendanceStats(
        clsStudents,
        rec?.entries || {},
        rec?.dayHolidays || [false, false, false, false, false]
      );
      return {
        kelas,
        shortName: kelas.replace('Saujana ', 'S'),
        murid: stats.totalMurid,
        hadir: stats.totalHadir,
        tidakHadir: stats.totalTidakHadir,
        peratus: stats.peratusKehadiran,
        dailyHadir: stats.dailyHadir,
        dailyMarked: stats.dailyMarked,
      };
    });
  }, [activeStudents, attendanceMap]);

  const weeklyTotals = React.useMemo(() => {
    let hadir = 0;
    let tidakHadir = 0;
    let possible = 0;
    const dailyHadir = [0, 0, 0, 0, 0];
    const dailyMarked = [0, 0, 0, 0, 0];

    for (const row of classBreakdown) {
      hadir += row.hadir;
      tidakHadir += row.tidakHadir;
      possible += row.hadir + row.tidakHadir;
      for (let i = 0; i < 5; i++) {
        dailyHadir[i] += row.dailyHadir[i];
        dailyMarked[i] += row.dailyMarked[i];
      }
    }

    const peratus = possible > 0 ? Number(((hadir / possible) * 100).toFixed(1)) : 0;
    return { hadir, tidakHadir, possible, peratus, dailyHadir, dailyMarked };
  }, [classBreakdown]);

  const dailyChartData = React.useMemo(() => {
    return HARI_PERSEKOLAHAN.map((hari, i) => {
      const marked = weeklyTotals.dailyMarked[i];
      const hadir = weeklyTotals.dailyHadir[i];
      const pct = marked > 0 ? Number(((hadir / marked) * 100).toFixed(1)) : 0;
      return {
        hari: `${hari.slice(0, 3)} ${formatTarikhPendek(dayDates[i])}`,
        hadir,
        peratus: pct,
      };
    });
  }, [dayDates, weeklyTotals]);

  const lelakiCount = activeStudents.filter((s) => s.jantina === 'L').length;
  const perempuanCount = activeStudents.filter((s) => s.jantina === 'P').length;
  const recentReports = dutyReports.slice(0, 5);

  const moduleCards: {
    id: AppView;
    title: string;
    subtitle: string;
    meta: string;
    variant: 'green' | 'red' | 'gold' | 'blue';
    icon: 'calendar' | 'report' | 'students' | 'settings';
    cardBg: string;
    titleColor: string;
    tilt: number;
  }[] = [
    {
      id: 'kehadiran',
      title: 'Kehadiran Mingguan',
      subtitle: 'Ahad–Khamis · Cetakan 2 kelas/MS',
      meta: `${weeklyTotals.peratus.toFixed(1)}% minggu ini`,
      variant: 'green',
      icon: 'calendar',
      cardBg: 'bg-gradient-to-br from-emerald-50/90 to-white border-emerald-200/70',
      titleColor: 'text-emerald-950',
      tilt: -3,
    },
    {
      id: 'laporan',
      title: 'Laporan Guru Bertugas',
      subtitle: 'Harian & mingguan · Ruang tandatangan',
      meta: `${dutyReports.length} laporan disimpan`,
      variant: 'red',
      icon: 'report',
      cardBg: 'bg-gradient-to-br from-red-50/90 to-white border-red-200/70',
      titleColor: 'text-red-950',
      tilt: 2.5,
    },
    {
      id: 'murid',
      title: 'Data Murid',
      subtitle: 'Saujana 1–6 · Import & eksport Excel',
      meta: `${activeStudents.length} murid aktif`,
      variant: 'gold',
      icon: 'students',
      cardBg: 'bg-gradient-to-br from-amber-50/95 to-white border-amber-200/80',
      titleColor: 'text-amber-950',
      tilt: -2,
    },
    {
      id: 'tetapan',
      title: 'Tetapan & Akses',
      subtitle: 'Peranan Viewer/Editor & lencana rasmi',
      meta: 'Program TS25',
      variant: 'blue',
      icon: 'settings',
      cardBg: 'bg-gradient-to-br from-blue-50/90 to-white border-blue-200/70',
      titleColor: 'text-blue-950',
      tilt: 3,
    },
  ];

  return (
    <div className="space-y-6">
      {/* SMKDWMS Compact Hero Banner with Official School Photo as Background */}
      <section className="relative overflow-hidden rounded-3xl apple-card border-0 shadow-lg min-h-[210px] sm:min-h-[235px] flex items-center">
        {/* Background Photo */}
        <img
          src="/assets/aistudio/IMG_20261220_072345_747_48bee713.jpg"
          alt="Barisan Guru PPKI SMK Dato' Wan Mohd Saman"
          className="absolute inset-0 w-full h-full object-cover object-[center_36%]"
        />

        {/* Balanced Emerald Gradient Overlay for crisp text readability while keeping photo visible */}
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background:
              'linear-gradient(105deg, rgba(11, 68, 41, 0.90) 0%, rgba(14, 90, 54, 0.78) 48%, rgba(14, 90, 54, 0.36) 100%)',
          }}
          aria-hidden="true"
        />

        {/* Content */}
        <div className="relative z-10 w-full p-5 sm:p-6 lg:px-8 lg:py-6 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-2 max-w-2xl">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-semibold text-amber-200 tracking-wide">
              <span>RAJIN · USAHA · JAYA</span>
              <span className="text-white/40" aria-hidden="true">|</span>
              <span className="text-white/95">{displayWeek}</span>
              <span className="text-white/40" aria-hidden="true">·</span>
              <span className="text-white/90">
                {formatTarikhMelayu(dayDates[0])} – {formatTarikhMelayu(dayDates[4])}
              </span>
            </div>

            <h1 className="text-xl sm:text-2xl lg:text-[27px] font-bold tracking-tight text-white leading-tight drop-shadow-xs [text-wrap:balance]">
              e-Hal Ehwal Murid (HEM) PPKI SMK Dato&apos; Wan Mohd Saman
            </h1>

            <p className="text-xs sm:text-[13px] text-white/90 leading-snug max-w-xl">
              {SCHOOL_INFO.program} · Sistem bersepadu kehadiran mingguan, laporan guru bertugas & data murid.
            </p>

            <div className="flex flex-wrap items-center gap-2 pt-1.5">
              <button
                type="button"
                onClick={() => onNavigate('kehadiran')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[38px] text-xs sm:text-sm font-bold text-slate-950 bg-[#FACC15] hover:bg-[#FDE047] rounded-xl shadow-sm transition-colors whitespace-nowrap shrink-0"
              >
                <CalendarCheck className="w-4 h-4" />
                {canEdit ? 'Tanda Kehadiran' : 'Lihat Kehadiran'}
              </button>
              <button
                type="button"
                onClick={onExportAttendance}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[38px] text-xs sm:text-sm font-semibold text-white bg-black/25 hover:bg-black/35 border border-white/30 rounded-xl backdrop-blur-sm transition-colors whitespace-nowrap shrink-0"
              >
                <FileSpreadsheet className="w-4 h-4 text-amber-200" />
                Eksport Excel
              </button>
            </div>
          </div>

          {/* Official School Crest & TS25 Half-Peeled Die-Cut Stickers */}
          <div className="flex items-center gap-3 shrink-0">
            <DieCutCrestSticker type="school" size={58} tilt={-4} />
            <DieCutCrestSticker type="ts25" size={54} tilt={4} />
          </div>
        </div>

        {/* Thin gold school banner accent stripe along bottom edge */}
        <div className="absolute inset-x-0 bottom-0 h-1.5 bg-[#FACC15] pointer-events-none z-10" />
      </section>

      {/* Empty guidance */}
      {students.length === 0 && (
        <div className="apple-card rounded-3xl p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start gap-4">
            <DieCutIconSticker variant="gold" icon="book" size="sm" tilt={-3} className="hidden sm:inline-flex" />
            <div>
              <h3 className="text-base font-bold text-slate-900">
                Pangkalan data murid masih kosong
              </h3>
              <p className="text-sm text-slate-600 mt-1 max-w-2xl">
                {canEdit
                  ? 'Tambah senarai murid bagi kelas Saujana 1 hingga Saujana 6 secara manual atau import fail Excel untuk mula merekod kehadiran.'
                  : 'Tiada rekod murid buat masa ini. Log masuk sebagai Editor atau Admin untuk menambah dan mengurus data murid sebenar.'}
              </p>
            </div>
          </div>
          {canEdit && (
            <button
              type="button"
              onClick={() => onNavigate('murid')}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[42px] text-sm font-semibold text-white bg-[#B45309] hover:bg-[#92400E] rounded-2xl transition-colors whitespace-nowrap shrink-0"
            >
              <Database className="w-4 h-4" />
              Urus Murid
            </button>
          )}
        </div>
      )}

      {/* Distinct Color Module Quick-Access Cards with Die-Cut Stickers */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {moduleCards.map((mod) => (
          <button
            key={mod.id}
            type="button"
            onClick={() => onNavigate(mod.id)}
            className={`apple-card-hover text-left rounded-3xl border p-5 flex flex-col justify-between gap-4 shadow-xs ${mod.cardBg}`}
          >
            <div className="flex items-start justify-between gap-3">
              <DieCutIconSticker variant={mod.variant} icon={mod.icon} size="md" tilt={mod.tilt} />
              <ArrowUpRight className={`w-4 h-4 opacity-50 shrink-0 ${mod.titleColor}`} />
            </div>
            <div>
              <div className={`text-base font-bold tracking-tight ${mod.titleColor}`}>
                {mod.title}
              </div>
              <div className="text-xs text-slate-600 mt-1">{mod.subtitle}</div>
              <div className={`text-xs font-mono font-semibold tabular-nums mt-2.5 ${mod.titleColor}`}>
                {mod.meta}
              </div>
            </div>
          </button>
        ))}
      </div>

      {/* Crest-Matched KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="apple-card rounded-3xl p-5">
          <div className="text-xs font-semibold text-amber-800">Enrolmen Aktif</div>
          <div className="mt-2 flex items-baseline justify-between gap-2">
            <span className="text-3xl font-bold text-slate-900 font-mono tabular-nums">
              {activeStudents.length}
            </span>
            <Users className="w-4 h-4 text-amber-600" />
          </div>
          <p className="mt-2 text-xs text-slate-600 tabular-nums">
            L: {lelakiCount} · P: {perempuanCount}
          </p>
        </div>

        <div className="apple-card rounded-3xl p-5">
          <div className="text-xs font-semibold text-[#0E5A36] truncate">
            {weekLabel ? weekLabel : `Kehadiran M${minggu}`}
          </div>
          <div className="mt-2 flex items-baseline justify-between gap-2">
            <span className="text-3xl font-bold text-[#0E5A36] font-mono tabular-nums">
              {weekLabel ? 'CUTI' : `${weeklyTotals.peratus.toFixed(1)}%`}
            </span>
            <CalendarCheck className="w-4 h-4 text-emerald-700" />
          </div>
          <p className="mt-2 text-xs text-slate-600 tabular-nums">
            {weekLabel
              ? 'Pengisian minggu ini dibekukan'
              : `Hadir: ${weeklyTotals.hadir} · TH: ${weeklyTotals.tidakHadir}`}
          </p>
        </div>

        <div className="apple-card rounded-3xl p-5">
          <div className="text-xs font-semibold text-blue-800">Kelas PPKI</div>
          <div className="mt-2 flex items-baseline justify-between gap-2">
            <span className="text-3xl font-bold text-blue-900 font-mono tabular-nums">6</span>
            <Settings className="w-4 h-4 text-blue-600" />
          </div>
          <p className="mt-2 text-xs text-slate-600">
            Saujana 1–6 (2 kelas/MS)
          </p>
        </div>

        <div className="apple-card rounded-3xl p-5">
          <div className="text-xs font-semibold text-red-800">Laporan Bertugas</div>
          <div className="mt-2 flex items-baseline justify-between gap-2">
            <span className="text-3xl font-bold text-red-900 font-mono tabular-nums">
              {dutyReports.length}
            </span>
            <ClipboardList className="w-4 h-4 text-red-600" />
          </div>
          <p className="mt-2 text-xs text-slate-600 tabular-nums">
            Sah: {dutyReports.filter((r) => r.status === 'disahkan').length} · Draf:{' '}
            {dutyReports.filter((r) => r.status === 'draf').length}
          </p>
        </div>
      </div>

      {/* Charts — Crest Colors (Hijau Zamrud & Kuning Emas) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
        <div className="apple-card rounded-3xl p-5 sm:p-6 flex flex-col">
          <div className="mb-4">
            <h3 className="text-sm font-bold text-slate-900">
              Peratus Kehadiran Mengikut Kelas (Minggu {minggu})
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Perbandingan Saujana 1 hingga Saujana 6
            </p>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={classBreakdown} margin={{ top: 8, right: 12, left: -12, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="shortName" tick={{ fill: '#475569', fontSize: 12 }} axisLine={{ stroke: '#cbd5e1' }} />
                <YAxis domain={[0, 100]} tick={{ fill: '#475569', fontSize: 12 }} axisLine={{ stroke: '#cbd5e1' }} unit="%" />
                <Tooltip
                  formatter={(value: unknown) => [`${value}%`, 'Kehadiran']}
                  labelFormatter={(label) => `Kelas ${String(label).replace('S', 'Saujana ')}`}
                  contentStyle={{ borderRadius: 14, border: '1px solid #e2e8f0', fontSize: 12 }}
                />
                <Bar dataKey="peratus" fill="#0E5A36" radius={[8, 8, 0, 0]} maxBarSize={42} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="apple-card rounded-3xl p-5 sm:p-6 flex flex-col">
          <div className="mb-4">
            <h3 className="text-sm font-bold text-slate-900">
              Bilangan Murid Hadir Harian (Ahad–Khamis)
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Jumlah keseluruhan hadir merentas 6 kelas setiap hari persekolahan
            </p>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={dailyChartData} margin={{ top: 8, right: 12, left: -12, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="hari" tick={{ fill: '#475569', fontSize: 11 }} axisLine={{ stroke: '#cbd5e1' }} />
                <YAxis allowDecimals={false} tick={{ fill: '#475569', fontSize: 12 }} axisLine={{ stroke: '#cbd5e1' }} />
                <Tooltip
                  formatter={(value: unknown) => [`${value} murid`, 'Hadir']}
                  contentStyle={{ borderRadius: 14, border: '1px solid #e2e8f0', fontSize: 12 }}
                />
                <Bar dataKey="hadir" fill="#D97706" radius={[8, 8, 0, 0]} maxBarSize={42} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Rumusan Kelas + Laporan Terkini */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 apple-card rounded-3xl overflow-hidden">
          <div className="px-5 py-4 border-b border-black/[0.06] flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900">
              Rumusan Kehadiran Kelas (Minggu {minggu})
            </h3>
            <button
              type="button"
              onClick={() => onNavigate('kehadiran')}
              className="text-xs font-semibold text-[#0E5A36] hover:underline whitespace-nowrap shrink-0"
            >
              Lihat Rekod Penuh
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-emerald-50/60 text-xs text-emerald-950 border-b border-black/[0.06]">
                <tr>
                  <th className="py-2.5 px-4 text-left font-semibold">Kelas</th>
                  <th className="py-2.5 px-3 text-right font-semibold">Murid</th>
                  <th className="py-2.5 px-3 text-right font-semibold">Hadir</th>
                  <th className="py-2.5 px-3 text-right font-semibold">T. Hadir</th>
                  <th className="py-2.5 px-4 text-right font-semibold">Peratus</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black/[0.04]">
                {classBreakdown.map((row) => (
                  <tr key={row.kelas} className="hover:bg-black/[0.02]">
                    <td className="py-2.5 px-4 font-medium text-slate-900">{row.kelas}</td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700">
                      {row.murid}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-emerald-700 font-medium">
                      {row.hadir}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-red-700 font-medium">
                      {row.tidakHadir}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold text-slate-900">
                      {row.peratus.toFixed(1)}%
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot className="bg-amber-50/70 border-t border-black/[0.06] font-bold text-slate-900">
                <tr>
                  <td className="py-2.5 px-4">Jumlah Keseluruhan</td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                    {activeStudents.length}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-emerald-800">
                    {weeklyTotals.hadir}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-red-800">
                    {weeklyTotals.tidakHadir}
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums text-[#0E5A36]">
                    {weeklyTotals.peratus.toFixed(1)}%
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>

        <div className="lg:col-span-5 apple-card rounded-3xl overflow-hidden">
          <div className="px-5 py-4 border-b border-black/[0.06] flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900">
              Laporan Guru Bertugas Terkini
            </h3>
            <button
              type="button"
              onClick={() => onNavigate('laporan')}
              className="text-xs font-semibold text-red-800 hover:underline whitespace-nowrap shrink-0"
            >
              Buka Laporan
            </button>
          </div>
          {recentReports.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              Belum ada laporan guru bertugas disimpan.
            </div>
          ) : (
            <div className="divide-y divide-black/[0.04]">
              {recentReports.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => onNavigate('laporan')}
                  className="w-full text-left px-5 py-3.5 hover:bg-red-50/40 transition-colors flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-slate-900 truncate">
                      {r.hari}, {formatTarikhMelayu(r.tarikh)}
                    </div>
                    <div className="text-xs text-slate-500 truncate mt-0.5">
                      {r.guruBertugas1 || 'Guru belum dinyatakan'}
                      <span className="mx-1.5 text-slate-300" aria-hidden="true">·</span>
                      Disiplin: {r.tahapDisiplin || '-'}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-sm font-mono font-bold tabular-nums text-red-800">
                      {r.peratusKehadiranPelajar.toFixed(1)}%
                    </div>
                    <div className="text-xs text-slate-500">
                      {r.status === 'disahkan' ? 'Disahkan' : 'Draf'}
                    </div>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
