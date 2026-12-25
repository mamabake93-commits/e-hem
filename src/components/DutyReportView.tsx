import React from 'react';
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  FileDown,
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
  WEEK_HOLIDAY_SUGGESTIONS,
  type DutyReportRecord,
  type HariPersekolahan,
  type KelasName,
  type SchoolSettingsRecord,
  type StaffMemberRecord,
  type StudentRecord,
  type TahapRating,
  type WeekMetaRecord,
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
  isHolidayWeekLabel,
  makeDutyReportDocId,
  parseDateStr,
  parseWeekInput,
} from '../lib/dateUtils';
import {
  CALENDAR_2027_KUMPULAN_A_INFO,
  KPM_2027_PENGGAL_BREAKS,
  getKpm2027DayHoliday,
  getKpm2027HolidayLabels,
  getKpm2027Week,
  getKpm2027WeekByNumber,
  type KpmPenggalBreak,
} from '../lib/academicCalendar2027';
import {
  computeDailyAttendanceFromWeekDocs,
  deleteDutyReport,
  fetchAttendanceForWeek,
  saveDutyReport,
} from '../lib/dataService';
import { exportDutyReportsExcel } from '../lib/exportExcel';
import { exportDutyReportPdf, exportWeeklyDutyReportsPdf } from '../lib/exportPdf';
import { OfficialLetterhead } from './OfficialLetterhead';
import { DieCutIconSticker } from './DieCutSticker';
import { BackToHomeButton } from './BackToHomeButton';

interface DutyReportViewProps {
  reports: DutyReportRecord[];
  students: StudentRecord[];
  staff: StaffMemberRecord[];
  settings: SchoolSettingsRecord | null;
  attendanceMap: Record<KelasName, WeeklyAttendanceRecord | undefined>;
  weekMetaMap: Record<string, WeekMetaRecord>;
  weekStartDate: string;
  minggu: number;
  isAdmin: boolean;
  canEdit: boolean;
  onSaveWeekMeta: (input: {
    weekStartDate: string;
    minggu: number;
    labelMinggu: string;
    isCuti: boolean;
  }) => Promise<void>;
  onRefresh: () => Promise<void>;
  lang?: 'bm' | 'en';
  onGoHome: () => void;
  onToast: (msg: string, tone?: 'success' | 'error') => void;
}

type FormData = Omit<DutyReportRecord, 'id' | 'schoolCode' | 'ownerId' | 'createdAt' | 'updatedAt'>;

function splitNamedLines(raw: string, maxSlots = 3): string[] {
  const cleaned = (raw || '')
    .split(/[\r\n;]+/)
    .flatMap((part) => (part.includes(',') ? part.split(',') : [part]))
    .map((s) => s.trim().replace(/^\d+[\.\)\-]\s*/, '').trim())
    .filter(Boolean);

  const slots: string[] = [];
  for (let i = 0; i < maxSlots; i++) {
    if (i === maxSlots - 1 && cleaned.length > maxSlots) {
      slots.push(cleaned.slice(i).join(' / '));
    } else {
      slots.push(cleaned[i] || '');
    }
  }
  return slots;
}

function hasRealDutyReportContent(rep?: DutyReportRecord): boolean {
  if (!rep) return false;
  return Boolean(
    rep.guruBertugas1?.trim() ||
      rep.guruBertugas2?.trim() ||
      rep.ppmBertugas?.trim() ||
      rep.guruTidakHadir?.trim() ||
      rep.ppmTidakHadir?.trim() ||
      rep.ulasanDisiplin?.trim() ||
      rep.ulasanKebersihan?.trim() ||
      rep.halHalLain?.trim() ||
      (rep.jumlahKedatanganHariIni || 0) > 0
  );
}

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
  weekMetaMap,
  weekStartDate,
  minggu,
  isAdmin,
  canEdit,
  onSaveWeekMeta,
  onRefresh,
  lang = 'bm',
  onGoHome,
  onToast,
}) => {
  const isEn = lang === 'en';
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
  const [savingWeekLabel, setSavingWeekLabel] = React.useState(false);
  const [togglingId, setTogglingId] = React.useState<string | null>(null);
  const [syncing, setSyncing] = React.useState(false);
  const [exportingPdf, setExportingPdf] = React.useState(false);
  const [exportingWeek, setExportingWeek] = React.useState<number | null>(null);
  const [printWeekReports, setPrintWeekReports] = React.useState<FormData[] | null>(null);
  const [printWeekHolidayLabel, setPrintWeekHolidayLabel] = React.useState('');
  const [viewMode, setViewMode] = React.useState<'form' | 'print'>('form');

  React.useEffect(() => {
    const clearPrintBatch = () => {
      setPrintWeekReports(null);
      setPrintWeekHolidayLabel('');
    };
    window.addEventListener('afterprint', clearPrintBatch);
    return () => window.removeEventListener('afterprint', clearPrintBatch);
  }, []);

  // 3-level Folder Workflow: Minggu 1–44 + Cuti Penggal folders -> Ahad–Khamis list -> Full-width form/print
  const activeWeekIn2027 = weekStartDate.startsWith('2027-');
  const clampedCurrentMinggu = activeWeekIn2027
    ? Math.max(1, Math.min(44, getKpm2027Week(weekStartDate)?.minggu ?? minggu))
    : Math.max(1, Math.min(44, minggu));
  const [screen, setScreen] = React.useState<'folders' | 'week' | 'break' | 'form'>('folders');
  const [openWeek, setOpenWeek] = React.useState<number>(() =>
    activeWeekIn2027 ? clampedCurrentMinggu : 1
  );
  const [openBreak, setOpenBreak] = React.useState<KpmPenggalBreak | null>(null);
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

  // Organize saved reports into 2027 KPM Minggu 1–44 folders matched strictly by calendar date
  const reportsByWeekAndDay = React.useMemo(() => {
    const map: Record<number, Partial<Record<HariPersekolahan, DutyReportRecord>>> = {};
    for (let w = 1; w <= 44; w++) {
      map[w] = {};
    }
    for (const r of reports) {
      if (!r.tarikh || !HARI_PERSEKOLAHAN.includes(r.hari)) continue;
      const repSun = getWeekStartSunday(parseDateStr(r.tarikh));
      const kpmMatch = getKpm2027Week(repSun);
      if (kpmMatch?.isSchoolWeek && kpmMatch.minggu >= 1 && kpmMatch.minggu <= 44) {
        if (!map[kpmMatch.minggu][r.hari]) {
          map[kpmMatch.minggu][r.hari] = r;
        }
      }
    }
    return map;
  }, [reports]);

  const weeksWithReports = React.useMemo(() => {
    let count = 0;
    for (let w = 1; w <= 44; w++) {
      const hasAny = HARI_PERSEKOLAHAN.some((h) =>
        hasRealDutyReportContent(reportsByWeekAndDay[w]?.[h])
      );
      if (hasAny) count++;
    }
    return count;
  }, [reportsByWeekAndDay]);

  const getHolidayLabelForWeekStart = React.useCallback(
    (sunDate: string): string => {
      const kpmW = getKpm2027Week(sunDate);
      if (kpmW?.isFullHolidayWeek && kpmW.holidayLabel) {
        return kpmW.holidayLabel;
      }
      const meta = weekMetaMap[sunDate];
      if (meta?.isCuti && isHolidayWeekLabel(meta.labelMinggu)) {
        return meta.labelMinggu.trim();
      }
      return '';
    },
    [weekMetaMap]
  );

  const getWeekStartForFolder = React.useCallback(
    (weekNum: number): string => {
      const kpmW = getKpm2027WeekByNumber(weekNum);
      if (kpmW?.weekStartDate) return kpmW.weekStartDate;
      const metaMatch = Object.values(weekMetaMap).find((wm) => wm.minggu === weekNum);
      if (metaMatch?.weekStartDate) return metaMatch.weekStartDate;
      const existingInWeek = HARI_PERSEKOLAHAN.map((h) => reportsByWeekAndDay[weekNum]?.[h]).find(
        (r): r is DutyReportRecord => Boolean(r)
      );
      if (existingInWeek) {
        return getWeekStartSunday(parseDateStr(existingInWeek.tarikh));
      }
      const weekOffsetDays = (weekNum - minggu) * 7;
      return addDaysToDateStr(weekStartDate, weekOffsetDays);
    },
    [weekMetaMap, reportsByWeekAndDay, minggu, weekStartDate]
  );

  const getHolidayLabelForFolder = React.useCallback(
    (weekNum: number): string => getHolidayLabelForWeekStart(getWeekStartForFolder(weekNum)),
    [getHolidayLabelForWeekStart, getWeekStartForFolder]
  );

  const getDayDatesForFolder = React.useCallback(
    (weekNum: number): string[] => {
      const sun = getWeekStartForFolder(weekNum);
      return HARI_PERSEKOLAHAN.map((_, i) => addDaysToDateStr(sun, i));
    },
    [getWeekStartForFolder]
  );

  const visibleWeeks = React.useMemo(() => {
    const q = folderSearch.trim().toLowerCase();
    const list: number[] = [];
    for (let w = 1; w <= 44; w++) {
      if (!q) {
        list.push(w);
        continue;
      }
      const holidayText = getHolidayLabelForFolder(w).toLowerCase();
      const folderDates = getDayDatesForFolder(w);
      const dayHolText = folderDates
        .map((d) => getKpm2027DayHoliday(d)?.name || '')
        .join(' ')
        .toLowerCase();
      const matchesWeek =
        `minggu ${w}`.includes(q) ||
        `m${w}`.includes(q) ||
        String(w) === q ||
        (holidayText && (holidayText.includes(q) || 'cuti'.includes(q))) ||
        (dayHolText && (dayHolText.includes(q) || 'cuti'.includes(q)));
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
  }, [folderSearch, reportsByWeekAndDay, getHolidayLabelForFolder, getDayDatesForFolder]);

  const visibleBreaks = React.useMemo(() => {
    const q = folderSearch.trim().toLowerCase();
    if (!q) return KPM_2027_PENGGAL_BREAKS;
    return KPM_2027_PENGGAL_BREAKS.filter(
      (b) =>
        b.label.toLowerCase().includes(q) ||
        b.note.toLowerCase().includes(q) ||
        'cuti'.includes(q)
    );
  }, [folderSearch]);

  const getSuggestedDateForSlot = React.useCallback(
    (weekNum: number, hari: HariPersekolahan): string => {
      const dayIdx = HARI_PERSEKOLAHAN.indexOf(hari);
      if (dayIdx < 0) return getDefaultSchoolDateStr();
      return addDaysToDateStr(getWeekStartForFolder(weekNum), dayIdx);
    },
    [getWeekStartForFolder]
  );

  const handleOpenWeek = (weekNum: number) => {
    setOpenBreak(null);
    setOpenWeek(Math.max(1, Math.min(44, weekNum)));
    setScreen('week');
  };

  const handleOpenBreak = (brk: KpmPenggalBreak) => {
    setOpenBreak(brk);
    setScreen('break');
  };

  const handleOpenFolderDay = (
    weekNum: number,
    hari: HariPersekolahan,
    initialMode: 'form' | 'print' = 'form',
    triggerPrint = false
  ) => {
    const clampedWeek = Math.max(1, Math.min(44, weekNum));
    const existing = reportsByWeekAndDay[clampedWeek]?.[hari];
    setOpenBreak(null);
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

  const openWeekStart = React.useMemo(
    () => getWeekStartForFolder(openWeek),
    [getWeekStartForFolder, openWeek]
  );
  const openWeekKpm = React.useMemo(() => getKpm2027Week(openWeekStart), [openWeekStart]);
  const isOpenWeekKpmFullHoliday = Boolean(openWeekKpm?.isFullHolidayWeek);
  const openWeekHolidayLabel = getHolidayLabelForWeekStart(openWeekStart);
  const isOpenWeekHoliday = Boolean(openWeekHolidayLabel);

  const activeFormWeekStart = React.useMemo(
    () => (form.tarikh ? getWeekStartSunday(parseDateStr(form.tarikh)) : weekStartDate),
    [form.tarikh, weekStartDate]
  );
  const activeFormKpmWeek = React.useMemo(
    () => getKpm2027Week(activeFormWeekStart),
    [activeFormWeekStart]
  );
  const isFormKpmFullHoliday = Boolean(activeFormKpmWeek?.isFullHolidayWeek);
  const activeFormWeekHolidayLabel = getHolidayLabelForWeekStart(activeFormWeekStart);
  const activeFormDayHoliday = React.useMemo(
    () => (form.tarikh ? getKpm2027DayHoliday(form.tarikh) : null),
    [form.tarikh]
  );
  const activeFormHolidayLabel = activeFormWeekHolidayLabel || activeFormDayHoliday?.name || '';
  const isFormHoliday = Boolean(activeFormHolidayLabel);

  const [weekLabelInput, setWeekLabelInput] = React.useState<string>(
    () => openWeekHolidayLabel || String(openWeek)
  );
  React.useEffect(() => {
    setWeekLabelInput(openWeekHolidayLabel || String(openWeek));
  }, [openWeekStart, openWeek, openWeekHolidayLabel]);

  const [formMingguInput, setFormMingguInput] = React.useState<string>(
    () => activeFormWeekHolidayLabel || String(form.minggu)
  );
  React.useEffect(() => {
    setFormMingguInput(activeFormWeekHolidayLabel || String(form.minggu));
  }, [activeFormWeekStart, form.minggu, activeFormWeekHolidayLabel]);

  const weekLabelInputChanged =
    weekLabelInput.trim() !== (openWeekHolidayLabel || String(openWeek));
  const formMingguInputChanged =
    formMingguInput.trim() !== (activeFormWeekHolidayLabel || String(form.minggu));

  const isLocked = !canEdit || isFormHoliday;
  const canEditOpenWeekLabel = canEdit && !isOpenWeekKpmFullHoliday;
  const canEditFormWeekLabel = canEdit && !isFormKpmFullHoliday && !activeFormDayHoliday;

  const handleSaveWeekLabel = async (
    targetWeekStart: string,
    fallbackMinggu: number,
    rawValue: string
  ) => {
    if (!canEdit || getKpm2027Week(targetWeekStart)?.isFullHolidayWeek) return;
    const parsed = parseWeekInput(rawValue, fallbackMinggu);
    setSavingWeekLabel(true);
    try {
      await onSaveWeekMeta({
        weekStartDate: targetWeekStart,
        minggu: parsed.minggu,
        labelMinggu: parsed.labelMinggu,
        isCuti: parsed.isCuti,
      });
      if (!parsed.isCuti) {
        if (targetWeekStart === activeFormWeekStart) {
          setForm((prev) => ({ ...prev, minggu: parsed.minggu }));
          setFormMingguInput(String(parsed.minggu));
        }
        if (targetWeekStart === openWeekStart) {
          setWeekLabelInput(String(parsed.minggu));
        }
        onToast(
          `Minggu ditetapkan kepada Minggu ${parsed.minggu}. Ruang pengisian dibuka semula.`
        );
      } else {
        if (targetWeekStart === activeFormWeekStart) {
          setFormMingguInput(parsed.labelMinggu);
        }
        if (targetWeekStart === openWeekStart) {
          setWeekLabelInput(parsed.labelMinggu);
        }
        onToast(
          `Minggu ditandakan sebagai "${parsed.labelMinggu}". Ruang pengisian kehadiran & laporan dibekukan.`
        );
      }
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal menyimpan label minggu.', 'error');
    } finally {
      setSavingWeekLabel(false);
    }
  };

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
    if (isFormHoliday) {
      onToast(`Minggu ini dibekukan (${activeFormHolidayLabel}).`, 'error');
      return;
    }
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
    if (isFormHoliday) {
      onToast(`Minggu ini dibekukan (${activeFormHolidayLabel}).`, 'error');
      return;
    }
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
    const repHoliday =
      getHolidayLabelForWeekStart(getWeekStartSunday(parseDateStr(rep.tarikh))) ||
      getKpm2027DayHoliday(rep.tarikh)?.name ||
      '';
    if (repHoliday) {
      onToast(`Tarikh ini dibekukan (${repHoliday}).`, 'error');
      return;
    }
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

  const isBlankSheet = (sheet: FormData): boolean =>
    sheet.status === 'draf' &&
    !sheet.guruBertugas1.trim() &&
    !sheet.guruBertugas2.trim() &&
    !sheet.ppmBertugas.trim() &&
    !sheet.guruTidakHadir.trim() &&
    !sheet.ppmTidakHadir.trim() &&
    !sheet.ulasanDisiplin.trim() &&
    !sheet.ulasanKebersihan.trim() &&
    !sheet.halHalLain.trim() &&
    !sheet.disediakanOleh.trim() &&
    !sheet.tahapDisiplin &&
    !sheet.tahapKebersihan &&
    sheet.jumlahKedatanganHariIni === 0;

  const buildWeekSheetList = (weekNum: number): { items: FormData[]; filledCount: number } => {
    const clampedWeek = Math.max(1, Math.min(44, weekNum));
    const weekMap = reportsByWeekAndDay[clampedWeek] || {};
    let filledCount = 0;

    const items: FormData[] = HARI_PERSEKOLAHAN.map((hari) => {
      const existing = weekMap[hari];
      if (existing) {
        filledCount++;
        return {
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
        };
      }
      const blank = buildDefaultForm(
        getSuggestedDateForSlot(clampedWeek, hari),
        settings,
        activeStudentCount
      );
      blank.hari = hari;
      blank.minggu = clampedWeek;
      return blank;
    });

    return { items, filledCount };
  };

  const handlePrint = () => {
    setPrintWeekReports(null);
    setPrintWeekHolidayLabel('');
    setScreen('form');
    setViewMode('print');
    setTimeout(() => window.print(), 150);
  };

  const handlePrintWeek = (weekNum: number) => {
    const clampedWeek = Math.max(1, Math.min(44, weekNum));
    const { items } = buildWeekSheetList(clampedWeek);
    setPrintWeekReports(items);
    setPrintWeekHolidayLabel(getHolidayLabelForFolder(clampedWeek));
    setTimeout(() => window.print(), 180);
  };

  const buildBreakWeekSheets = (sunDate: string, breakLabel: string): FormData[] =>
    HARI_PERSEKOLAHAN.map((hari, i) => {
      const dt = addDaysToDateStr(sunDate, i);
      const blank = buildDefaultForm(dt, settings, activeStudentCount);
      blank.hari = hari;
      blank.minggu = getKpm2027Week(sunDate)?.minggu ?? 1;
      blank.ulasanDisiplin = '';
      blank.ulasanKebersihan = '';
      blank.halHalLain = `${breakLabel}`;
      return blank;
    });

  const handlePrintBreakWeek = (sunDate: string, breakLabel: string) => {
    setPrintWeekReports(buildBreakWeekSheets(sunDate, breakLabel));
    setPrintWeekHolidayLabel(breakLabel);
    setTimeout(() => window.print(), 180);
  };

  const handleExportBreakWeekPdf = async (sunDate: string, breakLabel: string, idxLabel?: string) => {
    const items = buildBreakWeekSheets(sunDate, breakLabel);
    const dayLabels = getKpm2027HolidayLabels(HARI_PERSEKOLAHAN.map((_, i) => addDaysToDateStr(sunDate, i)));
    setExportingPdf(true);
    try {
      await exportWeeklyDutyReportsPdf(
        getKpm2027Week(sunDate)?.minggu ?? 1,
        items,
        idxLabel ? `${breakLabel} (${idxLabel})` : breakLabel,
        dayLabels
      );
      onToast(`PDF ${breakLabel}${idxLabel ? ` (${idxLabel})` : ''} berjaya dijana.`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal menjana fail PDF.', 'error');
    } finally {
      setExportingPdf(false);
    }
  };

  const handleExportCurrentPdf = async () => {
    setExportingPdf(true);
    try {
      await exportDutyReportPdf(form, activeFormHolidayLabel || undefined);
      onToast(
        activeFormHolidayLabel
          ? `Fail PDF Laporan ${form.hari} (${activeFormHolidayLabel}) berjaya dijana.`
          : `Fail PDF Laporan ${form.hari} (Minggu ${form.minggu}) berjaya dijana.`
      );
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal menjana fail PDF.', 'error');
    } finally {
      setExportingPdf(false);
    }
  };

  const handleExportSinglePdf = async (rep: DutyReportRecord) => {
    setExportingPdf(true);
    const repHoliday =
      getHolidayLabelForWeekStart(getWeekStartSunday(parseDateStr(rep.tarikh))) ||
      getKpm2027DayHoliday(rep.tarikh)?.name ||
      '';
    try {
      await exportDutyReportPdf(rep, repHoliday || undefined);
      onToast(
        repHoliday
          ? `Fail PDF Laporan ${rep.hari} (${repHoliday}) berjaya dijana.`
          : `Fail PDF Laporan ${rep.hari} (Minggu ${rep.minggu}) berjaya dijana.`
      );
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal menjana fail PDF.', 'error');
    } finally {
      setExportingPdf(false);
    }
  };

  const handleExportWeekPdf = async (weekNum: number = openWeek) => {
    const clampedWeek = Math.max(1, Math.min(44, weekNum));
    const { items, filledCount } = buildWeekSheetList(clampedWeek);
    const folderHoliday = getHolidayLabelForFolder(clampedWeek);
    const dayHolidayLabels = getKpm2027HolidayLabels(getDayDatesForFolder(clampedWeek));
    setExportingPdf(true);
    setExportingWeek(clampedWeek);
    try {
      await exportWeeklyDutyReportsPdf(
        clampedWeek,
        items,
        folderHoliday || undefined,
        dayHolidayLabels
      );
      onToast(
        folderHoliday
          ? `PDF ${folderHoliday} (Minggu ${clampedWeek}) berjaya dijana dengan catatan cuti.`
          : filledCount > 0
          ? `PDF Minggu ${clampedWeek} berjaya dijana (5 muka surat: ${filledCount}/5 diisi).`
          : `PDF borang Minggu ${clampedWeek} (Ahad–Khamis) berjaya dijana.`
      );
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal menjana fail PDF.', 'error');
    } finally {
      setExportingPdf(false);
      setExportingWeek(null);
    }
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

  const renderOfficialPrintSheet = (
    sheet: FormData = form,
    extraClass = '',
    holidayLabel = ''
  ) => {
    const blankSlot = isBlankSheet(sheet);
    const cleanHoliday = holidayLabel.trim();
    const isHolidaySheet = Boolean(cleanHoliday);
    const guruSlots = [sheet.guruBertugas1.trim(), sheet.guruBertugas2.trim()];
    const ppmSlots = splitNamedLines(sheet.ppmBertugas, 3);
    const guruAbsentSlots = splitNamedLines(sheet.guruTidakHadir, 3);
    const ppmAbsentSlots = splitNamedLines(sheet.ppmTidakHadir, 3);
    return (
      <div
        className={`print-sheet bg-white border border-slate-300 shadow-sm mx-auto max-w-[210mm] min-h-[297mm] print:h-[280mm] pl-8 sm:pl-[22mm] pr-4 sm:pr-[10mm] py-5 sm:py-[8mm] print:p-0 text-slate-950 flex flex-col justify-between ${extraClass}`}
      >
        <OfficialLetterhead title="LAPORAN GURU BERTUGAS MINGGUAN" />

        {isHolidaySheet && (
          <div className="mb-2.5 border border-slate-900 bg-slate-100 px-3 py-1.5 text-center text-[11px] font-bold text-slate-950 uppercase tracking-wide">
            Catatan Minggu Cuti Sekolah: {cleanHoliday}
          </div>
        )}

        {/* Section 1: Metadata Bar (Hari | Tarikh | Minggu — separate box!) */}
        <table className="w-full border border-slate-900 text-[11px] leading-snug border-collapse">
          <tbody>
            <tr>
              <td className="border border-slate-900 bg-slate-100 px-2 py-1.5 font-bold text-center w-[10%]">
                Hari
              </td>
              <td className="border border-slate-900 px-2 py-1.5 font-semibold text-center w-[15%]">
                {sheet.hari}
              </td>
              <td className="border border-slate-900 bg-slate-100 px-2 py-1.5 font-bold text-center w-[10%]">
                Tarikh
              </td>
              <td className="border border-slate-900 px-2 py-1.5 font-semibold text-center font-mono tabular-nums w-[37%]">
                {formatTarikhMelayu(sheet.tarikh)}
              </td>
              <td className="border border-slate-900 bg-slate-100 px-2 py-1.5 font-bold text-center w-[12%]">
                Minggu
              </td>
              <td className="border border-slate-900 px-2 py-1.5 font-bold text-center font-mono tabular-nums w-[16%]">
                {isHolidaySheet ? 'CUTI' : sheet.minggu}
              </td>
            </tr>
          </tbody>
        </table>

        {/* Side-by-side: Guru Bertugas (2) | PPM Bertugas (3) & Guru Tidak Hadir (3) | PPM Tidak Hadir (3) */}
        <table className="w-full border border-slate-900 border-t-0 text-[10.5px] leading-snug border-collapse table-fixed">
          <tbody>
            <tr className="bg-slate-100 font-bold text-[10px]">
              <td className="border border-slate-900 px-2.5 py-1 w-1/2 uppercase">
                Guru Bertugas (2 orang)
              </td>
              <td className="border border-slate-900 px-2.5 py-1 w-1/2 uppercase">
                PPM Bertugas (3 orang)
              </td>
            </tr>
            <tr>
              <td className="border border-slate-900 px-2.5 py-1.5 align-top">
                <div className="space-y-1.5">
                  {guruSlots.map((name, idx) => (
                    <div key={idx} className="flex items-end gap-2 min-h-[18px]">
                      <span className="font-bold text-slate-700 w-4 shrink-0">{idx + 1}.</span>
                      <span className={`flex-1 ${name ? '' : 'border-b border-dotted border-slate-400 min-h-[16px]'}`}>
                        {name}
                      </span>
                    </div>
                  ))}
                </div>
              </td>
              <td className="border border-slate-900 px-2.5 py-1.5 align-top">
                <div className="space-y-1.5">
                  {ppmSlots.map((name, idx) => (
                    <div key={idx} className="flex items-end gap-2 min-h-[18px]">
                      <span className="font-bold text-slate-700 w-4 shrink-0">{idx + 1}.</span>
                      <span className={`flex-1 ${name ? '' : 'border-b border-dotted border-slate-400 min-h-[16px]'}`}>
                        {name}
                      </span>
                    </div>
                  ))}
                </div>
              </td>
            </tr>
            <tr className="bg-slate-100 font-bold text-[10px]">
              <td className="border border-slate-900 px-2.5 py-1 w-1/2 uppercase">
                Guru Tidak Hadir / Sebab
              </td>
              <td className="border border-slate-900 px-2.5 py-1 w-1/2 uppercase">
                PPM Tidak Hadir / Sebab
              </td>
            </tr>
            <tr>
              <td className="border border-slate-900 px-2.5 py-1.5 align-top">
                <div className="space-y-1.5">
                  {guruAbsentSlots.map((name, idx) => (
                    <div key={idx} className="flex items-end gap-2 min-h-[18px]">
                      <span className="font-bold text-slate-700 w-4 shrink-0">{idx + 1}.</span>
                      <span className={`flex-1 ${name ? '' : 'border-b border-dotted border-slate-400 min-h-[16px]'}`}>
                        {name}
                      </span>
                    </div>
                  ))}
                </div>
              </td>
              <td className="border border-slate-900 px-2.5 py-1.5 align-top">
                <div className="space-y-1.5">
                  {ppmAbsentSlots.map((name, idx) => (
                    <div key={idx} className="flex items-end gap-2 min-h-[18px]">
                      <span className="font-bold text-slate-700 w-4 shrink-0">{idx + 1}.</span>
                      <span className={`flex-1 ${name ? '' : 'border-b border-dotted border-slate-400 min-h-[16px]'}`}>
                        {name}
                      </span>
                    </div>
                  ))}
                </div>
              </td>
            </tr>
          </tbody>
        </table>
        <table className="w-full border border-slate-900 border-t-0 text-[10.5px] leading-snug border-collapse table-fixed">
          <tbody>
            <tr>
              <td className="border border-slate-900 bg-slate-100 px-2.5 py-1.5 font-bold w-1/4">
                Jumlah Kehadiran Guru
              </td>
              <td className="border border-slate-900 px-2.5 py-1.5 font-mono font-semibold tabular-nums text-center w-1/4">
                {isHolidaySheet
                  ? 'CUTI'
                  : blankSlot
                  ? `______ / ${sheet.jumlahPenuhGuru}`
                  : `${sheet.jumlahKehadiranGuru} / ${sheet.jumlahPenuhGuru}`}
              </td>
              <td className="border border-slate-900 bg-slate-100 px-2.5 py-1.5 font-bold w-1/4">
                Jumlah Kehadiran PPM
              </td>
              <td className="border border-slate-900 px-2.5 py-1.5 font-mono font-semibold tabular-nums text-center w-1/4">
                {isHolidaySheet
                  ? 'CUTI'
                  : blankSlot
                  ? `______ / ${sheet.jumlahPenuhPpm}`
                  : `${sheet.jumlahKehadiranPpm} / ${sheet.jumlahPenuhPpm}`}
              </td>
            </tr>
          </tbody>
        </table>

        {/* Partition: Kedatangan Harian Pelajar */}
        <div className="mt-3">
          <div className="bg-slate-900 text-white px-3 py-1 text-[10.5px] font-bold tracking-wide uppercase">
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
                <td className="border border-slate-900 py-2 px-2 text-[15px] font-bold font-mono tabular-nums">
                  {isHolidaySheet ? 'CUTI' : '\u00A0'}
                </td>
                <td className="border border-slate-900 py-2 px-2 text-[15px] font-bold font-mono tabular-nums">
                  {isHolidaySheet ? 'CUTI' : blankSlot ? '\u00A0' : sheet.jumlahKedatanganHariIni}
                </td>
                <td className="border border-slate-900 py-2 px-2 text-[15px] font-bold font-mono tabular-nums">
                  {isHolidaySheet ? 'CUTI' : blankSlot ? '\u00A0' : sheet.jumlahPelajarTidakHadir}
                </td>
                <td className="border border-slate-900 py-2 px-2 text-[15px] font-bold font-mono tabular-nums text-blue-950">
                  {isHolidaySheet
                    ? 'CUTI'
                    : blankSlot
                    ? '%'
                    : `${sheet.peratusKehadiranPelajar.toFixed(1)}%`}
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        {/* Partition: Laporan Guru Bertugas — Spacious writing boxes */}
        <div className="mt-3">
          <div className="bg-slate-900 text-white px-3 py-1 text-[10.5px] font-bold tracking-wide uppercase">
            Laporan Guru Bertugas
          </div>
          <div className="border border-slate-900 border-t-0 divide-y divide-slate-900 text-[11px]">
            {/* 1. Disiplin Pelajar */}
            <div className="p-2.5">
              <div className="font-bold mb-1">1. Disiplin Pelajar : Ulasan</div>
              <div className="min-h-[86px] print:min-h-[24mm] border border-slate-400 p-2 whitespace-pre-wrap text-[10.5px] leading-relaxed">
                {sheet.ulasanDisiplin || (isHolidaySheet ? `Cuti Sekolah: ${cleanHoliday}` : '')}
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-x-5 gap-y-1">
                <span className="font-bold text-[10.5px]">Tahap Keseluruhan Disiplin :</span>
                {renderTickBoxes(sheet.tahapDisiplin, () => undefined, true, true)}
              </div>
            </div>

            {/* 2. Kebersihan */}
            <div className="p-2.5">
              <div className="font-bold mb-1">2. Kebersihan : Ulasan</div>
              <div className="min-h-[86px] print:min-h-[24mm] border border-slate-400 p-2 whitespace-pre-wrap text-[10.5px] leading-relaxed">
                {sheet.ulasanKebersihan || (isHolidaySheet ? `Cuti Sekolah: ${cleanHoliday}` : '')}
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-x-5 gap-y-1">
                <span className="font-bold text-[10.5px]">Tahap Kebersihan Keseluruhan Kelas :</span>
                {renderTickBoxes(sheet.tahapKebersihan, () => undefined, true, true)}
              </div>
            </div>

            {/* 3. Hal-hal lain */}
            <div className="p-2.5">
              <div className="font-bold mb-1">3. Hal-hal lain :</div>
              <div className="min-h-[88px] print:min-h-[24mm] border border-slate-400 p-2 whitespace-pre-wrap text-[10.5px] leading-relaxed">
                {sheet.halHalLain || (isHolidaySheet ? `Cuti Sekolah: ${cleanHoliday}` : '')}
              </div>
            </div>
          </div>
        </div>

        {/* Signature block — strictly outside & below Laporan Guru Bertugas box */}
        <div className="mt-5 pt-1 grid grid-cols-2 gap-10 text-[11px] print-avoid-break">
          <div>
            <div className="font-bold">Laporan disediakan oleh :</div>
            <div className="h-14 border-b border-dotted border-slate-800 mt-2" />
            <div className="mt-1.5 font-semibold">
              ({sheet.disediakanOleh || '....................................................'})
            </div>
            <div className="text-[10px] text-slate-600">Guru Bertugas PPKI</div>
          </div>

          <div>
            <div className="font-bold">Laporan Disemak oleh :</div>
            <div className="h-14 border-b border-dotted border-slate-800 mt-2" />
            <div className="mt-1.5 font-semibold">
              ({sheet.disemakOleh || '....................................................'})
            </div>
            <div className="text-[10px] text-slate-600">Penolong Kanan PPKI / Pentadbir</div>
          </div>
        </div>
      </div>
    );
  };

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
      <datalist id="laporan-week-cuti-options">
        {WEEK_HOLIDAY_SUGGESTIONS.map((item) => (
          <option key={item} value={item} />
        ))}
      </datalist>

      {/* Toolbar */}
      <div className="no-print flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-start gap-2">
          <BackToHomeButton
            label={isEn ? 'Back to Home' : 'Kembali ke Utama'}
            onClick={onGoHome}
          />

          {(screen === 'week' || screen === 'break') && (
            <button
              type="button"
              onClick={() => setScreen('folders')}
              className="h-9 inline-flex items-center justify-center gap-1.5 px-3 text-xs font-bold text-white bg-slate-700 hover:bg-slate-600 active:bg-slate-800 border-2 border-slate-700 rounded-xl shadow-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5 stroke-[2.5] shrink-0" />
              {isEn ? 'All Folders' : 'Semua Folder'}
            </button>
          )}
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3.5">
            <DieCutIconSticker variant="red" icon="report" size="sm" tilt={3} />
            <h2 className="text-xl sm:text-2xl font-bold text-[#991B1B] tracking-tight">
              {isEn ? 'Teacher on Duty Reports' : 'Laporan Guru Bertugas'}
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {screen === 'form' && (
            <div className="h-9 inline-flex items-center gap-0.5 p-0.5 bg-red-950/8 rounded-xl shrink-0">
              <button
                type="button"
                onClick={() => setViewMode('form')}
                className={`h-8 inline-flex items-center justify-center px-2.5 text-xs font-semibold rounded-lg transition-all whitespace-nowrap shrink-0 ${
                  viewMode === 'form'
                    ? 'bg-white text-[#991B1B] shadow-xs'
                    : 'text-slate-600 hover:text-[#991B1B]'
                }`}
              >
                {canEdit ? (isEn ? 'Fill' : 'Isi') : isEn ? 'View' : 'Lihat'}
              </button>
              <button
                type="button"
                onClick={() => setViewMode('print')}
                className={`h-8 inline-flex items-center justify-center px-2.5 text-xs font-semibold rounded-lg transition-all whitespace-nowrap shrink-0 ${
                  viewMode === 'print'
                    ? 'bg-white text-[#991B1B] shadow-xs'
                    : 'text-slate-600 hover:text-[#991B1B]'
                }`}
              >
                Pratonton
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => exportDutyReportsExcel(reports)}
            className="h-9 inline-flex items-center justify-center gap-1.5 px-3 text-xs font-semibold text-slate-700 bg-white/90 border border-slate-200 hover:bg-red-50/70 hover:border-red-200 rounded-xl shadow-xs whitespace-nowrap shrink-0"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
            Excel
          </button>

          {screen === 'folders' && (
            <button
              type="button"
              onClick={() => handleOpenWeek(clampedCurrentMinggu)}
              className="h-9 inline-flex items-center justify-center gap-1.5 px-3 text-xs font-semibold text-white bg-[#991B1B] hover:bg-red-800 rounded-xl shadow-sm whitespace-nowrap shrink-0"
            >
              <FolderOpen className="w-3.5 h-3.5 shrink-0" />
              Minggu {clampedCurrentMinggu}
            </button>
          )}

          {screen === 'week' && (
            <>
              <button
                type="button"
                disabled={exportingPdf}
                onClick={() => handleExportWeekPdf(openWeek)}
                className="h-9 inline-flex items-center justify-center gap-1.5 px-3 text-xs font-semibold text-[#991B1B] bg-white/90 border border-red-200 hover:bg-red-50 rounded-xl shadow-xs whitespace-nowrap shrink-0 disabled:opacity-60"
              >
                <FileDown className="w-3.5 h-3.5 shrink-0" />
                {exportingWeek === openWeek ? 'Menjana...' : `PDF M${openWeek}`}
              </button>
              <button
                type="button"
                onClick={() => handlePrintWeek(openWeek)}
                className="h-9 inline-flex items-center justify-center gap-1.5 px-3 text-xs font-semibold text-white bg-[#991B1B] hover:bg-red-800 rounded-xl shadow-sm whitespace-nowrap shrink-0"
              >
                <Printer className="w-3.5 h-3.5 shrink-0" />
                Cetak M{openWeek}
              </button>
            </>
          )}

          {screen === 'form' && (
            <>
              <button
                type="button"
                disabled={exportingPdf}
                onClick={handleExportCurrentPdf}
                className="h-9 inline-flex items-center justify-center gap-1.5 px-3 text-xs font-semibold text-slate-700 bg-white/90 border border-slate-200 hover:bg-red-50/70 hover:border-red-200 rounded-xl shadow-xs whitespace-nowrap shrink-0 disabled:opacity-60"
              >
                <FileDown className="w-3.5 h-3.5 text-[#991B1B] shrink-0" />
                {exportingPdf ? 'Menjana...' : 'PDF'}
              </button>
              <button
                type="button"
                onClick={handlePrint}
                className="h-9 inline-flex items-center justify-center gap-1.5 px-3 text-xs font-semibold text-white bg-[#991B1B] hover:bg-red-800 rounded-xl shadow-sm whitespace-nowrap shrink-0"
              >
                <Printer className="w-3.5 h-3.5 shrink-0" />
                Cetak A4
              </button>
            </>
          )}
          </div>
        </div>
      </div>

      {/* LEVEL 1: Folder Grid Only (Minggu 1 – Minggu 44) */}
      {screen === 'folders' && (
        <div className="no-print space-y-4">
          <div className="apple-card rounded-2xl p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={folderSearch}
                onChange={(e) => setFolderSearch(e.target.value)}
                placeholder="Cari minggu, cuti (cth: Penggal 1) atau guru bertugas..."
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
                <span className="w-2.5 h-2.5 rounded-sm bg-sky-500" />
                Minggu Cuti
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

          {visibleWeeks.length === 0 && visibleBreaks.length === 0 ? (
            <div className="apple-card rounded-3xl p-10 text-center space-y-2">
              <Folder className="w-10 h-10 text-slate-300 mx-auto" />
              <p className="text-sm font-semibold text-slate-700">
                Tiada folder minggu sepadan dengan &ldquo;{folderSearch}&rdquo;.
              </p>
              <div className="flex flex-wrap items-center justify-center gap-1.5 pt-2">
                <BackToHomeButton onClick={onGoHome} />
                <button
                  type="button"
                  onClick={() => setFolderSearch('')}
                  className="h-9 inline-flex items-center justify-center px-3 text-xs font-semibold text-white bg-[#991B1B] hover:bg-red-800 rounded-xl shadow-xs whitespace-nowrap cursor-pointer"
                >
                  Papar semua folder
                </button>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 gap-3.5">
              {visibleWeeks.map((weekNum) => {
                const weekMap = reportsByWeekAndDay[weekNum] || {};
                const folderDates = getDayDatesForFolder(weekNum);
                const partialHolidayCount = folderDates.filter((d) =>
                  Boolean(getKpm2027DayHoliday(d))
                ).length;
                const filledCount = HARI_PERSEKOLAHAN.filter((h) =>
                  hasRealDutyReportContent(weekMap[h])
                ).length;
                const verifiedCount = HARI_PERSEKOLAHAN.filter(
                  (h) => hasRealDutyReportContent(weekMap[h]) && weekMap[h]?.status === 'disahkan'
                ).length;
                const isComplete = filledCount === 5;
                const isAllVerified = verifiedCount === 5;
                const isCurrent = activeWeekIn2027 && weekNum === clampedCurrentMinggu;
                const holidayLabel = getHolidayLabelForFolder(weekNum);
                const isHolidayFolder = Boolean(holidayLabel);
                const breaksAfter = visibleBreaks.filter((b) => b.afterWeek === weekNum);

                return (
                  <React.Fragment key={weekNum}>
                    <div
                      className={`group apple-card apple-card-hover rounded-2xl p-4 text-left flex flex-col justify-between gap-3 transition-all ${
                        isHolidayFolder
                          ? 'bg-sky-50/55 border-sky-200'
                          : isCurrent
                          ? 'ring-2 ring-[#991B1B]/35 bg-white'
                          : ''
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => handleOpenWeek(weekNum)}
                        className="text-left flex flex-col gap-3 focus:outline-none active:scale-[0.99] transition-transform"
                      >
                        <div className="flex items-start justify-between gap-2 w-full">
                          <div
                            className={`w-11 h-11 rounded-2xl flex items-center justify-center transition-colors ${
                              isHolidayFolder
                                ? 'bg-sky-100 text-sky-700'
                                : isAllVerified
                                ? 'bg-emerald-50 text-emerald-700'
                                : isCurrent
                                ? 'bg-red-50 text-[#991B1B]'
                                : filledCount > 0
                                ? 'bg-amber-50 text-amber-600'
                                : 'bg-slate-100/90 text-slate-400 group-hover:bg-red-50/70 group-hover:text-[#991B1B]'
                            }`}
                          >
                            {isHolidayFolder ? (
                              <Lock className="w-5 h-5" />
                            ) : isComplete ? (
                              <FolderOpen className="w-6 h-6" />
                            ) : (
                              <Folder className="w-6 h-6" />
                            )}
                          </div>

                          {isHolidayFolder ? (
                            <span className="text-[10px] font-bold text-sky-800 bg-sky-100 border border-sky-200/80 px-2 py-0.5 rounded-lg">
                              Cuti
                            </span>
                          ) : isCurrent ? (
                            <span className="text-[10px] font-bold text-[#991B1B] bg-red-50 border border-red-200/80 px-2 py-0.5 rounded-lg">
                              Semasa
                            </span>
                          ) : isAllVerified ? (
                            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-1" />
                          ) : (
                            <ChevronRight className="w-4 h-4 text-slate-300 group-hover:text-[#991B1B] group-hover:translate-x-0.5 transition-all shrink-0 mt-1" />
                          )}
                        </div>

                        <div className="w-full">
                          <div className="text-base font-bold text-slate-900 group-hover:text-[#991B1B] transition-colors">
                            Minggu {weekNum}
                          </div>
                          <div className="text-[11px] font-mono text-slate-500 mt-0.5 tabular-nums">
                            {formatTarikhPendek(folderDates[0])} – {formatTarikhPendek(folderDates[4])} 2027
                          </div>
                          <div
                            className={`text-xs mt-0.5 tabular-nums truncate ${
                              isHolidayFolder
                                ? 'text-sky-800 font-semibold'
                                : partialHolidayCount > 0
                                ? 'text-sky-700 font-medium'
                                : 'text-slate-500'
                            }`}
                            title={isHolidayFolder ? holidayLabel : undefined}
                          >
                            {isHolidayFolder
                              ? holidayLabel
                              : isAllVerified
                              ? 'Lengkap & disemak'
                              : filledCount > 0
                              ? `${filledCount}/5 diisi${partialHolidayCount > 0 ? ` · ${partialHolidayCount} cuti` : ''}`
                              : partialHolidayCount > 0
                              ? `${partialHolidayCount} hari cuti KPM`
                              : 'Ahad – Khamis'}
                          </div>
                        </div>

                        <div className="space-y-1.5 w-full">
                          <div className="grid grid-cols-5 gap-1">
                            {HARI_PERSEKOLAHAN.map((h, i) => {
                              const rep = weekMap[h];
                              const isFilledRep = hasRealDutyReportContent(rep);
                              const dayHol = getKpm2027DayHoliday(folderDates[i]);
                              const isDayFrozen = isHolidayFolder || Boolean(dayHol);
                              return (
                                <span
                                  key={h}
                                  title={
                                    isHolidayFolder
                                      ? `${h}: ${holidayLabel}`
                                      : dayHol
                                      ? `${h} (${formatTarikhPendek(folderDates[i])}): ${dayHol.name}`
                                      : `${h} (${formatTarikhPendek(folderDates[i])}): ${
                                          isFilledRep && rep
                                            ? rep.status === 'disahkan'
                                              ? 'Disemak / Dihantar'
                                              : 'Menunggu Semakan'
                                            : 'Belum diisi'
                                        }`
                                  }
                                  className={`h-1.5 rounded-full transition-colors ${
                                    isDayFrozen
                                      ? 'bg-sky-400'
                                      : isFilledRep && rep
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
                            <span className={isHolidayFolder ? 'text-sky-700' : 'text-slate-400'}>
                              {isHolidayFolder ? 'CUTI SEKOLAH' : 'AHA–KHA'}
                            </span>
                            <span
                              className={`font-bold ${
                                isHolidayFolder
                                  ? 'text-sky-700'
                                  : isAllVerified
                                  ? 'text-emerald-700'
                                  : filledCount > 0
                                  ? 'text-amber-700'
                                  : 'text-slate-400'
                              }`}
                            >
                              {isHolidayFolder ? 'BEKU' : `${filledCount}/5`}
                            </span>
                          </div>
                        </div>
                      </button>

                      <div className="pt-2.5 border-t border-slate-100 grid grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          disabled={exportingPdf}
                          onClick={() => handleExportWeekPdf(weekNum)}
                          title={
                            isHolidayFolder
                              ? `Muat turun PDF ${holidayLabel} (Minggu ${weekNum})`
                              : `Muat turun PDF Laporan Minggu ${weekNum}`
                          }
                          aria-label={`Muat turun PDF Minggu ${weekNum}`}
                          className="h-8 inline-flex items-center justify-center gap-1 px-2 text-[11px] font-semibold text-[#991B1B] bg-red-50/70 hover:bg-red-100/80 border border-red-200/70 rounded-lg transition-colors disabled:opacity-60 whitespace-nowrap"
                        >
                          <FileDown className="w-3.5 h-3.5 shrink-0" />
                          {exportingWeek === weekNum ? '...' : 'PDF'}
                        </button>
                        <button
                          type="button"
                          onClick={() => handlePrintWeek(weekNum)}
                          title={
                            isHolidayFolder
                              ? `Cetak A4 ${holidayLabel} (Minggu ${weekNum})`
                              : `Cetak A4 Laporan Minggu ${weekNum}`
                          }
                          aria-label={`Cetak Minggu ${weekNum}`}
                          className="h-8 inline-flex items-center justify-center gap-1 px-2 text-[11px] font-semibold text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200/80 rounded-lg transition-colors whitespace-nowrap"
                        >
                          <Printer className="w-3.5 h-3.5 shrink-0" />
                          Cetak
                        </button>
                      </div>
                    </div>

                    {breaksAfter.map((brk) => (
                      <div
                        key={brk.id}
                        className="group apple-card apple-card-hover rounded-2xl p-4 text-left flex flex-col justify-between gap-3 bg-sky-50/80 border-sky-300/90"
                      >
                        <button
                          type="button"
                          onClick={() => handleOpenBreak(brk)}
                          className="text-left flex flex-col gap-3 focus:outline-none active:scale-[0.99] transition-transform"
                        >
                          <div className="flex items-start justify-between gap-2 w-full">
                            <div className="w-11 h-11 rounded-2xl flex items-center justify-center bg-sky-100 text-sky-800 border border-sky-200">
                              <Lock className="w-5 h-5" />
                            </div>
                            <span className="text-[10px] font-bold text-sky-900 bg-sky-100 border border-sky-300 px-2 py-0.5 rounded-lg">
                              Cuti KPM
                            </span>
                          </div>
                          <div className="w-full">
                            <div className="text-sm font-bold text-sky-950 leading-snug">
                              {brk.label}
                            </div>
                            <div className="text-[11px] font-mono text-sky-800 mt-0.5 tabular-nums">
                              {formatTarikhPendek(brk.startDate)} – {formatTarikhPendek(brk.endDate)} 2027
                            </div>
                            <div className="text-xs text-sky-700 mt-1 line-clamp-2">
                              {brk.note}
                            </div>
                          </div>
                          <div className="space-y-1.5 w-full">
                            <div className="grid grid-cols-5 gap-1">
                              {HARI_PERSEKOLAHAN.map((h) => (
                                <span key={h} className="h-1.5 rounded-full bg-sky-400" />
                              ))}
                            </div>
                            <div className="flex items-center justify-between text-[11px] font-mono tabular-nums">
                              <span className="text-sky-700">
                                {brk.weekStartDates.length} MINGGU
                              </span>
                              <span className="font-bold text-sky-800">BEKU</span>
                            </div>
                          </div>
                        </button>
                        <div className="pt-2.5 border-t border-sky-200/70 grid grid-cols-2 gap-1.5">
                          <button
                            type="button"
                            disabled={exportingPdf}
                            onClick={() =>
                              handleExportBreakWeekPdf(
                                brk.weekStartDates[0],
                                brk.label,
                                brk.weekStartDates.length > 1 ? `M1/${brk.weekStartDates.length}` : undefined
                              )
                            }
                            className="h-8 inline-flex items-center justify-center gap-1 px-2 text-[11px] font-semibold text-sky-900 bg-white hover:bg-sky-100 border border-sky-200 rounded-lg transition-colors disabled:opacity-60 whitespace-nowrap"
                          >
                            <FileDown className="w-3.5 h-3.5 shrink-0" />
                            PDF
                          </button>
                          <button
                            type="button"
                            onClick={() => handlePrintBreakWeek(brk.weekStartDates[0], brk.label)}
                            className="h-8 inline-flex items-center justify-center gap-1 px-2 text-[11px] font-semibold text-sky-900 bg-white hover:bg-sky-100 border border-sky-200 rounded-lg transition-colors whitespace-nowrap"
                          >
                            <Printer className="w-3.5 h-3.5 shrink-0" />
                            Cetak
                          </button>
                        </div>
                      </div>
                    ))}
                  </React.Fragment>
                );
              })}

              {/* Show matching Cuti Penggal breaks even if no school week matched search */}
              {visibleBreaks
                .filter((b) => !visibleWeeks.includes(b.afterWeek))
                .map((brk) => (
                  <div
                    key={brk.id}
                    className="group apple-card apple-card-hover rounded-2xl p-4 text-left flex flex-col justify-between gap-3 bg-sky-50/80 border-sky-300/90"
                  >
                    <button
                      type="button"
                      onClick={() => handleOpenBreak(brk)}
                      className="text-left flex flex-col gap-3 focus:outline-none"
                    >
                      <div className="flex items-start justify-between gap-2 w-full">
                        <div className="w-11 h-11 rounded-2xl flex items-center justify-center bg-sky-100 text-sky-800 border border-sky-200">
                          <Lock className="w-5 h-5" />
                        </div>
                        <span className="text-[10px] font-bold text-sky-900 bg-sky-100 border border-sky-300 px-2 py-0.5 rounded-lg">
                          Cuti KPM
                        </span>
                      </div>
                      <div className="w-full">
                        <div className="text-sm font-bold text-sky-950 leading-snug">
                          {brk.label}
                        </div>
                        <div className="text-[11px] font-mono text-sky-800 mt-0.5 tabular-nums">
                          {formatTarikhPendek(brk.startDate)} – {formatTarikhPendek(brk.endDate)} 2027
                        </div>
                        <div className="text-xs text-sky-700 mt-1">{brk.note}</div>
                      </div>
                    </button>
                    <div className="pt-2.5 border-t border-sky-200/70 grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        disabled={exportingPdf}
                        onClick={() => handleExportBreakWeekPdf(brk.weekStartDates[0], brk.label)}
                        className="h-8 inline-flex items-center justify-center gap-1 px-2 text-[11px] font-semibold text-sky-900 bg-white hover:bg-sky-100 border border-sky-200 rounded-lg transition-colors disabled:opacity-60 whitespace-nowrap"
                      >
                        <FileDown className="w-3.5 h-3.5 shrink-0" />
                        PDF
                      </button>
                      <button
                        type="button"
                        onClick={() => handlePrintBreakWeek(brk.weekStartDates[0], brk.label)}
                        className="h-8 inline-flex items-center justify-center gap-1 px-2 text-[11px] font-semibold text-sky-900 bg-white hover:bg-sky-100 border border-sky-200 rounded-lg transition-colors whitespace-nowrap"
                      >
                        <Printer className="w-3.5 h-3.5 shrink-0" />
                        Cetak
                      </button>
                    </div>
                  </div>
                ))}
            </div>
          )}

          <div className="pt-2 flex justify-start">
            <BackToHomeButton onClick={onGoHome} />
          </div>
        </div>
      )}

      {/* LEVEL 2B: Inside a Cuti Penggal Break Folder (Frozen Weeks) */}
      {screen === 'break' && openBreak && (
        <div className="no-print max-w-4xl mx-auto">
          <div className="apple-card rounded-3xl overflow-hidden border-sky-200">
            <div className="h-1.5 bg-gradient-to-r from-sky-600 via-sky-500 to-cyan-400" />
            <div className="px-5 py-4 border-b border-sky-200 bg-sky-50/70 flex items-center gap-3">
              <div className="w-11 h-11 rounded-2xl bg-white border border-sky-200 text-sky-700 flex items-center justify-center shrink-0">
                <Lock className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-sky-950">{openBreak.label}</h3>
                <p className="text-xs text-sky-800 mt-0.5 tabular-nums">
                  {formatTarikhMelayu(openBreak.startDate)} hingga {formatTarikhMelayu(openBreak.endDate)} · {openBreak.note}
                </p>
              </div>
            </div>
            <div className="p-4 sm:p-6 space-y-3">
              <div className="flex items-start gap-2.5 p-3.5 bg-sky-50 border border-sky-200 rounded-2xl text-xs text-sky-950">
                <Lock className="w-4 h-4 text-sky-700 shrink-0 mt-0.5" />
                <div>
                  <strong>Cuti Rasmi Kalendar Akademik KPM 2027 (Kumpulan A — Kedah).</strong>{' '}
                  Ruang pengisian Laporan Guru Bertugas dan Rekod Kehadiran Murid dibekukan sepanjang tempoh cuti ini. Muat turun PDF atau cetak A4 akan memaparkan catatan cuti ini.
                </div>
              </div>
              {openBreak.weekStartDates.map((ws, idx) => {
                const we = addDaysToDateStr(ws, 4);
                const idxLabel =
                  openBreak.weekStartDates.length > 1
                    ? `Minggu Cuti ${idx + 1}/${openBreak.weekStartDates.length}`
                    : 'Minggu Cuti';
                return (
                  <div
                    key={ws}
                    className="rounded-2xl border border-sky-200 bg-sky-50/40 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-sky-950">{idxLabel}</span>
                        <span className="text-[11px] font-bold text-sky-800 bg-sky-100 border border-sky-200 px-2 py-0.5 rounded-lg">
                          BEKU
                        </span>
                      </div>
                      <p className="text-xs font-mono text-sky-800 mt-1 tabular-nums">
                        Ahad, {formatTarikhMelayu(ws)} – Khamis, {formatTarikhMelayu(we)}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        disabled={exportingPdf}
                        onClick={() =>
                          handleExportBreakWeekPdf(
                            ws,
                            openBreak.label,
                            openBreak.weekStartDates.length > 1
                              ? `M${idx + 1}/${openBreak.weekStartDates.length}`
                              : undefined
                          )
                        }
                        className="h-9 inline-flex items-center justify-center gap-1.5 px-3 text-xs font-semibold rounded-xl bg-white border border-sky-200 text-sky-900 hover:bg-sky-100 disabled:opacity-60 whitespace-nowrap shrink-0"
                      >
                        <FileDown className="w-3.5 h-3.5 shrink-0" />
                        PDF
                      </button>
                      <button
                        type="button"
                        onClick={() => handlePrintBreakWeek(ws, openBreak.label)}
                        className="h-9 inline-flex items-center justify-center gap-1.5 px-3 text-xs font-semibold rounded-xl bg-sky-700 text-white hover:bg-sky-800 whitespace-nowrap shrink-0"
                      >
                        <Printer className="w-3.5 h-3.5 shrink-0" />
                        Cetak A4
                      </button>
                    </div>
                  </div>
                );
              })}
              <div className="pt-3 border-t border-sky-200/80 flex items-center gap-1.5 flex-wrap">
                <BackToHomeButton onClick={onGoHome} />
                <button
                  type="button"
                  onClick={() => setScreen('folders')}
                  className="h-9 inline-flex items-center justify-center gap-1.5 px-3 text-xs font-bold text-white bg-slate-700 hover:bg-slate-600 active:bg-slate-800 border-2 border-slate-700 rounded-xl shadow-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5 stroke-[2.5] shrink-0" />
                  Semua Folder
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* LEVEL 2: Inside a Folder (5 Daily Reports: Ahad – Khamis) */}
      {screen === 'week' && (
        <div className="no-print max-w-4xl mx-auto">
          <div className="apple-card rounded-3xl overflow-hidden">
            <div className="h-1.5 bg-gradient-to-r from-[#991B1B] via-red-600 to-rose-500" />

            {/* Folder Header & Week Navigation */}
            <div className="px-5 py-4 border-b border-slate-200/80 bg-red-50/35 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div
                    className={`w-11 h-11 rounded-2xl bg-white border flex items-center justify-center shadow-xs shrink-0 ${
                      isOpenWeekHoliday
                        ? 'border-sky-200 text-sky-700'
                        : 'border-red-200/80 text-[#991B1B]'
                    }`}
                  >
                    {isOpenWeekHoliday ? (
                      <Lock className="w-5 h-5" />
                    ) : (
                      <FolderOpen className="w-6 h-6" />
                    )}
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-lg font-bold text-slate-900">
                        Minggu {openWeek}
                      </h3>
                      {isOpenWeekHoliday ? (
                        <span className="text-[10px] font-bold text-sky-900 bg-sky-100 border border-sky-200 px-2 py-0.5 rounded-lg">
                          {openWeekHolidayLabel}
                        </span>
                      ) : (
                        openWeek === clampedCurrentMinggu && (
                          <span className="text-[10px] font-bold text-[#991B1B] bg-red-100 px-2 py-0.5 rounded-lg">
                            Minggu Semasa
                          </span>
                        )
                      )}
                    </div>
                    <p className="text-xs text-slate-600 tabular-nums mt-0.5">
                      {isOpenWeekHoliday
                        ? 'Minggu cuti sekolah — ruang pengisian laporan & kehadiran dibekukan'
                        : `${openWeekFilled}/5 laporan diisi · ${openWeekVerified} disemak / dihantar · Ahad hingga Khamis`}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    disabled={openWeek <= 1}
                    onClick={() => handleOpenWeek(openWeek - 1)}
                    className="h-9 inline-flex items-center justify-center gap-1 px-3 rounded-xl bg-white border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-red-50 hover:border-red-200 hover:text-[#991B1B] disabled:opacity-40 disabled:pointer-events-none whitespace-nowrap"
                  >
                    <ChevronLeft className="w-3.5 h-3.5 shrink-0" />
                    M{Math.max(1, openWeek - 1)}
                  </button>
                  <button
                    type="button"
                    disabled={openWeek >= 44}
                    onClick={() => handleOpenWeek(openWeek + 1)}
                    className="h-9 inline-flex items-center justify-center gap-1 px-3 rounded-xl bg-white border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-red-50 hover:border-red-200 hover:text-[#991B1B] disabled:opacity-40 disabled:pointer-events-none whitespace-nowrap"
                  >
                    M{Math.min(44, openWeek + 1)}
                    <ChevronRight className="w-3.5 h-3.5 shrink-0" />
                  </button>
                </div>
              </div>

              {/* Manual Minggu / Cuti Editor (locked on official KPM 2027 full holiday weeks) */}
              {canEditOpenWeekLabel && (
                <div className="pt-2.5 border-t border-red-200/50 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                  <label
                    htmlFor="folder-week-label-input"
                    className="text-xs font-semibold text-slate-700"
                  >
                    Label Minggu / Cuti Sekolah (cth: 12 atau Cuti Peristiwa):
                  </label>
                  <div className="flex items-center gap-1.5 w-full sm:w-auto">
                    <input
                      id="folder-week-label-input"
                      type="text"
                      list="laporan-week-cuti-options"
                      maxLength={MAX_LENGTHS.labelMinggu}
                      value={weekLabelInput}
                      onChange={(e) => setWeekLabelInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          void handleSaveWeekLabel(openWeekStart, openWeek, weekLabelInput);
                        }
                      }}
                      placeholder="Nombor minggu atau nama cuti..."
                      className="flex-1 sm:w-56 h-9 px-3 text-xs font-semibold bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#991B1B]"
                    />
                    <button
                      type="button"
                      disabled={savingWeekLabel || !weekLabelInputChanged}
                      onClick={() => handleSaveWeekLabel(openWeekStart, openWeek, weekLabelInput)}
                      className="h-9 inline-flex items-center justify-center px-3 text-xs font-semibold rounded-xl bg-[#991B1B] text-white hover:bg-red-800 disabled:opacity-45 whitespace-nowrap shrink-0"
                    >
                      {savingWeekLabel ? '...' : 'Simpan'}
                    </button>
                  </div>
                </div>
              )}
            </div>

            {isOpenWeekHoliday && (
              <div className="mx-4 sm:mx-6 mt-4 flex items-start gap-2.5 p-3.5 bg-sky-50 border border-sky-200 rounded-2xl text-xs text-sky-950">
                <Lock className="w-4 h-4 text-sky-700 shrink-0 mt-0.5" />
                <div>
                  <strong>Minggu Cuti Sekolah: {openWeekHolidayLabel}.</strong>{' '}
                  Ruang pengisian Laporan Guru Bertugas dan Rekod Kehadiran Murid bagi minggu ini telah dibekukan. Cetakan A4 dan muat turun PDF akan memaparkan catatan cuti ini.
                  {isOpenWeekKpmFullHoliday ? (
                    ' (Tetapan rasmi Kalendar Akademik KPM 2027 Kumpulan A — Negeri Kedah).'
                  ) : (
                    <>
                      {' '}
                      Taip semula nombor minggu (cth: <strong>{openWeek}</strong>) dan tekan <strong>Simpan</strong> untuk membuka semula.
                    </>
                  )}
                </div>
              </div>
            )}

            {/* Ahad – Khamis Report Rows */}
            <div className="p-4 sm:p-6 space-y-3">
              {HARI_PERSEKOLAHAN.map((hari) => {
                const rep = openWeekMap[hari];
                const suggestedDate = rep ? rep.tarikh : getSuggestedDateForSlot(openWeek, hari);
                const kpmDayHol = getKpm2027DayHoliday(suggestedDate);
                const isDayHoliday = isOpenWeekHoliday || Boolean(kpmDayHol);
                const isVerified = rep?.status === 'disahkan';
                const teacherSummary = rep
                  ? [rep.guruBertugas1, rep.guruBertugas2].filter(Boolean).join(', ')
                  : '';

                return (
                  <div
                    key={`${openWeek}-${hari}`}
                    className={`rounded-2xl border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 transition-all ${
                      isDayHoliday
                        ? 'bg-sky-50/55 border-sky-200'
                        : isVerified
                        ? 'bg-emerald-50/35 border-emerald-200/90 hover:border-emerald-300'
                        : rep
                        ? 'bg-white border-amber-200/90 hover:border-amber-300 shadow-xs'
                        : 'bg-white/75 border-dashed border-slate-300 hover:border-red-300 hover:bg-white'
                    }`}
                  >
                    <div className="flex items-start sm:items-center gap-3.5 min-w-0">
                      <div
                        className={`w-12 h-12 rounded-2xl flex flex-col items-center justify-center font-mono text-xs font-bold shrink-0 ${
                          isDayHoliday
                            ? 'bg-sky-600 text-white'
                            : isVerified
                            ? 'bg-emerald-600 text-white'
                            : rep
                            ? 'bg-amber-500 text-white'
                            : 'bg-slate-100 text-slate-500'
                        }`}
                      >
                        {isDayHoliday ? <Lock className="w-4 h-4" /> : dayShortMap[hari]}
                      </div>

                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                          <span className="text-base font-bold text-slate-900">{hari}</span>
                          <span className="text-xs font-mono text-slate-500 tabular-nums">
                            {formatTarikhMelayu(suggestedDate)}
                          </span>
                          <span
                            className={`text-[11px] font-semibold px-2 py-0.5 rounded-lg ${
                              isDayHoliday
                                ? 'bg-sky-100 text-sky-900 border border-sky-200'
                                : isVerified
                                ? 'bg-emerald-100 text-emerald-800'
                                : rep
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-slate-100 text-slate-500'
                            }`}
                          >
                            {isDayHoliday
                              ? 'CUTI (Dibekukan)'
                              : isVerified
                              ? 'Disemak / Dihantar'
                              : rep
                              ? 'Menunggu Semakan'
                              : 'Belum diisi'}
                          </span>
                        </div>

                        {isDayHoliday ? (
                          <p className="mt-1 text-xs font-medium text-sky-800">
                            {openWeekHolidayLabel || kpmDayHol?.name} — ruang pengisian dibekukan.
                          </p>
                        ) : rep ? (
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

                    <div className="flex items-center gap-1.5 flex-wrap sm:flex-nowrap sm:shrink-0">
                      {rep && canEdit && !isDayHoliday && (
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
                          className={`h-9 inline-flex items-center justify-center gap-1.5 px-2.5 text-xs font-semibold rounded-xl border transition-all whitespace-nowrap shrink-0 disabled:opacity-60 ${
                            isVerified
                              ? 'bg-emerald-600 border-emerald-600 text-white hover:bg-emerald-700 shadow-xs'
                              : 'bg-white border-emerald-300 text-emerald-800 hover:bg-emerald-50'
                          }`}
                        >
                          <span
                            className={`w-3.5 h-3.5 rounded-sm border flex items-center justify-center shrink-0 ${
                              isVerified
                                ? 'bg-white border-white text-emerald-700'
                                : 'border-emerald-500 bg-white'
                            }`}
                          >
                            {isVerified && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                          </span>
                          {togglingId === rep.id
                            ? '...'
                            : isVerified
                            ? 'Disemak'
                            : 'Semak'}
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => handleOpenFolderDay(openWeek, hari, 'form')}
                        className={`h-9 inline-flex items-center justify-center gap-1 px-2.5 text-xs font-semibold rounded-xl transition-all whitespace-nowrap shrink-0 ${
                          isDayHoliday || rep
                            ? 'bg-white border border-slate-200 text-slate-800 hover:bg-red-50 hover:border-red-200 hover:text-[#991B1B]'
                            : 'bg-[#991B1B] text-white hover:bg-red-800 shadow-xs'
                        }`}
                      >
                        {!rep && !isDayHoliday && <Plus className="w-3.5 h-3.5 shrink-0" />}
                        {isDayHoliday
                          ? 'Lihat'
                          : rep
                          ? canEdit
                            ? 'Edit'
                            : 'Lihat'
                          : canEdit
                          ? 'Isi'
                          : 'Lihat'}
                      </button>

                      {rep && (
                        <>
                          <button
                            type="button"
                            disabled={exportingPdf}
                            onClick={() => handleExportSinglePdf(rep)}
                            className="h-9 inline-flex items-center justify-center gap-1 px-2.5 text-xs font-semibold rounded-xl bg-white border border-slate-200 text-slate-700 hover:bg-red-50 hover:border-red-200 hover:text-[#991B1B] transition-all whitespace-nowrap shrink-0 disabled:opacity-60"
                          >
                            <FileDown className="w-3.5 h-3.5 text-[#991B1B] shrink-0" />
                            PDF
                          </button>
                          <button
                            type="button"
                            onClick={() => handleOpenFolderDay(openWeek, hari, 'print', true)}
                            className="h-9 inline-flex items-center justify-center gap-1 px-2.5 text-xs font-semibold rounded-xl bg-white border border-red-200 text-[#991B1B] hover:bg-red-50 transition-all whitespace-nowrap shrink-0"
                          >
                            <Printer className="w-3.5 h-3.5 shrink-0" />
                            Cetak
                          </button>
                        </>
                      )}

                      {rep && isAdmin && (
                        <button
                          type="button"
                          onClick={() => handleDelete(rep.id)}
                          className="h-9 w-9 inline-flex items-center justify-center rounded-xl bg-white border border-slate-200 text-slate-400 hover:text-red-700 hover:bg-red-50 hover:border-red-200 transition-all shrink-0"
                          title={`Padam laporan ${hari}`}
                          aria-label={`Padam laporan ${hari}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
              <div className="pt-3 border-t border-slate-200/80 flex items-center gap-1.5 flex-wrap">
                <BackToHomeButton onClick={onGoHome} />
                <button
                  type="button"
                  onClick={() => setScreen('folders')}
                  className="h-9 inline-flex items-center justify-center gap-1.5 px-3 text-xs font-bold text-white bg-slate-700 hover:bg-slate-600 active:bg-slate-800 border-2 border-slate-700 rounded-xl shadow-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5 stroke-[2.5] shrink-0" />
                  Semua Folder
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Breadcrumb & Ahad–Khamis Quick Switcher (shown in Level 3: Form & Print Preview) */}
      {screen === 'form' && (
        <div className="no-print max-w-4xl mx-auto apple-card rounded-2xl p-3 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <BackToHomeButton compact onClick={onGoHome} />
            <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <button
              type="button"
              onClick={() => setScreen('folders')}
              className="h-8 inline-flex items-center justify-center gap-1 px-2.5 text-[11px] rounded-lg font-bold text-white bg-slate-700 hover:bg-slate-600 border-2 border-slate-700 shadow-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ArrowLeft className="w-3 h-3 stroke-[2.5] shrink-0" />
              Semua Folder
            </button>
            <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <button
              type="button"
              onClick={() => setScreen('week')}
              className="h-8 inline-flex items-center justify-center px-2.5 text-[11px] rounded-lg font-bold text-white bg-[#991B1B] hover:bg-red-800 border-2 border-[#991B1B] shadow-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Minggu {openWeek}
            </button>
            <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <span className="h-8 inline-flex items-center px-1.5 text-[11px] font-bold text-[#991B1B] whitespace-nowrap">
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
                  className={`h-8 inline-flex items-center justify-center gap-1.5 px-2.5 rounded-lg text-[11px] font-semibold transition-all whitespace-nowrap shrink-0 ${
                    isActiveDay
                      ? 'bg-[#991B1B] text-white shadow-xs'
                      : 'bg-slate-100/80 text-slate-700 hover:bg-red-50 hover:text-[#991B1B]'
                  }`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full shrink-0 ${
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

            {isFormHoliday ? (
              <div className="flex items-start gap-2.5 p-3.5 bg-sky-50 border border-sky-200 rounded-2xl text-xs text-sky-950">
                <Lock className="w-4 h-4 text-sky-700 shrink-0 mt-0.5" />
                <div>
                  <strong>
                    {activeFormDayHoliday && !activeFormWeekHolidayLabel
                      ? `Cuti KPM 2027 (Kumpulan A): ${activeFormHolidayLabel}`
                      : `Minggu Cuti Sekolah: ${activeFormHolidayLabel}`}
                    .
                  </strong>{' '}
                  Ruang pengisian Laporan Guru Bertugas dan Rekod Kehadiran Murid dibekukan. Cetakan A4 dan PDF akan memaparkan catatan cuti ini.
                  {canEditFormWeekLabel && (
                    <>
                      {' '}
                      Tukar ruangan <strong>Minggu / Cuti</strong> di bawah kepada nombor (cth: <strong>{form.minggu}</strong>) dan tekan <strong>Simpan</strong> untuk membuka semula.
                    </>
                  )}
                </div>
              </div>
            ) : isLocked ? (
              <div className="flex items-center gap-2 p-3.5 bg-amber-50/90 border border-amber-200 rounded-2xl text-xs text-amber-900">
                <Lock className="w-4 h-4 shrink-0" />
                Mod Viewer aktif — anda hanya boleh menyemak, mencetak A4, dan mengeksport laporan ini.
              </div>
            ) : null}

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
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Minggu / Cuti Sekolah
                  </label>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="text"
                      list="laporan-week-cuti-options"
                      maxLength={MAX_LENGTHS.labelMinggu}
                      disabled={!canEditFormWeekLabel}
                      value={formMingguInput}
                      onChange={(e) => setFormMingguInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          void handleSaveWeekLabel(activeFormWeekStart, form.minggu, formMingguInput);
                        }
                      }}
                      placeholder="Cth: 12 atau Cuti Penggal 1"
                      className="flex-1 min-w-0 px-3 py-2 text-sm font-semibold border border-slate-300 rounded-lg bg-white disabled:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-[#991B1B]"
                    />
                    {canEditFormWeekLabel && (
                      <button
                        type="button"
                        disabled={savingWeekLabel || !formMingguInputChanged}
                        onClick={() =>
                          handleSaveWeekLabel(activeFormWeekStart, form.minggu, formMingguInput)
                        }
                        className="px-2.5 py-2 text-xs font-semibold rounded-lg bg-[#991B1B] text-white hover:bg-red-800 disabled:opacity-45 shrink-0"
                      >
                        {savingWeekLabel ? '...' : 'Simpan'}
                      </button>
                    )}
                  </div>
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
                  PPM Bertugas (3 orang — satu nama setiap baris)
                </label>
                <textarea
                  rows={3}
                  disabled={isLocked}
                  maxLength={MAX_LENGTHS.nama}
                  value={form.ppmBertugas}
                  onChange={(e) => setForm({ ...form, ppmBertugas: e.target.value })}
                  placeholder={'1. Nama PPM 1\n2. Nama PPM 2\n3. Nama PPM 3'}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg disabled:bg-slate-100"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Nama Guru Tidak Hadir & Sebab (maks. 3 baris)
                  </label>
                  <textarea
                    rows={3}
                    disabled={isLocked}
                    maxLength={MAX_LENGTHS.sebabTidakHadir}
                    value={form.guruTidakHadir}
                    onChange={(e) => setForm({ ...form, guruTidakHadir: e.target.value })}
                    placeholder={'1. En. Ali - CRK\n2. Pn. Siti - Kursus\n3. ...'}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg disabled:bg-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Nama PPM Tidak Hadir & Sebab (maks. 3 baris)
                  </label>
                  <textarea
                    rows={3}
                    disabled={isLocked}
                    maxLength={MAX_LENGTHS.sebabTidakHadir}
                    value={form.ppmTidakHadir}
                    onChange={(e) => setForm({ ...form, ppmTidakHadir: e.target.value })}
                    placeholder={'1. Pn. Aminah - MC\n2. ...\n3. ...'}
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

            {/* Actions & Navigation (uniform compact h-9 buttons in a neat row) */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-4 border-t border-slate-200/80">
              <div className="flex items-center gap-1.5 flex-wrap">
                <BackToHomeButton onClick={onGoHome} />
                <button
                  type="button"
                  onClick={() => setScreen('week')}
                  className="h-9 inline-flex items-center justify-center gap-1.5 px-3 text-xs font-bold text-white bg-slate-700 hover:bg-slate-600 active:bg-slate-800 border-2 border-slate-700 rounded-xl shadow-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5 stroke-[2.5] shrink-0" />
                  Minggu {openWeek}
                </button>
              </div>

              {!isLocked && (
                <div className="flex items-center gap-1.5 flex-wrap sm:ml-auto">
                  {canEdit && existingRecord ? (
                    <button
                      type="button"
                      disabled={togglingId === existingRecord.id}
                      onClick={() => handleToggleReviewed(existingRecord)}
                      aria-pressed={form.status === 'disahkan'}
                      className={`h-9 inline-flex items-center justify-center gap-1.5 px-3 text-xs font-semibold rounded-xl border transition-all whitespace-nowrap shrink-0 disabled:opacity-60 ${
                        form.status === 'disahkan'
                          ? 'bg-emerald-600 border-emerald-600 text-white hover:bg-emerald-700 shadow-xs'
                          : 'bg-emerald-50/70 border-emerald-300 text-emerald-900 hover:bg-emerald-100/70'
                      }`}
                    >
                      <span
                        className={`w-3.5 h-3.5 rounded-sm border flex items-center justify-center shrink-0 ${
                          form.status === 'disahkan'
                            ? 'bg-white border-white text-emerald-700'
                            : 'border-emerald-600 bg-white'
                        }`}
                      >
                        {form.status === 'disahkan' && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                      </span>
                      {togglingId === existingRecord.id
                        ? '...'
                        : form.status === 'disahkan'
                        ? 'Disemak'
                        : 'Semak'}
                    </button>
                  ) : (
                    <span className="text-[11px] text-slate-500 whitespace-nowrap">
                      Simpan dahulu untuk semakan.
                    </span>
                  )}

                  <button
                    type="button"
                    disabled={saving}
                    onClick={handleSave}
                    className="h-9 inline-flex items-center justify-center gap-1.5 px-3 text-xs font-semibold text-white bg-[#991B1B] hover:bg-red-800 rounded-xl shadow-sm whitespace-nowrap shrink-0 disabled:opacity-60"
                  >
                    <Save className="w-3.5 h-3.5 shrink-0" />
                    {saving ? 'Menyimpan...' : 'Simpan'}
                  </button>
                </div>
              )}
            </div>
            </div>
          </div>
        </div>
      )}

      {/* Official Print Preview (always shown on window.print) */}
      <div className={screen === 'form' && viewMode === 'print' && !printWeekReports ? '' : 'hidden print:block'}>
        {printWeekReports
          ? printWeekReports.map((sheet, idx) => {
              const sheetHoliday =
                printWeekHolidayLabel || getKpm2027DayHoliday(sheet.tarikh)?.name || '';
              return (
                <React.Fragment key={`${sheet.minggu}-${sheet.hari}-${idx}`}>
                  {renderOfficialPrintSheet(
                    sheet,
                    idx < printWeekReports.length - 1 ? 'print-page-break' : '',
                    sheetHoliday
                  )}
                </React.Fragment>
              );
            })
          : renderOfficialPrintSheet(form, '', activeFormHolidayLabel)}
        {screen === 'form' && viewMode === 'print' && !printWeekReports && (
          <div className="no-print max-w-[210mm] mx-auto pt-4 flex items-center gap-1.5 flex-wrap">
            <BackToHomeButton onClick={onGoHome} />
            <button
              type="button"
              onClick={() => setScreen('week')}
              className="h-9 inline-flex items-center justify-center gap-1.5 px-3 text-xs font-bold text-white bg-slate-700 hover:bg-slate-600 active:bg-slate-800 border-2 border-slate-700 rounded-xl shadow-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5 stroke-[2.5] shrink-0" />
              Minggu {openWeek}
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
