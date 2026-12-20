import React from 'react';
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  FileSpreadsheet,
  Folder,
  FolderOpen,
  Lock,
  Plus,
  Printer,
  RefreshCw,
  Save,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  HARI_PERSEKOLAHAN,
  KELAS_LIST,
  MAX_LENGTHS,
  TAHAP_OPTIONS,
  type DutyReportRecord,
  type HariPersekolahan,
  type KelasName,
  type SchoolSettingsRecord,
  type StaffMemberRecord,
  type StudentRecord,
  type TahapRating,
  type WeeklyAttendanceRecord,
} from '../types';
import {
  addDaysToDateStr,
  formatTarikhMelayu,
  formatTarikhPendek,
  getDefaultSchoolDateStr,
  getHariFromDateStr,
  getSchoolWeekNumber,
  getWeekStartSunday,
  makeDutyReportDocId,
  parseDateStr,
} from '../lib/dateUtils';
import {
  computeDailyAttendanceFromWeekDocs,
  deleteDutyReport,
  fetchAttendanceForWeek,
  saveDutyReport,
} from '../lib/dataService';
import { exportDutyReportsExcel } from '../lib/exportExcel';
import { OfficialLetterhead } from './OfficialLetterhead';
import { DieCutIconSticker } from './DieCutSticker';

interface DutyReportViewProps {
  reports: DutyReportRecord[];
  students: StudentRecord[];
  staff: StaffMemberRecord[];
  settings: SchoolSettingsRecord | null;
  attendanceMap: Record<KelasName, WeeklyAttendanceRecord | undefined>;
  weekStartDate: string;
  minggu: number;
  isAdmin: boolean;
  canEdit: boolean;
  onRefresh: () => Promise<void>;
  onToast: (msg: string, tone?: 'success' | 'error') => void;
}

type FormData = Omit<DutyReportRecord, 'id' | 'schoolCode' | 'ownerId' | 'createdAt' | 'updatedAt'>;

function buildDefaultForm(
  tarikh: string,
  settings: SchoolSettingsRecord | null,
  studentCount: number
): FormData {
  return {
    tarikh,
    hari: getHariFromDateStr(tarikh),
    minggu: getSchoolWeekNumber(tarikh),
    guruBertugas1: '',
    guruBertugas2: '',
    ppmBertugas: '',
    guruTidakHadir: '',
    ppmTidakHadir: '',
    jumlahKehadiranGuru: settings?.jumlahGuruDefault ?? 10,
    jumlahPenuhGuru: settings?.jumlahGuruDefault ?? 10,
    jumlahKehadiranPpm: settings?.jumlahPpmDefault ?? 4,
    jumlahPenuhPpm: settings?.jumlahPpmDefault ?? 4,
    jumlahPenuhPelajar: studentCount,
    jumlahKedatanganHariIni: 0,
    jumlahPelajarTidakHadir: studentCount,
    peratusKehadiranPelajar: 0,
    ulasanDisiplin: '',
    tahapDisiplin: '',
    ulasanKebersihan: '',
    tahapKebersihan: '',
    halHalLain: '',
    disediakanOleh: '',
    disemakOleh: settings?.namaPkPpki || '',
    status: 'draf',
  };
}

export const DutyReportView: React.FC<DutyReportViewProps> = ({
  reports,
  students,
  staff,
  settings,
  attendanceMap,
  weekStartDate,
  minggu,
  isAdmin,
  canEdit,
  onRefresh,
  onToast,
}) => {
  const activeStudents = React.useMemo(
    () => students.filter((s) => s.statusAktif),
    [students]
  );
  const activeStudentCount = activeStudents.length;

  const currentWeekDocs = React.useMemo(
    () =>
      KELAS_LIST.map((k) => attendanceMap[k]).filter(
        (d): d is WeeklyAttendanceRecord => Boolean(d)
      ),
    [attendanceMap]
  );

  const [selectedDate, setSelectedDate] = React.useState<string>(() => getDefaultSchoolDateStr());
  const [form, setForm] = React.useState<FormData>(() =>
    buildDefaultForm(getDefaultSchoolDateStr(), settings, activeStudentCount)
  );
  const [saving, setSaving] = React.useState(false);
  const [togglingId, setTogglingId] = React.useState<string | null>(null);
  const [syncing, setSyncing] = React.useState(false);
  const [viewMode, setViewMode] = React.useState<'form' | 'print'>('form');

  // 3-level Folder Workflow: Minggu 1–43 folders -> Ahad–Khamis list -> Full-width form/print
  const clampedCurrentMinggu = Math.max(1, Math.min(43, minggu));
  const [screen, setScreen] = React.useState<'folders' | 'week' | 'form'>('folders');
  const [openWeek, setOpenWeek] = React.useState<number>(() => clampedCurrentMinggu);
  const [folderSearch, setFolderSearch] = React.useState('');
  const pendingSlotRef = React.useRef<{ minggu: number; hari: HariPersekolahan; tarikh: string } | null>(null);

  const guruList = React.useMemo(() => staff.filter((s) => s.jawatan === 'Guru'), [staff]);
  const ppmList = React.useMemo(() => staff.filter((s) => s.jawatan === 'PPM'), [staff]);

  const selectedDateMatchesActiveWeek = React.useMemo(() => {
    if (!selectedDate) return false;
    return getWeekStartSunday(parseDateStr(selectedDate)) === weekStartDate;
  }, [selectedDate, weekStartDate]);

  const liveAttendanceSummary = React.useMemo(() => {
    if (!selectedDateMatchesActiveWeek || currentWeekDocs.length === 0) return null;
    return computeDailyAttendanceFromWeekDocs(selectedDate, currentWeekDocs, activeStudents);
  }, [selectedDateMatchesActiveWeek, selectedDate, currentWeekDocs, activeStudents]);

  // Organize saved reports into Minggu 1–43 folders keyed by week -> hari
  const reportsByWeekAndDay = React.useMemo(() => {
    const map: Record<number, Partial<Record<HariPersekolahan, DutyReportRecord>>> = {};
    for (let w = 1; w <= 43; w++) {
      map[w] = {};
    }
    for (const r of reports) {
      if (r.minggu >= 1 && r.minggu <= 43 && HARI_PERSEKOLAHAN.includes(r.hari)) {
        if (!map[r.minggu][r.hari]) {
          map[r.minggu][r.hari] = r;
        }
      }
    }
    return map;
  }, [reports]);

  const weeksWithReports = React.useMemo(() => {
    let count = 0;
    for (let w = 1; w <= 43; w++) {
      const hasAny = HARI_PERSEKOLAHAN.some((h) => Boolean(reportsByWeekAndDay[w]?.[h]));
      if (hasAny) count++;
    }
    return count;
  }, [reportsByWeekAndDay]);

  const visibleWeeks = React.useMemo(() => {
    const q = folderSearch.trim().toLowerCase();
    const list: number[] = [];
    for (let w = 1; w <= 43; w++) {
      if (!q) {
        list.push(w);
        continue;
      }
      const matchesWeek = `minggu ${w}`.includes(q) || `m${w}`.includes(q) || String(w) === q;
      const matchesTeacher = HARI_PERSEKOLAHAN.some((h) => {
        const rep = reportsByWeekAndDay[w]?.[h];
        if (!rep) return false;
        return (
          rep.guruBertugas1.toLowerCase().includes(q) ||
          rep.guruBertugas2.toLowerCase().includes(q) ||
          rep.tarikh.includes(q)
        );
      });
      if (matchesWeek || matchesTeacher) {
        list.push(w);
      }
    }
    return list;
  }, [folderSearch, reportsByWeekAndDay]);

  const getSuggestedDateForSlot = React.useCallback(
    (weekNum: number, hari: HariPersekolahan): string => {
      const dayIdx = HARI_PERSEKOLAHAN.indexOf(hari);
      if (dayIdx < 0) return getDefaultSchoolDateStr();

      const existingInWeek = HARI_PERSEKOLAHAN.map((h) => reportsByWeekAndDay[weekNum]?.[h]).find(
        (r): r is DutyReportRecord => Boolean(r)
      );
      if (existingInWeek) {
        const sunday = getWeekStartSunday(parseDateStr(existingInWeek.tarikh));
        return addDaysToDateStr(sunday, dayIdx);
      }

      const weekOffsetDays = (weekNum - minggu) * 7;
      return addDaysToDateStr(weekStartDate, weekOffsetDays + dayIdx);
    },
    [reportsByWeekAndDay, minggu, weekStartDate]
  );

  const handleOpenWeek = (weekNum: number) => {
    setOpenWeek(Math.max(1, Math.min(43, weekNum)));
    setScreen('week');
  };

  const handleOpenFolderDay = (
    weekNum: number,
    hari: HariPersekolahan,
    initialMode: 'form' | 'print' = 'form',
    triggerPrint = false
  ) => {
    const clampedWeek = Math.max(1, Math.min(43, weekNum));
    const existing = reportsByWeekAndDay[clampedWeek]?.[hari];
    setOpenWeek(clampedWeek);
    setViewMode(initialMode);
    setScreen('form');
    if (existing) {
      pendingSlotRef.current = null;
      setSelectedDate(existing.tarikh);
    } else {
      const suggestedDate = getSuggestedDateForSlot(clampedWeek, hari);
      pendingSlotRef.current = { minggu: clampedWeek, hari, tarikh: suggestedDate };
      setSelectedDate(suggestedDate);
    }
    if (triggerPrint) {
      setTimeout(() => window.print(), 220);
    }
  };

  // Load report when selectedDate changes (auto-sync new drafts from active week attendance)
  React.useEffect(() => {
    const existing = reports.find((r) => r.tarikh === selectedDate);
    if (existing) {
      setForm({
        tarikh: existing.tarikh,
        hari: existing.hari,
        minggu: existing.minggu,
        guruBertugas1: existing.guruBertugas1,
        guruBertugas2: existing.guruBertugas2,
        ppmBertugas: existing.ppmBertugas,
        guruTidakHadir: existing.guruTidakHadir,
        ppmTidakHadir: existing.ppmTidakHadir,
        jumlahKehadiranGuru: existing.jumlahKehadiranGuru,
        jumlahPenuhGuru: existing.jumlahPenuhGuru,
        jumlahKehadiranPpm: existing.jumlahKehadiranPpm,
        jumlahPenuhPpm: existing.jumlahPenuhPpm,
        jumlahPenuhPelajar: existing.jumlahPenuhPelajar,
        jumlahKedatanganHariIni: existing.jumlahKedatanganHariIni,
        jumlahPelajarTidakHadir: existing.jumlahPelajarTidakHadir,
        peratusKehadiranPelajar: existing.peratusKehadiranPelajar,
        ulasanDisiplin: existing.ulasanDisiplin,
        tahapDisiplin: existing.tahapDisiplin,
        ulasanKebersihan: existing.ulasanKebersihan,
        tahapKebersihan: existing.tahapKebersihan,
        halHalLain: existing.halHalLain,
        disediakanOleh: existing.disediakanOleh,
        disemakOleh: existing.disemakOleh,
        status: existing.status,
      });
    } else {
      const next = buildDefaultForm(selectedDate, settings, activeStudentCount);
      const pending = pendingSlotRef.current;
      if (pending && pending.tarikh === selectedDate) {
        next.minggu = pending.minggu;
        next.hari = pending.hari;
      } else if (selectedDateMatchesActiveWeek) {
        next.minggu = minggu;
      }
      if (
        selectedDateMatchesActiveWeek &&
        liveAttendanceSummary &&
        liveAttendanceSummary.hasMarks &&
        !liveAttendanceSummary.isHolidayAll
      ) {
        next.jumlahPenuhPelajar = liveAttendanceSummary.penuh;
        next.jumlahKedatanganHariIni = liveAttendanceSummary.hadir;
        next.jumlahPelajarTidakHadir = liveAttendanceSummary.tidakHadir;
        next.peratusKehadiranPelajar = liveAttendanceSummary.peratus;
      }
      setForm(next);
    }
  }, [
    selectedDate,
    reports,
    settings,
    activeStudentCount,
    selectedDateMatchesActiveWeek,
    minggu,
    liveAttendanceSummary,
  ]);

  const existingRecord = reports.find((r) => r.tarikh === selectedDate);
  const isLocked = !canEdit;

  const isOutOfSync = React.useMemo(() => {
    if (!liveAttendanceSummary || isLocked) return false;
    if (liveAttendanceSummary.isWeekend || liveAttendanceSummary.isHolidayAll) return false;
    const expectedMinggu = selectedDateMatchesActiveWeek
      ? minggu
      : liveAttendanceSummary.minggu ?? form.minggu;
    if (form.minggu !== expectedMinggu) return true;
    if (!liveAttendanceSummary.hasMarks) return false;
    return (
      form.jumlahPenuhPelajar !== liveAttendanceSummary.penuh ||
      form.jumlahKedatanganHariIni !== liveAttendanceSummary.hadir ||
      form.jumlahPelajarTidakHadir !== liveAttendanceSummary.tidakHadir ||
      Math.abs(form.peratusKehadiranPelajar - liveAttendanceSummary.peratus) > 0.05
    );
  }, [liveAttendanceSummary, isLocked, selectedDateMatchesActiveWeek, minggu, form]);

  const updateStudentNumbers = (penuh: number, hadir: number) => {
    const cleanPenuh = Math.max(0, Math.min(300, Math.round(penuh || 0)));
    const cleanHadir = Math.max(0, Math.min(cleanPenuh, Math.round(hadir || 0)));
    const tidakHadir = Math.max(0, cleanPenuh - cleanHadir);
    const pct = cleanPenuh > 0 ? Number(((cleanHadir / cleanPenuh) * 100).toFixed(1)) : 0;
    setForm((prev) => ({
      ...prev,
      jumlahPenuhPelajar: cleanPenuh,
      jumlahKedatanganHariIni: cleanHadir,
      jumlahPelajarTidakHadir: tidakHadir,
      peratusKehadiranPelajar: pct,
    }));
  };

  const handleSyncFromAttendance = async () => {
    setSyncing(true);
    try {
      const sunday = getWeekStartSunday(parseDateStr(form.tarikh));
      const weekDocs =
        sunday === weekStartDate && currentWeekDocs.length > 0
          ? currentWeekDocs
          : await fetchAttendanceForWeek(sunday);

      const summary = computeDailyAttendanceFromWeekDocs(
        form.tarikh,
        weekDocs,
        activeStudents
      );

      if (summary.isWeekend) {
        onToast('Tarikh dipilih bukan hari persekolahan (Ahad–Khamis).', 'error');
        return;
      }

      const syncedMinggu =
        sunday === weekStartDate ? minggu : summary.minggu ?? form.minggu;

      if (!summary.hasRecords) {
        setForm((prev) => ({
          ...prev,
          minggu: syncedMinggu,
          jumlahPenuhPelajar: summary.penuh,
        }));
        onToast(
          `Tiada rekod kehadiran disimpan lagi bagi minggu ${formatTarikhMelayu(sunday)}.`,
          'error'
        );
        return;
      }

      if (summary.isHolidayAll) {
        setForm((prev) => ({ ...prev, minggu: syncedMinggu }));
        onToast('Tarikh ini ditanda sebagai CUTI dalam Rekod Kehadiran Mingguan.');
        return;
      }

      if (!summary.hasMarks) {
        setForm((prev) => ({
          ...prev,
          minggu: syncedMinggu,
          jumlahPenuhPelajar: summary.penuh,
        }));
        onToast(
          `Minggu ${syncedMinggu} diselaraskan. Tiada tanda kehadiran diisi lagi bagi tarikh ${formatTarikhMelayu(form.tarikh)}.`
        );
        return;
      }

      setForm((prev) => ({
        ...prev,
        minggu: syncedMinggu,
        jumlahPenuhPelajar: summary.penuh,
        jumlahKedatanganHariIni: summary.hadir,
        jumlahPelajarTidakHadir: summary.tidakHadir,
        peratusKehadiranPelajar: summary.peratus,
      }));
      onToast(
        `Berjaya diselaraskan (Minggu ${syncedMinggu}): ${summary.hadir}/${summary.penuh} hadir (${summary.peratus.toFixed(1)}%).`
      );
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal menyegerakkan kehadiran.', 'error');
    } finally {
      setSyncing(false);
    }
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await saveDutyReport({
        ...form,
        status: form.status,
      });
      await onRefresh();
      onToast('Laporan guru bertugas berjaya disimpan.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal menyimpan laporan.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleReviewed = async (rep: DutyReportRecord) => {
    if (!canEdit) return;
    const nextStatus: 'draf' | 'disahkan' = rep.status === 'disahkan' ? 'draf' : 'disahkan';
    setTogglingId(rep.id);
    try {
      await saveDutyReport({
        tarikh: rep.tarikh,
        hari: rep.hari,
        minggu: rep.minggu,
        guruBertugas1: rep.guruBertugas1,
        guruBertugas2: rep.guruBertugas2,
        ppmBertugas: rep.ppmBertugas,
        guruTidakHadir: rep.guruTidakHadir,
        ppmTidakHadir: rep.ppmTidakHadir,
        jumlahKehadiranGuru: rep.jumlahKehadiranGuru,
        jumlahPenuhGuru: rep.jumlahPenuhGuru,
        jumlahKehadiranPpm: rep.jumlahKehadiranPpm,
        jumlahPenuhPpm: rep.jumlahPenuhPpm,
        jumlahPenuhPelajar: rep.jumlahPenuhPelajar,
        jumlahKedatanganHariIni: rep.jumlahKedatanganHariIni,
        jumlahPelajarTidakHadir: rep.jumlahPelajarTidakHadir,
        peratusKehadiranPelajar: rep.peratusKehadiranPelajar,
        ulasanDisiplin: rep.ulasanDisiplin,
        tahapDisiplin: rep.tahapDisiplin,
        ulasanKebersihan: rep.ulasanKebersihan,
        tahapKebersihan: rep.tahapKebersihan,
        halHalLain: rep.halHalLain,
        disediakanOleh: rep.disediakanOleh,
        disemakOleh: rep.disemakOleh,
        status: nextStatus,
      });
      if (rep.tarikh === selectedDate) {
        setForm((prev) => ({ ...prev, status: nextStatus }));
      }
      await onRefresh();
      onToast(
        nextStatus === 'disahkan'
          ? 'Laporan ditandakan telah disemak / dihantar.'
          : 'Tanda semakan laporan telah dibatalkan.'
      );
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal mengemaskini status semakan.', 'error');
    } finally {
      setTogglingId(null);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await deleteDutyReport(id);
      await onRefresh();
      onToast('Laporan telah dipadam.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal memadam laporan.', 'error');
    }
  };

  const handlePrint = () => {
    setScreen('form');
    setViewMode('print');
    setTimeout(() => window.print(), 150);
  };

  const renderTickBoxes = (
    selected: TahapRating,
    onSelect: (val: TahapRating) => void,
    disabled: boolean,
    printMode = false
  ) => (
    <div className="flex flex-wrap items-center gap-4">
      {TAHAP_OPTIONS.map((opt) => {
        const checked = selected === opt;
        if (printMode) {
          return (
            <span key={opt} className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-900">
              <span className="inline-flex items-center justify-center w-4 h-4 border border-slate-900 text-[11px] font-bold">
                {checked ? '✓' : ''}
              </span>
              {opt}
            </span>
          );
        }
        return (
          <button
            key={opt}
            type="button"
            disabled={disabled}
            onClick={() => onSelect(checked ? '' : opt)}
            className={`min-h-[38px] inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl border text-xs font-semibold transition-all active:scale-95 disabled:opacity-60 ${
              checked
                ? 'bg-[#991B1B] text-white border-[#991B1B] shadow-sm'
                : 'bg-white text-slate-700 border-slate-200 hover:bg-red-50/70 hover:border-red-200'
            }`}
          >
            <span
              className={`w-3.5 h-3.5 rounded-sm border flex items-center justify-center text-[10px] font-bold ${
                checked ? 'border-white bg-white text-[#991B1B]' : 'border-slate-400'
              }`}
            >
              {checked ? '✓' : ''}
            </span>
            {opt}
          </button>
        );
      })}
    </div>
  );

  const renderOfficialPrintSheet = () => (
    <div className="print-sheet bg-white border border-slate-300 shadow-sm mx-auto max-w-[210mm] p-6 text-slate-950">
      <OfficialLetterhead title="LAPORAN GURU BERTUGAS MINGGUAN" />

      {/* Section 1: Maklumat Guru & PPM Bertugas */}
      <table className="w-full border border-slate-900 text-[11px] leading-snug">
        <tbody>
          <tr>
            <td className="border border-slate-900 bg-slate-100 px-2.5 py-1.5 font-bold w-1/4">
              Hari
            </td>
            <td className="border border-slate-900 px-2.5 py-1.5 w-1/4 font-medium">
              {form.hari}
            </td>
            <td className="border border-slate-900 bg-slate-100 px-2.5 py-1.5 font-bold w-1/4">
              Tarikh
            </td>
            <td className="border border-slate-900 px-2.5 py-1.5 w-1/4 font-medium font-mono tabular-nums">
              {formatTarikhMelayu(form.tarikh)} (M{form.minggu})
            </td>
          </tr>
          <tr>
            <td className="border border-slate-900 bg-slate-100 px-2.5 py-1.5 font-bold align-top">
              Guru Bertugas (2 orang)
            </td>
            <td colSpan={3} className="border border-slate-900 px-2.5 py-1.5">
              <div>1. {form.guruBertugas1 || '____________________________________________'}</div>
              <div className="mt-1">2. {form.guruBertugas2 || '____________________________________________'}</div>
            </td>
          </tr>
          <tr>
            <td className="border border-slate-900 bg-slate-100 px-2.5 py-1.5 font-bold">
              PPM Bertugas
            </td>
            <td colSpan={3} className="border border-slate-900 px-2.5 py-1.5">
              {form.ppmBertugas || '____________________________________________'}
            </td>
          </tr>
          <tr>
            <td className="border border-slate-900 bg-slate-100 px-2.5 py-1.5 font-bold align-top">
              Nama Guru Tidak Hadir & Sebab Ketidakhadiran
            </td>
            <td colSpan={3} className="border border-slate-900 px-2.5 py-2 min-h-[34px] whitespace-pre-wrap">
              {form.guruTidakHadir || 'Tiada'}
            </td>
          </tr>
          <tr>
            <td className="border border-slate-900 bg-slate-100 px-2.5 py-1.5 font-bold align-top">
              Nama PPM Tidak Hadir & Sebab Ketidakhadiran
            </td>
            <td colSpan={3} className="border border-slate-900 px-2.5 py-2 min-h-[34px] whitespace-pre-wrap">
              {form.ppmTidakHadir || 'Tiada'}
            </td>
          </tr>
          <tr>
            <td className="border border-slate-900 bg-slate-100 px-2.5 py-1.5 font-bold">
              Jumlah Kehadiran Guru
            </td>
            <td className="border border-slate-900 px-2.5 py-1.5 font-mono font-semibold tabular-nums">
              {form.jumlahKehadiranGuru} / {form.jumlahPenuhGuru} orang
            </td>
            <td className="border border-slate-900 bg-slate-100 px-2.5 py-1.5 font-bold">
              Jumlah Kehadiran PPM
            </td>
            <td className="border border-slate-900 px-2.5 py-1.5 font-mono font-semibold tabular-nums">
              {form.jumlahKehadiranPpm} / {form.jumlahPenuhPpm} orang
            </td>
          </tr>
        </tbody>
      </table>

      {/* Partition: Kedatangan Harian Pelajar */}
      <div className="mt-4">
        <div className="bg-slate-900 text-white px-3 py-1.5 text-[11px] font-bold tracking-wide uppercase">
          Kedatangan Harian Pelajar
        </div>
        <table className="w-full border border-slate-900 border-t-0 text-center">
          <thead>
            <tr className="bg-slate-100 text-[10px] font-bold">
              <th className="border border-slate-900 py-1.5 px-2 w-1/4">Jumlah Penuh Pelajar</th>
              <th className="border border-slate-900 py-1.5 px-2 w-1/4">
                Jumlah Kedatangan Hari Ini
              </th>
              <th className="border border-slate-900 py-1.5 px-2 w-1/4">
                Jumlah Pelajar Tidak Hadir
              </th>
              <th className="border border-slate-900 py-1.5 px-2 w-1/4">
                Peratus Kehadiran Pelajar
              </th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td className="border border-slate-900 py-2.5 px-2 text-[15px] font-bold font-mono tabular-nums">
                {form.jumlahPenuhPelajar}
              </td>
              <td className="border border-slate-900 py-2.5 px-2 text-[15px] font-bold font-mono tabular-nums">
                {form.jumlahKedatanganHariIni}
              </td>
              <td className="border border-slate-900 py-2.5 px-2 text-[15px] font-bold font-mono tabular-nums">
                {form.jumlahPelajarTidakHadir}
              </td>
              <td className="border border-slate-900 py-2.5 px-2 text-[15px] font-bold font-mono tabular-nums text-blue-950">
                {form.peratusKehadiranPelajar.toFixed(1)}%
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      {/* Partition: Laporan Guru Bertugas */}
      <div className="mt-4">
        <div className="bg-slate-900 text-white px-3 py-1.5 text-[11px] font-bold tracking-wide uppercase">
          Laporan Guru Bertugas
        </div>
        <div className="border border-slate-900 border-t-0 divide-y divide-slate-900 text-[11px]">
          {/* 1. Disiplin Pelajar */}
          <div className="p-3">
            <div className="font-bold mb-1">1. Disiplin Pelajar : Ulasan</div>
            <div className="min-h-[68px] border border-slate-400 p-2 whitespace-pre-wrap text-[10.5px] leading-relaxed">
              {form.ulasanDisiplin || ''}
            </div>
            <div className="mt-2.5 flex flex-wrap items-center gap-x-5 gap-y-1.5">
              <span className="font-bold text-[10.5px]">Tahap Keseluruhan Disiplin :</span>
              {renderTickBoxes(form.tahapDisiplin, () => undefined, true, true)}
            </div>
          </div>

          {/* 2. Kebersihan */}
          <div className="p-3">
            <div className="font-bold mb-1">2. Kebersihan : Ulasan</div>
            <div className="min-h-[68px] border border-slate-400 p-2 whitespace-pre-wrap text-[10.5px] leading-relaxed">
              {form.ulasanKebersihan || ''}
            </div>
            <div className="mt-2.5 flex flex-wrap items-center gap-x-5 gap-y-1.5">
              <span className="font-bold text-[10.5px]">Tahap Kebersihan Keseluruhan Kelas :</span>
              {renderTickBoxes(form.tahapKebersihan, () => undefined, true, true)}
            </div>
          </div>

          {/* 3. Hal-hal lain */}
          <div className="p-3">
            <div className="font-bold mb-1">3. Hal-hal lain :</div>
            <div className="min-h-[76px] border border-slate-400 p-2 whitespace-pre-wrap text-[10.5px] leading-relaxed">
              {form.halHalLain || ''}
            </div>
          </div>
        </div>
      </div>

      {/* Signature block */}
      <div className="mt-6 grid grid-cols-2 gap-10 text-[11px] print-avoid-break">
        <div>
          <div className="font-bold">Laporan disediakan oleh :</div>
          <div className="h-14 border-b border-dotted border-slate-800 mt-2" />
          <div className="mt-1.5 font-semibold">
            ({form.disediakanOleh || '....................................................'})
          </div>
          <div className="text-[10px] text-slate-600">Guru Bertugas PPKI</div>
        </div>

        <div>
          <div className="font-bold">Laporan Disemak oleh :</div>
          <div className="h-14 border-b border-dotted border-slate-800 mt-2" />
          <div className="mt-1.5 font-semibold">
            ({form.disemakOleh || '....................................................'})
          </div>
          <div className="text-[10px] text-slate-600">Penolong Kanan PPKI / Pentadbir</div>
        </div>
      </div>
    </div>
  );

  const dayShortMap: Record<HariPersekolahan, string> = {
    Ahad: 'AHA',
    Isnin: 'ISN',
    Selasa: 'SEL',
    Rabu: 'RAB',
    Khamis: 'KHA',
  };

  const openWeekMap = reportsByWeekAndDay[openWeek] || {};
  const openWeekFilled = HARI_PERSEKOLAHAN.filter((h) => Boolean(openWeekMap[h])).length;
  const openWeekVerified = HARI_PERSEKOLAHAN.filter(
    (h) => openWeekMap[h]?.status === 'disahkan'
  ).length;

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="no-print flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <DieCutIconSticker variant="red" icon="report" size="sm" tilt={3} />
          <div>
            <h2 className="text-xl sm:text-2xl font-bold text-[#991B1B] tracking-tight">
              Laporan Guru Bertugas
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 mt-0.5 tabular-nums">
              {screen === 'folders' && (
                <>
                  Folder Minggu 1 hingga Minggu 43
                  <span className="mx-2 text-slate-300" aria-hidden="true">·</span>
                  {weeksWithReports}/43 minggu mempunyai rekod
                </>
              )}
              {screen === 'week' && (
                <>
                  Minggu {openWeek}
                  <span className="mx-2 text-slate-300" aria-hidden="true">·</span>
                  Laporan harian Ahad hingga Khamis ({openWeekFilled}/5 diisi)
                </>
              )}
              {screen === 'form' && (
                <>
                  {form.hari}, {formatTarikhMelayu(form.tarikh)}
                  <span className="mx-2 text-slate-300" aria-hidden="true">·</span>
                  Minggu {form.minggu}
                  <span className="mx-2 text-slate-300" aria-hidden="true">·</span>
                  <span
                    className={
                      form.status === 'disahkan'
                        ? 'text-emerald-700 font-semibold'
                        : 'text-amber-700 font-medium'
                    }
                  >
                    {form.status === 'disahkan' ? 'Disemak / Dihantar' : 'Menunggu Semakan'}
                  </span>
                </>
              )}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {screen === 'week' && (
            <button
              type="button"
              onClick={() => setScreen('folders')}
              className="min-h-[42px] inline-flex items-center gap-2 px-3.5 py-2 text-sm font-semibold text-[#991B1B] bg-white/90 border border-red-200 hover:bg-red-50 rounded-xl shadow-xs whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="w-4 h-4" />
              Semua Folder
            </button>
          )}

          {screen === 'form' && (
            <div className="flex items-center gap-1 p-1 bg-red-950/8 rounded-2xl">
              <button
                type="button"
                onClick={() => setViewMode('form')}
                className={`min-h-[38px] px-3.5 py-1.5 text-xs font-semibold rounded-xl transition-all whitespace-nowrap shrink-0 ${
                  viewMode === 'form'
                    ? 'bg-white text-[#991B1B] shadow-sm'
                    : 'text-slate-600 hover:text-[#991B1B]'
                }`}
              >
                {canEdit ? 'Isi Laporan' : 'Lihat Laporan'}
              </button>
              <button
                type="button"
                onClick={() => setViewMode('print')}
                className={`min-h-[38px] px-3.5 py-1.5 text-xs font-semibold rounded-xl transition-all whitespace-nowrap shrink-0 ${
                  viewMode === 'print'
                    ? 'bg-white text-[#991B1B] shadow-sm'
                    : 'text-slate-600 hover:text-[#991B1B]'
                }`}
              >
                Pratonton Cetakan
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => exportDutyReportsExcel(reports)}
            className="min-h-[42px] inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium text-slate-700 bg-white/90 border border-slate-200 hover:bg-red-50/70 hover:border-red-200 rounded-xl shadow-xs whitespace-nowrap shrink-0"
          >
            <FileSpreadsheet className="w-4 h-4 text-emerald-700" />
            Eksport Excel
          </button>

          {screen === 'folders' && (
            <button
              type="button"
              onClick={() => handleOpenWeek(clampedCurrentMinggu)}
              className="min-h-[42px] inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-[#991B1B] hover:bg-red-800 rounded-xl shadow-sm whitespace-nowrap shrink-0"
            >
              <FolderOpen className="w-4 h-4" />
              Buka Minggu {clampedCurrentMinggu}
            </button>
          )}

          {screen === 'form' && (
            <button
              type="button"
              onClick={handlePrint}
              className="min-h-[42px] inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-[#991B1B] hover:bg-red-800 rounded-xl shadow-sm whitespace-nowrap shrink-0"
            >
              <Printer className="w-4 h-4" />
              Cetak A4
            </button>
          )}
        </div>
      </div>

      {/* LEVEL 1: Folder Grid Only (Minggu 1 – Minggu 43) */}
      {screen === 'folders' && (
        <div className="no-print space-y-4">
          <div className="apple-card rounded-2xl p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={folderSearch}
                onChange={(e) => setFolderSearch(e.target.value)}
                placeholder="Cari minggu (cth: 12) atau nama guru bertugas..."
                className="w-full min-h-[40px] pl-10 pr-9 py-2 text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#991B1B]"
              />
              {folderSearch && (
                <button
                  type="button"
                  onClick={() => setFolderSearch('')}
                  className="p-1 text-slate-400 hover:text-slate-700 absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg"
                  aria-label="Kosongkan carian"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-slate-600 tabular-nums">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-emerald-500" />
                Disemak / Dihantar
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-amber-400" />
                Menunggu Semakan
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-slate-200" />
                Belum diisi
              </span>
              <span className="text-slate-300 hidden sm:inline" aria-hidden="true">|</span>
              <span className="font-semibold text-slate-800">
                {reports.length} laporan disimpan
              </span>
            </div>
          </div>

          {visibleWeeks.length === 0 ? (
            <div className="apple-card rounded-3xl p-10 text-center space-y-2">
              <Folder className="w-10 h-10 text-slate-300 mx-auto" />
              <p className="text-sm font-semibold text-slate-700">
                Tiada folder minggu sepadan dengan &ldquo;{folderSearch}&rdquo;.
              </p>
              <button
                type="button"
                onClick={() => setFolderSearch('')}
                className="text-xs font-semibold text-[#991B1B] hover:underline"
              >
                Papar semua 43 folder minggu
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 gap-3.5">
              {visibleWeeks.map((weekNum) => {
                const weekMap = reportsByWeekAndDay[weekNum] || {};
                const filledCount = HARI_PERSEKOLAHAN.filter((h) => Boolean(weekMap[h])).length;
                const verifiedCount = HARI_PERSEKOLAHAN.filter(
                  (h) => weekMap[h]?.status === 'disahkan'
                ).length;
                const isComplete = filledCount === 5;
                const isAllVerified = verifiedCount === 5;
                const isCurrent = weekNum === clampedCurrentMinggu;

                return (
                  <button
                    key={weekNum}
                    type="button"
                    onClick={() => handleOpenWeek(weekNum)}
                    className={`group apple-card apple-card-hover rounded-2xl p-4 text-left flex flex-col justify-between gap-3.5 transition-all active:scale-[0.98] ${
                      isCurrent ? 'ring-2 ring-[#991B1B]/35 bg-white' : ''
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div
                        className={`w-11 h-11 rounded-2xl flex items-center justify-center transition-colors ${
                          isAllVerified
                            ? 'bg-emerald-50 text-emerald-700'
                            : isCurrent
                            ? 'bg-red-50 text-[#991B1B]'
                            : filledCount > 0
                            ? 'bg-amber-50 text-amber-600'
                            : 'bg-slate-100/90 text-slate-400 group-hover:bg-red-50/70 group-hover:text-[#991B1B]'
                        }`}
                      >
                        {isComplete ? (
                          <FolderOpen className="w-6 h-6" />
                        ) : (
                          <Folder className="w-6 h-6" />
                        )}
                      </div>

                      {isCurrent ? (
                        <span className="text-[10px] font-bold text-[#991B1B] bg-red-50 border border-red-200/80 px-2 py-0.5 rounded-lg">
                          Semasa
                        </span>
                      ) : isAllVerified ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-1" />
                      ) : (
                        <ChevronRight className="w-4 h-4 text-slate-300 group-hover:text-[#991B1B] group-hover:translate-x-0.5 transition-all shrink-0 mt-1" />
                      )}
                    </div>

                    <div>
                      <div className="text-base font-bold text-slate-900 group-hover:text-[#991B1B] transition-colors">
                        Minggu {weekNum}
                      </div>
                      <div className="text-xs text-slate-500 mt-0.5 tabular-nums">
                        {isAllVerified
                          ? 'Lengkap & disemak'
                          : filledCount > 0
                          ? `${filledCount} daripada 5 hari diisi`
                          : 'Ahad – Khamis'}
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <div className="grid grid-cols-5 gap-1">
                        {HARI_PERSEKOLAHAN.map((h) => {
                          const rep = weekMap[h];
                          return (
                            <span
                              key={h}
                              title={`${h}: ${
                                rep
                                  ? rep.status === 'disahkan'
                                    ? 'Disemak / Dihantar'
                                    : 'Menunggu Semakan'
                                  : 'Belum diisi'
                              }`}
                              className={`h-1.5 rounded-full transition-colors ${
                                rep
                                  ? rep.status === 'disahkan'
                                    ? 'bg-emerald-500'
                                    : 'bg-amber-400'
                                  : 'bg-slate-200/90'
                              }`}
                            />
                          );
                        })}
                      </div>
                      <div className="flex items-center justify-between text-[11px] font-mono tabular-nums">
                        <span className="text-slate-400">AHA–KHA</span>
                        <span
                          className={`font-bold ${
                            isAllVerified
                              ? 'text-emerald-700'
                              : filledCount > 0
                              ? 'text-amber-700'
                              : 'text-slate-400'
                          }`}
                        >
                          {filledCount}/5
                        </span>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* LEVEL 2: Inside a Folder (5 Daily Reports: Ahad – Khamis) */}
      {screen === 'week' && (
        <div className="no-print max-w-4xl mx-auto">
          <div className="apple-card rounded-3xl overflow-hidden">
            <div className="h-1.5 bg-gradient-to-r from-[#991B1B] via-red-600 to-rose-500" />

            {/* Folder Header & Week Navigation */}
            <div className="px-5 py-4 border-b border-slate-200/80 bg-red-50/35 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl bg-white border border-red-200/80 text-[#991B1B] flex items-center justify-center shadow-xs shrink-0">
                  <FolderOpen className="w-6 h-6" />
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-lg font-bold text-slate-900">
                      Minggu {openWeek}
                    </h3>
                    {openWeek === clampedCurrentMinggu && (
                      <span className="text-[10px] font-bold text-[#991B1B] bg-red-100 px-2 py-0.5 rounded-lg">
                        Minggu Semasa
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-600 tabular-nums mt-0.5">
                    {openWeekFilled}/5 laporan diisi · {openWeekVerified} disemak / dihantar · Ahad hingga Khamis
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={openWeek <= 1}
                  onClick={() => handleOpenWeek(openWeek - 1)}
                  className="min-h-[38px] inline-flex items-center gap-1 px-3 rounded-xl bg-white border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-red-50 hover:border-red-200 hover:text-[#991B1B] disabled:opacity-40 disabled:pointer-events-none"
                >
                  <ChevronLeft className="w-4 h-4" />
                  M{Math.max(1, openWeek - 1)}
                </button>
                <button
                  type="button"
                  disabled={openWeek >= 43}
                  onClick={() => handleOpenWeek(openWeek + 1)}
                  className="min-h-[38px] inline-flex items-center gap-1 px-3 rounded-xl bg-white border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-red-50 hover:border-red-200 hover:text-[#991B1B] disabled:opacity-40 disabled:pointer-events-none"
                >
                  M{Math.min(43, openWeek + 1)}
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Ahad – Khamis Report Rows */}
            <div className="p-4 sm:p-6 space-y-3">
              {HARI_PERSEKOLAHAN.map((hari) => {
                const rep = openWeekMap[hari];
                const suggestedDate = rep ? rep.tarikh : getSuggestedDateForSlot(openWeek, hari);
                const isVerified = rep?.status === 'disahkan';
                const teacherSummary = rep
                  ? [rep.guruBertugas1, rep.guruBertugas2].filter(Boolean).join(', ')
                  : '';

                return (
                  <div
                    key={`${openWeek}-${hari}`}
                    className={`rounded-2xl border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 transition-all ${
                      isVerified
                        ? 'bg-emerald-50/35 border-emerald-200/90 hover:border-emerald-300'
                        : rep
                        ? 'bg-white border-amber-200/90 hover:border-amber-300 shadow-xs'
                        : 'bg-white/75 border-dashed border-slate-300 hover:border-red-300 hover:bg-white'
                    }`}
                  >
                    <div className="flex items-start sm:items-center gap-3.5 min-w-0">
                      <div
                        className={`w-12 h-12 rounded-2xl flex flex-col items-center justify-center font-mono text-xs font-bold shrink-0 ${
                          isVerified
                            ? 'bg-emerald-600 text-white'
                            : rep
                            ? 'bg-amber-500 text-white'
                            : 'bg-slate-100 text-slate-500'
                        }`}
                      >
                        {dayShortMap[hari]}
                      </div>

                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                          <span className="text-base font-bold text-slate-900">{hari}</span>
                          <span className="text-xs font-mono text-slate-500 tabular-nums">
                            {formatTarikhMelayu(suggestedDate)}
                          </span>
                          <span
                            className={`text-[11px] font-semibold px-2 py-0.5 rounded-lg ${
                              isVerified
                                ? 'bg-emerald-100 text-emerald-800'
                                : rep
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-slate-100 text-slate-500'
                            }`}
                          >
                            {isVerified ? 'Disemak / Dihantar' : rep ? 'Menunggu Semakan' : 'Belum diisi'}
                          </span>
                        </div>

                        {rep ? (
                          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600 tabular-nums">
                            <span>
                              Kehadiran:{' '}
                              <strong className="text-slate-900">
                                {rep.jumlahKedatanganHariIni}/{rep.jumlahPenuhPelajar} (
                                {rep.peratusKehadiranPelajar.toFixed(1)}%)
                              </strong>
                            </span>
                            {teacherSummary && (
                              <span className="truncate max-w-[340px]">
                                <span className="text-slate-300 mr-2" aria-hidden="true">·</span>
                                Guru: <strong className="text-slate-800">{teacherSummary}</strong>
                              </span>
                            )}
                          </div>
                        ) : (
                          <p className="mt-1 text-xs text-slate-500">
                            Laporan belum direkodkan. Klik &ldquo;{canEdit ? 'Isi Laporan' : 'Lihat Borang'}&rdquo; untuk mula.
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 sm:shrink-0">
                      {rep && canEdit && (
                        <button
                          type="button"
                          disabled={togglingId === rep.id}
                          onClick={() => handleToggleReviewed(rep)}
                          aria-pressed={isVerified}
                          title={
                            isVerified
                              ? 'Klik untuk buang tanda disemak / dihantar'
                              : 'Tandakan telah disemak / dihantar'
                          }
                          className={`min-h-[40px] inline-flex items-center justify-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-xl border transition-all whitespace-nowrap disabled:opacity-60 ${
                            isVerified
                              ? 'bg-emerald-600 border-emerald-600 text-white hover:bg-emerald-700 shadow-xs'
                              : 'bg-white border-emerald-300 text-emerald-800 hover:bg-emerald-50'
                          }`}
                        >
                          <span
                            className={`w-4 h-4 rounded-sm border flex items-center justify-center ${
                              isVerified
                                ? 'bg-white border-white text-emerald-700'
                                : 'border-emerald-500 bg-white'
                            }`}
                          >
                            {isVerified && <Check className="w-3 h-3 stroke-[3]" />}
                          </span>
                          {togglingId === rep.id
                            ? 'Mengemaskini...'
                            : isVerified
                            ? 'Disemak / Dihantar'
                            : 'Tanda Disemak'}
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => handleOpenFolderDay(openWeek, hari, 'form')}
                        className={`min-h-[40px] inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-xl transition-all whitespace-nowrap ${
                          rep
                            ? 'bg-white border border-slate-200 text-slate-800 hover:bg-red-50 hover:border-red-200 hover:text-[#991B1B]'
                            : 'bg-[#991B1B] text-white hover:bg-red-800 shadow-xs'
                        }`}
                      >
                        {!rep && <Plus className="w-3.5 h-3.5" />}
                        {rep
                          ? canEdit
                            ? 'Buka & Edit'
                            : 'Lihat Laporan'
                          : canEdit
                          ? 'Isi Laporan'
                          : 'Lihat Borang'}
                      </button>

                      {rep && (
                        <button
                          type="button"
                          onClick={() => handleOpenFolderDay(openWeek, hari, 'print', true)}
                          className="min-h-[40px] inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-xl bg-white border border-red-200 text-[#991B1B] hover:bg-red-50 transition-all whitespace-nowrap"
                        >
                          <Printer className="w-3.5 h-3.5" />
                          Cetak A4
                        </button>
                      )}

                      {rep && isAdmin && (
                        <button
                          type="button"
                          onClick={() => handleDelete(rep.id)}
                          className="min-h-[40px] w-10 inline-flex items-center justify-center rounded-xl bg-white border border-slate-200 text-slate-400 hover:text-red-700 hover:bg-red-50 hover:border-red-200 transition-all"
                          title={`Padam laporan ${hari}`}
                          aria-label={`Padam laporan ${hari}`}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Breadcrumb & Ahad–Khamis Quick Switcher (shown in Level 3: Form & Print Preview) */}
      {screen === 'form' && (
        <div className="no-print max-w-4xl mx-auto apple-card rounded-2xl p-3 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <button
              type="button"
              onClick={() => setScreen('folders')}
              className="min-h-[34px] inline-flex items-center gap-1 px-2.5 rounded-lg font-semibold text-slate-600 hover:text-[#991B1B] hover:bg-red-50 transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Semua Folder
            </button>
            <ChevronRight className="w-3.5 h-3.5 text-slate-300" />
            <button
              type="button"
              onClick={() => setScreen('week')}
              className="min-h-[34px] px-2.5 rounded-lg font-semibold text-slate-600 hover:text-[#991B1B] hover:bg-red-50 transition-colors"
            >
              Minggu {openWeek}
            </button>
            <ChevronRight className="w-3.5 h-3.5 text-slate-300" />
            <span className="px-2 py-1 font-bold text-[#991B1B]">
              {form.hari}
            </span>
          </div>

          <div className="flex items-center gap-1 overflow-x-auto pb-0.5 lg:pb-0">
            {HARI_PERSEKOLAHAN.map((h) => {
              const rep = openWeekMap[h];
              const isActiveDay =
                (rep && rep.tarikh === selectedDate) ||
                (!rep && form.minggu === openWeek && form.hari === h);
              return (
                <button
                  key={h}
                  type="button"
                  onClick={() => handleOpenFolderDay(openWeek, h, viewMode)}
                  className={`min-h-[34px] inline-flex items-center gap-1.5 px-3 rounded-xl text-xs font-semibold transition-all whitespace-nowrap shrink-0 ${
                    isActiveDay
                      ? 'bg-[#991B1B] text-white shadow-xs'
                      : 'bg-slate-100/80 text-slate-700 hover:bg-red-50 hover:text-[#991B1B]'
                  }`}
                >
                  <span
                    className={`w-2 h-2 rounded-full ${
                      isActiveDay
                        ? 'bg-white'
                        : rep
                        ? rep.status === 'disahkan'
                          ? 'bg-emerald-500'
                          : 'bg-amber-400'
                        : 'bg-slate-300'
                    }`}
                  />
                  {h}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* LEVEL 3: Full-Width Official Form Mode */}
      {screen === 'form' && viewMode === 'form' && (
        <div className="no-print max-w-4xl mx-auto">
          <div className="apple-card rounded-3xl overflow-hidden">
            <div className="h-1.5 bg-gradient-to-r from-[#991B1B] via-red-600 to-rose-500" />
            <div className="p-5 sm:p-6 space-y-6">
            <OfficialLetterhead title="LAPORAN GURU BERTUGAS MINGGUAN" />

            {isLocked && (
              <div className="flex items-center gap-2 p-3.5 bg-amber-50/90 border border-amber-200 rounded-2xl text-xs text-amber-900">
                <Lock className="w-4 h-4 shrink-0" />
                Mod Viewer aktif — anda hanya boleh menyemak, mencetak A4, dan mengeksport laporan ini.
              </div>
            )}

            {/* Datalists for quick picking */}
            <datalist id="guru-options">
              {guruList.map((g) => (
                <option key={g.id} value={g.nama} />
              ))}
            </datalist>
            <datalist id="ppm-options">
              {ppmList.map((p) => (
                <option key={p.id} value={p.nama} />
              ))}
            </datalist>

            {/* Box 1: Tarikh, Guru & PPM */}
            <div className="border border-red-100 bg-white/75 rounded-2xl p-4 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Tarikh</label>
                  <input
                    type="date"
                    value={selectedDate}
                    onChange={(e) => setSelectedDate(e.target.value)}
                    className="w-full min-h-[42px] px-3 py-2 text-sm font-mono bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#991B1B]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Hari</label>
                  <select
                    disabled={isLocked}
                    value={form.hari}
                    onChange={(e) =>
                      setForm({ ...form, hari: e.target.value as HariPersekolahan })
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white disabled:bg-slate-100"
                  >
                    {HARI_PERSEKOLAHAN.map((h) => (
                      <option key={h} value={h}>
                        {h}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Minggu</label>
                  <input
                    type="number"
                    min={1}
                    max={53}
                    disabled={isLocked}
                    value={form.minggu}
                    onChange={(e) =>
                      setForm({ ...form, minggu: Math.max(1, Math.min(53, Number(e.target.value) || 1)) })
                    }
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg disabled:bg-slate-100"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Guru Bertugas 1
                  </label>
                  <input
                    list="guru-options"
                    type="text"
                    disabled={isLocked}
                    maxLength={MAX_LENGTHS.nama}
                    value={form.guruBertugas1}
                    onChange={(e) => setForm({ ...form, guruBertugas1: e.target.value })}
                    placeholder="Nyatakan nama guru bertugas 1"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg disabled:bg-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Guru Bertugas 2
                  </label>
                  <input
                    list="guru-options"
                    type="text"
                    disabled={isLocked}
                    maxLength={MAX_LENGTHS.nama}
                    value={form.guruBertugas2}
                    onChange={(e) => setForm({ ...form, guruBertugas2: e.target.value })}
                    placeholder="Nyatakan nama guru bertugas 2"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg disabled:bg-slate-100"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  PPM Bertugas
                </label>
                <input
                  list="ppm-options"
                  type="text"
                  disabled={isLocked}
                  maxLength={MAX_LENGTHS.nama}
                  value={form.ppmBertugas}
                  onChange={(e) => setForm({ ...form, ppmBertugas: e.target.value })}
                  placeholder="Nyatakan nama PPM bertugas"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg disabled:bg-slate-100"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Nama Guru Tidak Hadir & Sebab Ketidakhadiran
                  </label>
                  <textarea
                    rows={2}
                    disabled={isLocked}
                    maxLength={MAX_LENGTHS.sebabTidakHadir}
                    value={form.guruTidakHadir}
                    onChange={(e) => setForm({ ...form, guruTidakHadir: e.target.value })}
                    placeholder="Nyatakan (contoh: Tiada / En. Ali - CRK)"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg disabled:bg-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Nama PPM Tidak Hadir & Sebab Ketidakhadiran
                  </label>
                  <textarea
                    rows={2}
                    disabled={isLocked}
                    maxLength={MAX_LENGTHS.sebabTidakHadir}
                    value={form.ppmTidakHadir}
                    onChange={(e) => setForm({ ...form, ppmTidakHadir: e.target.value })}
                    placeholder="Nyatakan (contoh: Tiada / Pn. Aminah - MC)"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg disabled:bg-slate-100"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-slate-200">
                <div>
                  <label className="block text-xs text-slate-600 mb-1">Kehadiran Guru</label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    disabled={isLocked}
                    value={form.jumlahKehadiranGuru}
                    onChange={(e) =>
                      setForm({ ...form, jumlahKehadiranGuru: Math.max(0, Number(e.target.value) || 0) })
                    }
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg disabled:bg-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-600 mb-1">Jumlah Penuh Guru</label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    disabled={isLocked}
                    value={form.jumlahPenuhGuru}
                    onChange={(e) =>
                      setForm({ ...form, jumlahPenuhGuru: Math.max(0, Number(e.target.value) || 0) })
                    }
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg disabled:bg-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-600 mb-1">Kehadiran PPM</label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    disabled={isLocked}
                    value={form.jumlahKehadiranPpm}
                    onChange={(e) =>
                      setForm({ ...form, jumlahKehadiranPpm: Math.max(0, Number(e.target.value) || 0) })
                    }
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg disabled:bg-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-600 mb-1">Jumlah Penuh PPM</label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    disabled={isLocked}
                    value={form.jumlahPenuhPpm}
                    onChange={(e) =>
                      setForm({ ...form, jumlahPenuhPpm: Math.max(0, Number(e.target.value) || 0) })
                    }
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg disabled:bg-slate-100"
                  />
                </div>
              </div>
            </div>

            {/* Partition: Kedatangan Harian Pelajar */}
            <div className="border border-red-200/80 bg-white/80 rounded-2xl overflow-hidden">
              <div className="bg-gradient-to-r from-[#991B1B] to-[#B91C1C] text-white px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-xs font-bold uppercase tracking-wide">
                  Kedatangan Harian Pelajar
                </h3>
                <button
                  type="button"
                  disabled={isLocked || syncing}
                  onClick={handleSyncFromAttendance}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-semibold bg-white/15 hover:bg-white/25 text-white rounded-lg transition-colors disabled:opacity-50"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
                  {syncing ? 'Menyelaras...' : 'Segerak dari Kehadiran'}
                </button>
              </div>
              {isOutOfSync && liveAttendanceSummary && (
                <div className="px-4 py-2.5 bg-amber-50 border-b border-amber-200 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-900">
                  <span>
                    Data Rekod Kehadiran Mingguan terkini tersedia: <strong>Minggu {selectedDateMatchesActiveWeek ? minggu : liveAttendanceSummary.minggu ?? form.minggu}</strong>
                    {liveAttendanceSummary.hasMarks && (
                      <> · <strong>{liveAttendanceSummary.hadir}/{liveAttendanceSummary.penuh}</strong> hadir ({liveAttendanceSummary.peratus.toFixed(1)}%)</>
                    )}
                  </span>
                  <button
                    type="button"
                    onClick={handleSyncFromAttendance}
                    className="px-2.5 py-1 rounded-lg bg-[#991B1B] text-white font-semibold hover:bg-red-800 whitespace-nowrap"
                  >
                    Selaraskan Sekarang
                  </button>
                </div>
              )}
              <div className="p-4 grid grid-cols-2 sm:grid-cols-4 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Jumlah Penuh Pelajar
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={300}
                    disabled={isLocked}
                    value={form.jumlahPenuhPelajar}
                    onChange={(e) =>
                      updateStudentNumbers(Number(e.target.value), form.jumlahKedatanganHariIni)
                    }
                    className="w-full px-3 py-2 text-base font-bold font-mono border border-slate-300 rounded-lg disabled:bg-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Kedatangan Hari Ini
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={300}
                    disabled={isLocked}
                    value={form.jumlahKedatanganHariIni}
                    onChange={(e) =>
                      updateStudentNumbers(form.jumlahPenuhPelajar, Number(e.target.value))
                    }
                    className="w-full px-3 py-2 text-base font-bold font-mono text-emerald-800 border border-slate-300 rounded-lg disabled:bg-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Pelajar Tidak Hadir
                  </label>
                  <div className="w-full px-3 py-2 text-base font-bold font-mono text-red-800 bg-slate-50 border border-slate-200 rounded-lg tabular-nums">
                    {form.jumlahPelajarTidakHadir}
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Peratus Kehadiran
                  </label>
                  <div className="w-full px-3 py-2 text-base font-bold font-mono text-[#991B1B] bg-red-50 border border-red-200 rounded-xl tabular-nums">
                    {form.peratusKehadiranPelajar.toFixed(1)}%
                  </div>
                </div>
              </div>
            </div>

            {/* Partition: Laporan Guru Bertugas */}
            <div className="border border-red-200/80 bg-white/80 rounded-2xl overflow-hidden">
              <div className="bg-gradient-to-r from-[#991B1B] to-[#B91C1C] text-white px-4 py-2.5">
                <h3 className="text-xs font-bold uppercase tracking-wide">
                  Laporan Guru Bertugas
                </h3>
              </div>
              <div className="p-4 space-y-5 divide-y divide-slate-200/80">
                <div className="space-y-3">
                  <label className="block text-sm font-bold text-slate-900">
                    1. Disiplin Pelajar : Ulasan
                  </label>
                  <textarea
                    rows={3}
                    disabled={isLocked}
                    maxLength={MAX_LENGTHS.laporanText}
                    value={form.ulasanDisiplin}
                    onChange={(e) => setForm({ ...form, ulasanDisiplin: e.target.value })}
                    placeholder="Tulis ulasan disiplin murid sepanjang hari..."
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg disabled:bg-slate-100"
                  />
                  <div>
                    <div className="text-xs font-semibold text-slate-700 mb-2">
                      Tahap Keseluruhan Disiplin :
                    </div>
                    {renderTickBoxes(
                      form.tahapDisiplin,
                      (val) => setForm({ ...form, tahapDisiplin: val }),
                      isLocked
                    )}
                  </div>
                </div>

                <div className="pt-5 space-y-3">
                  <label className="block text-sm font-bold text-slate-900">
                    2. Kebersihan : Ulasan
                  </label>
                  <textarea
                    rows={3}
                    disabled={isLocked}
                    maxLength={MAX_LENGTHS.laporanText}
                    value={form.ulasanKebersihan}
                    onChange={(e) => setForm({ ...form, ulasanKebersihan: e.target.value })}
                    placeholder="Tulis ulasan tahap kebersihan kelas dan persekitaran PPKI..."
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg disabled:bg-slate-100"
                  />
                  <div>
                    <div className="text-xs font-semibold text-slate-700 mb-2">
                      Tahap Kebersihan Keseluruhan Kelas :
                    </div>
                    {renderTickBoxes(
                      form.tahapKebersihan,
                      (val) => setForm({ ...form, tahapKebersihan: val }),
                      isLocked
                    )}
                  </div>
                </div>

                <div className="pt-5 space-y-2">
                  <label className="block text-sm font-bold text-slate-900">
                    3. Hal-hal lain :
                  </label>
                  <textarea
                    rows={3}
                    disabled={isLocked}
                    maxLength={MAX_LENGTHS.laporanText}
                    value={form.halHalLain}
                    onChange={(e) => setForm({ ...form, halHalLain: e.target.value })}
                    placeholder="Catat sebarang aktiviti khas, lawatan, atau perkara penting lain..."
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg disabled:bg-slate-100"
                  />
                </div>
              </div>
            </div>

            {/* Tandatangan */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Laporan disediakan oleh :
                </label>
                <input
                  list="guru-options"
                  type="text"
                  disabled={isLocked}
                  maxLength={MAX_LENGTHS.nama}
                  value={form.disediakanOleh}
                  onChange={(e) => setForm({ ...form, disediakanOleh: e.target.value })}
                  placeholder="Nama guru penyedia laporan"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg disabled:bg-slate-100"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Laporan Disemak oleh :
                </label>
                <input
                  type="text"
                  disabled={isLocked}
                  maxLength={MAX_LENGTHS.nama}
                  value={form.disemakOleh}
                  onChange={(e) => setForm({ ...form, disemakOleh: e.target.value })}
                  placeholder="Nama PK PPKI / Pentadbir"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg disabled:bg-slate-100"
                />
              </div>
            </div>

            {/* Actions */}
            {!isLocked && (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-4 border-t border-slate-200/80">
                {canEdit && existingRecord ? (
                  <button
                    type="button"
                    disabled={togglingId === existingRecord.id}
                    onClick={() => handleToggleReviewed(existingRecord)}
                    aria-pressed={form.status === 'disahkan'}
                    className={`min-h-[42px] inline-flex items-center justify-center gap-2.5 px-4 py-2 text-xs sm:text-sm font-semibold rounded-xl border transition-all disabled:opacity-60 ${
                      form.status === 'disahkan'
                        ? 'bg-emerald-600 border-emerald-600 text-white hover:bg-emerald-700 shadow-xs'
                        : 'bg-emerald-50/70 border-emerald-300 text-emerald-900 hover:bg-emerald-100/70'
                    }`}
                  >
                    <span
                      className={`w-4 h-4 rounded-sm border flex items-center justify-center shrink-0 ${
                        form.status === 'disahkan'
                          ? 'bg-white border-white text-emerald-700'
                          : 'border-emerald-600 bg-white'
                      }`}
                    >
                      {form.status === 'disahkan' && <Check className="w-3 h-3 stroke-[3]" />}
                    </span>
                    {togglingId === existingRecord.id
                      ? 'Mengemaskini...'
                      : 'Telah disemak / dihantar'}
                  </button>
                ) : (
                  <div className="text-xs text-slate-500">
                    Simpan laporan terlebih dahulu untuk menandakan semakan.
                  </div>
                )}

                <button
                  type="button"
                  disabled={saving}
                  onClick={handleSave}
                  className="min-h-[42px] inline-flex items-center justify-center gap-2 px-6 py-2 text-sm font-semibold text-white bg-[#991B1B] hover:bg-red-800 rounded-xl shadow-sm disabled:opacity-60 sm:ml-auto"
                >
                  <Save className="w-4 h-4" />
                  {saving ? 'Menyimpan...' : 'Simpan'}
                </button>
              </div>
            )}
            </div>
          </div>
        </div>
      )}

      {/* Official Print Preview (always shown on window.print) */}
      <div className={screen === 'form' && viewMode === 'print' ? '' : 'hidden print:block'}>
        {renderOfficialPrintSheet()}
      </div>
    </div>
  );
};
