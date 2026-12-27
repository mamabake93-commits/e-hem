import React from 'react';
import {
  ArrowLeft,
  CheckCheck,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  FileDown,
  FileSpreadsheet,
  Folder,
  FolderOpen,
  Lock,
  Printer,
  Save,
  Search,
  X,
} from 'lucide-react';
import {
  ATTENDANCE_META,
  HARI_PERSEKOLAHAN,
  KELAS_LIST,
  KELAS_PAIRS,
  MAX_LENGTHS,
  WEEK_HOLIDAY_SUGGESTIONS,
  type AttendanceChar,
  type KelasName,
  type StudentRecord,
  type WeekMetaRecord,
  type WeeklyAttendanceRecord,
} from '../types';
import {
  addDaysToDateStr,
  formatTarikhMelayu,
  formatTarikhPendek,
  getSchoolWeekDates,
  getWeekStartSunday,
  isHolidayWeekLabel,
  parseWeekInput,
} from '../lib/dateUtils';
import {
  CALENDAR_2027_KUMPULAN_A_INFO,
  KPM_2027_PENGGAL_BREAKS,
  KPM_2027_WEEKS,
  formatKpm2027HolidaySummary,
  getKpm2027DayHoliday,
  getKpm2027HolidayLabels,
  getKpm2027Week,
  getKpm2027WeekByNumber,
  getKpm2027WeekDayHolidays,
  type KpmPenggalBreak,
} from '../lib/academicCalendar2027';
import {
  fetchAttendanceForWeek,
  fetchAttendanceOverview,
  saveWeeklyAttendance,
  syncDraftDutyReportsForWeek,
} from '../lib/dataService';
import { computeAttendanceStats, exportWeeklyAttendanceExcel } from '../lib/exportExcel';
import { exportWeeklyAttendancePdf } from '../lib/exportPdf';
import { OfficialLetterhead } from './OfficialLetterhead';
import { DieCutIconSticker } from './DieCutSticker';
import { BackToHomeButton } from './BackToHomeButton';

interface AttendanceViewProps {
  students: StudentRecord[];
  weekStartDate: string;
  dayDates: string[];
  minggu: number;
  weekLabel?: string;
  isHolidayWeek?: boolean;
  attendanceMap: Record<KelasName, WeeklyAttendanceRecord | undefined>;
  weekMetaMap?: Record<string, WeekMetaRecord>;
  canEdit: boolean;
  onChangeWeek: (newSundayDate: string) => void;
  onChangeMinggu: (nextMinggu: number) => void;
  onSaveWeekMeta: (input: {
    weekStartDate: string;
    minggu: number;
    labelMinggu: string;
    isCuti: boolean;
  }) => Promise<void>;
  onRefreshWeek: () => Promise<void>;
  onExportExcel: () => void;
  lang?: 'bm' | 'en';
  onGoHome: () => void;
  onToast: (msg: string, tone?: 'success' | 'error') => void;
}

interface ClassDraft {
  entries: Record<string, string>;
  dayHolidays: boolean[];
  catatanMingguan: string;
  dirty: boolean;
}

const CYCLE_ORDER: AttendanceChar[] = ['H', 'T', 'S', 'C', '-'];
const MIN_CLASS_ROWS = 20;

function nextAttendanceChar(curr: AttendanceChar): AttendanceChar {
  const idx = CYCLE_ORDER.indexOf(curr);
  return CYCLE_ORDER[(idx + 1) % CYCLE_ORDER.length];
}

function hasRealAttendanceData(rec?: WeeklyAttendanceRecord): boolean {
  if (!rec) return false;
  if ((rec.totalHadir || 0) > 0 || (rec.totalTidakHadir || 0) > 0) return true;
  if (rec.entries) {
    for (const val of Object.values(rec.entries)) {
      if (/[HTSC]/i.test(val || '')) return true;
    }
  }
  return false;
}

export const AttendanceView: React.FC<AttendanceViewProps> = ({
  students,
  weekStartDate,
  dayDates,
  minggu,
  weekLabel = '',
  isHolidayWeek = false,
  attendanceMap,
  weekMetaMap = {},
  canEdit,
  onChangeWeek,
  onChangeMinggu,
  onSaveWeekMeta,
  onRefreshWeek,
  onExportExcel,
  lang = 'bm',
  onGoHome,
  onToast,
}) => {
  const isEn = lang === 'en';
  // 3-level Folder Workflow: Minggu 1–44 + Cuti Penggal folders -> Break weeks -> Week attendance table/print
  const [screen, setScreen] = React.useState<'folders' | 'break' | 'week'>('folders');
  const [openBreak, setOpenBreak] = React.useState<KpmPenggalBreak | null>(null);
  const [folderSearch, setFolderSearch] = React.useState('');
  const [exportingFolderKey, setExportingFolderKey] = React.useState<string | null>(null);
  const [overviewRecords, setOverviewRecords] = React.useState<WeeklyAttendanceRecord[]>([]);
  const [overviewLoaded, setOverviewLoaded] = React.useState(false);
  const pendingPrintWeekRef = React.useRef<string | null>(null);
  const [mode, setMode] = React.useState<'edit' | 'print'>('edit');
  const [selectedKelas, setSelectedKelas] = React.useState<KelasName>('Saujana 1');
  const [saving, setSaving] = React.useState(false);
  const [savingWeekLabel, setSavingWeekLabel] = React.useState(false);
  const [exportingPdf, setExportingPdf] = React.useState(false);

  const loadAttendanceOverview = React.useCallback(async () => {
    try {
      const rows = await fetchAttendanceOverview();
      setOverviewRecords(rows);
    } catch {
      // Non-blocking: folders remain usable even if overview badges fail to load
    } finally {
      setOverviewLoaded(true);
    }
  }, []);

  React.useEffect(() => {
    void loadAttendanceOverview();
  }, [loadAttendanceOverview]);

  // Trigger deferred print when user clicked "Cetak" directly from a folder tile
  React.useEffect(() => {
    if (
      screen === 'week' &&
      mode === 'print' &&
      pendingPrintWeekRef.current &&
      weekStartDate === pendingPrintWeekRef.current
    ) {
      pendingPrintWeekRef.current = null;
      const timer = window.setTimeout(() => window.print(), 220);
      return () => window.clearTimeout(timer);
    }
    return undefined;
  }, [screen, mode, weekStartDate]);

  const activeWeekIn2027 = weekStartDate.startsWith('2027-');
  const clampedCurrentMinggu = activeWeekIn2027
    ? Math.max(1, Math.min(44, getKpm2027Week(weekStartDate)?.minggu ?? minggu))
    : Math.max(1, Math.min(44, minggu));

  const overviewByWeek = React.useMemo(() => {
    const map: Record<string, Partial<Record<KelasName, WeeklyAttendanceRecord>>> = {};
    for (const rec of overviewRecords) {
      if (!rec.weekStartDate) continue;
      if (!map[rec.weekStartDate]) map[rec.weekStartDate] = {};
      map[rec.weekStartDate][rec.kelas] = rec;
    }
    // Always overlay the live active week's docs for instant accuracy
    for (const k of KELAS_LIST) {
      const live = attendanceMap[k];
      if (live?.weekStartDate) {
        if (!map[live.weekStartDate]) map[live.weekStartDate] = {};
        map[live.weekStartDate][k] = live;
      }
    }
    return map;
  }, [overviewRecords, attendanceMap]);

  const totalSavedClassDocs = React.useMemo(() => {
    let count = 0;
    for (const ws of Object.keys(overviewByWeek)) {
      const m = overviewByWeek[ws];
      for (const k of KELAS_LIST) {
        if (hasRealAttendanceData(m?.[k])) count++;
      }
    }
    return count;
  }, [overviewByWeek]);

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
      const weekOffsetDays = (weekNum - minggu) * 7;
      return addDaysToDateStr(weekStartDate, weekOffsetDays);
    },
    [weekMetaMap, minggu, weekStartDate]
  );

  const getDayDatesForFolder = React.useCallback(
    (weekNum: number): string[] => getSchoolWeekDates(getWeekStartForFolder(weekNum)),
    [getWeekStartForFolder]
  );

  const getHolidayLabelForFolder = React.useCallback(
    (weekNum: number): string => getHolidayLabelForWeekStart(getWeekStartForFolder(weekNum)),
    [getHolidayLabelForWeekStart, getWeekStartForFolder]
  );

  const visibleWeeks = React.useMemo(() => {
    const q = folderSearch.trim().toLowerCase();
    const list: number[] = [];
    for (let w = 1; w <= CALENDAR_2027_KUMPULAN_A_INFO.jumlahMinggu; w++) {
      if (!q) {
        list.push(w);
        continue;
      }
      const folderDates = getDayDatesForFolder(w);
      const holidayText = getHolidayLabelForFolder(w).toLowerCase();
      const dayHolText = folderDates
        .map((d) => getKpm2027DayHoliday(d)?.name || '')
        .join(' ')
        .toLowerCase();
      const dateText = folderDates.map((d) => `${d} ${formatTarikhPendek(d)}`).join(' ').toLowerCase();
      const penggalText = (getKpm2027WeekByNumber(w)?.penggal || '').toLowerCase();
      const matches =
        `minggu ${w}`.includes(q) ||
        `week ${w}`.includes(q) ||
        `m${w}`.includes(q) ||
        String(w) === q ||
        penggalText.includes(q) ||
        dateText.includes(q) ||
        (holidayText && (holidayText.includes(q) || 'cuti'.includes(q))) ||
        (dayHolText && (dayHolText.includes(q) || 'cuti'.includes(q)));
      if (matches) list.push(w);
    }
    return list;
  }, [folderSearch, getDayDatesForFolder, getHolidayLabelForFolder]);

  const visibleBreaks = React.useMemo(() => {
    const q = folderSearch.trim().toLowerCase();
    if (!q) return KPM_2027_PENGGAL_BREAKS;
    return KPM_2027_PENGGAL_BREAKS.filter(
      (b) =>
        b.label.toLowerCase().includes(q) ||
        b.note.toLowerCase().includes(q) ||
        b.startDate.includes(q) ||
        b.endDate.includes(q) ||
        'cuti'.includes(q) ||
        'holiday'.includes(q)
    );
  }, [folderSearch]);

  const kpmWeek = React.useMemo(() => getKpm2027Week(weekStartDate), [weekStartDate]);
  const kpmDayHolidays = React.useMemo(
    () => getKpm2027WeekDayHolidays(dayDates),
    [dayDates]
  );
  const kpmDayHolidayLabels = React.useMemo(
    () => getKpm2027HolidayLabels(dayDates),
    [dayDates]
  );
  const isKpmFullHoliday = Boolean(kpmWeek?.isFullHolidayWeek);
  const effectiveIsHolidayWeek = isHolidayWeek || isKpmFullHoliday;
  const effectiveHolidayLabel = isKpmFullHoliday
    ? kpmWeek?.holidayLabel || ''
    : isHolidayWeek
    ? weekLabel.trim()
    : '';
  const partialHolidaySummary = React.useMemo(
    () => (!effectiveIsHolidayWeek ? formatKpm2027HolidaySummary(dayDates) : ''),
    [effectiveIsHolidayWeek, dayDates]
  );
  const isAttendanceEditable = canEdit && !effectiveIsHolidayWeek;
  const canEditWeekLabel = canEdit && !isKpmFullHoliday;

  const [mingguInput, setMingguInput] = React.useState<string>(() =>
    effectiveIsHolidayWeek && effectiveHolidayLabel ? effectiveHolidayLabel : String(minggu)
  );

  React.useEffect(() => {
    setMingguInput(
      effectiveIsHolidayWeek && effectiveHolidayLabel ? effectiveHolidayLabel : String(minggu)
    );
  }, [weekStartDate, minggu, effectiveHolidayLabel, effectiveIsHolidayWeek]);

  const weekInputChanged = React.useMemo(() => {
    const expected =
      effectiveIsHolidayWeek && effectiveHolidayLabel
        ? effectiveHolidayLabel.trim()
        : String(minggu);
    return mingguInput.trim() !== expected;
  }, [mingguInput, effectiveIsHolidayWeek, effectiveHolidayLabel, minggu]);

  const handleSaveWeekLabel = async () => {
    if (!canEditWeekLabel) return;
    const parsed = parseWeekInput(mingguInput, minggu);
    setSavingWeekLabel(true);
    try {
      await onSaveWeekMeta({
        weekStartDate,
        minggu: parsed.minggu,
        labelMinggu: parsed.labelMinggu,
        isCuti: parsed.isCuti,
      });
      if (!parsed.isCuti) {
        onChangeMinggu(parsed.minggu);
        setMingguInput(String(parsed.minggu));
        onToast(`Minggu ditetapkan kepada Minggu ${parsed.minggu}. Ruang pengisian dibuka semula.`);
      } else {
        setMingguInput(parsed.labelMinggu);
        onToast(`Minggu ditandakan sebagai "${parsed.labelMinggu}". Ruang pengisian kehadiran & laporan dibekukan.`);
      }
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal menyimpan label minggu.', 'error');
    } finally {
      setSavingWeekLabel(false);
    }
  };
  const [drafts, setDrafts] = React.useState<Record<KelasName, ClassDraft>>(() => {
    const init = {} as Record<KelasName, ClassDraft>;
    for (const k of KELAS_LIST) {
      init[k] = {
        entries: {},
        dayHolidays: [false, false, false, false, false],
        catatanMingguan: '',
        dirty: false,
      };
    }
    return init;
  });

  // Sync drafts whenever week or fetched attendanceMap changes
  React.useEffect(() => {
    const next = {} as Record<KelasName, ClassDraft>;
    for (const k of KELAS_LIST) {
      const rec = attendanceMap[k];
      next[k] = {
        entries: { ...(rec?.entries || {}) },
        dayHolidays: rec?.dayHolidays ? [...rec.dayHolidays] : [false, false, false, false, false],
        catatanMingguan: rec?.catatanMingguan || '',
        dirty: false,
      };
    }
    setDrafts(next);
  }, [weekStartDate, attendanceMap]);

  const activeStudentsByClass = React.useMemo(() => {
    const map = {} as Record<KelasName, StudentRecord[]>;
    for (const k of KELAS_LIST) {
      map[k] = students
        .filter((s) => s.kelas === k && s.statusAktif)
        .sort((a, b) => a.nama.localeCompare(b.nama, 'ms'));
    }
    return map;
  }, [students]);

  const getChar = (kelas: KelasName, studentId: string, dayIdx: number): AttendanceChar => {
    const raw = (drafts[kelas]?.entries[studentId] || '-----').padEnd(5, '-');
    const c = raw[dayIdx] as AttendanceChar;
    return CYCLE_ORDER.includes(c) ? c : '-';
  };

  const setChar = (kelas: KelasName, studentId: string, dayIdx: number, val: AttendanceChar) => {
    setDrafts((prev) => {
      const d = prev[kelas];
      const chars = (d.entries[studentId] || '-----').padEnd(5, '-').split('');
      chars[dayIdx] = val;
      return {
        ...prev,
        [kelas]: {
          ...d,
          entries: { ...d.entries, [studentId]: chars.join('') },
          dirty: true,
        },
      };
    });
  };

  const toggleHoliday = (kelas: KelasName, dayIdx: number) => {
    setDrafts((prev) => {
      const d = prev[kelas];
      const holidays = [...d.dayHolidays];
      holidays[dayIdx] = !holidays[dayIdx];
      return {
        ...prev,
        [kelas]: { ...d, dayHolidays: holidays, dirty: true },
      };
    });
  };

  const markAllPresentForDay = (kelas: KelasName, dayIdx: number) => {
    const clsStudents = activeStudentsByClass[kelas];
    if (clsStudents.length === 0) return;
    setDrafts((prev) => {
      const d = prev[kelas];
      const nextEntries = { ...d.entries };
      for (const stu of clsStudents) {
        const chars = (nextEntries[stu.id] || '-----').padEnd(5, '-').split('');
        chars[dayIdx] = 'H';
        nextEntries[stu.id] = chars.join('');
      }
      return {
        ...prev,
        [kelas]: { ...d, entries: nextEntries, dirty: true },
      };
    });
  };

  const getEffectiveDayHolidays = React.useCallback(
    (kelas: KelasName): boolean[] =>
      HARI_PERSEKOLAHAN.map(
        (_, i) =>
          effectiveIsHolidayWeek ||
          Boolean(kpmDayHolidays[i]) ||
          Boolean(drafts[kelas]?.dayHolidays[i])
      ),
    [effectiveIsHolidayWeek, kpmDayHolidays, drafts]
  );

  const saveClass = async (kelas: KelasName) => {
    if (effectiveIsHolidayWeek) {
      onToast(`Minggu ini dibekukan (${effectiveHolidayLabel}).`, 'error');
      return;
    }
    setSaving(true);
    try {
      const d = drafts[kelas];
      const clsStudents = activeStudentsByClass[kelas];
      const effectiveHolidays = getEffectiveDayHolidays(kelas);
      const stats = computeAttendanceStats(clsStudents, d.entries, effectiveHolidays);
      await saveWeeklyAttendance({
        weekStartDate,
        weekEndDate: dayDates[4],
        minggu,
        kelas,
        dayDates,
        entries: d.entries,
        dayHolidays: effectiveHolidays,
        catatanMingguan: d.catatanMingguan,
        totalMurid: stats.totalMurid,
        totalHadir: stats.totalHadir,
        totalTidakHadir: stats.totalTidakHadir,
        peratusKehadiran: stats.peratusKehadiran,
      });
      const activeStudents = students.filter((s) => s.statusAktif);
      const synced = await syncDraftDutyReportsForWeek(
        weekStartDate,
        dayDates,
        minggu,
        activeStudents
      );
      await onRefreshWeek();
      void loadAttendanceOverview();
      onToast(
        synced > 0
          ? `Kehadiran ${kelas} (Minggu ${minggu}) disimpan & ${synced} draf Laporan Guru Bertugas diselaraskan.`
          : `Kehadiran ${kelas} (Minggu ${minggu}) berjaya disimpan.`
      );
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal menyimpan kehadiran.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const saveAllDirty = async () => {
    if (effectiveIsHolidayWeek) {
      onToast(`Minggu ini dibekukan (${effectiveHolidayLabel}).`, 'error');
      return;
    }
    const dirtyClasses = KELAS_LIST.filter((k) => drafts[k].dirty);
    if (dirtyClasses.length === 0) {
      onToast('Tiada perubahan baharu untuk disimpan.');
      return;
    }
    setSaving(true);
    try {
      for (const k of dirtyClasses) {
        const d = drafts[k];
        const clsStudents = activeStudentsByClass[k];
        const effectiveHolidays = getEffectiveDayHolidays(k);
        const stats = computeAttendanceStats(clsStudents, d.entries, effectiveHolidays);
        await saveWeeklyAttendance({
          weekStartDate,
          weekEndDate: dayDates[4],
          minggu,
          kelas: k,
          dayDates,
          entries: d.entries,
          dayHolidays: effectiveHolidays,
          catatanMingguan: d.catatanMingguan,
          totalMurid: stats.totalMurid,
          totalHadir: stats.totalHadir,
          totalTidakHadir: stats.totalTidakHadir,
          peratusKehadiran: stats.peratusKehadiran,
        });
      }
      const activeStudents = students.filter((s) => s.statusAktif);
      const synced = await syncDraftDutyReportsForWeek(
        weekStartDate,
        dayDates,
        minggu,
        activeStudents
      );
      await onRefreshWeek();
      void loadAttendanceOverview();
      onToast(
        synced > 0
          ? `Semua perubahan (${dirtyClasses.length} kelas) disimpan & ${synced} draf Laporan Guru Bertugas diselaraskan.`
          : `Semua perubahan (${dirtyClasses.length} kelas) berjaya disimpan.`
      );
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal menyimpan kehadiran.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handlePrint = () => {
    setMode('print');
    setTimeout(() => window.print(), 150);
  };

  const handleExportPdf = async () => {
    setExportingPdf(true);
    try {
      const mergedMap = { ...attendanceMap };
      for (const k of KELAS_LIST) {
        const existing = attendanceMap[k];
        mergedMap[k] = {
          ...(existing || {
            id: `${weekStartDate}_${k}`,
            schoolCode: 'PPKI_SMKDWMS',
            ownerId: '',
            weekStartDate,
            weekEndDate: dayDates[4],
            minggu,
            kelas: k,
            dayDates,
            entries: {},
            dayHolidays: [false, false, false, false, false],
            catatanMingguan: '',
            totalMurid: 0,
            totalHadir: 0,
            totalTidakHadir: 0,
            peratusKehadiran: 0,
          }),
          entries: drafts[k].entries,
          dayHolidays: drafts[k].dayHolidays,
          catatanMingguan: drafts[k].catatanMingguan,
        };
      }
      await exportWeeklyAttendancePdf(
        weekStartDate,
        dayDates,
        minggu,
        students,
        mergedMap,
        effectiveHolidayLabel || undefined,
        kpmDayHolidayLabels
      );
      onToast(
        effectiveIsHolidayWeek
          ? `Fail PDF Rekod Kehadiran (${effectiveHolidayLabel}) berjaya dijana.`
          : `Fail PDF Rekod Kehadiran Minggu ${minggu} berjaya dijana.`
      );
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal menjana fail PDF.', 'error');
    } finally {
      setExportingPdf(false);
    }
  };

  const handleOpenWeekFolder = (targetSunday: string, initialMode: 'edit' | 'print' = 'edit') => {
    setOpenBreak(null);
    setMode(initialMode);
    if (targetSunday !== weekStartDate) {
      onChangeWeek(targetSunday);
    }
    setScreen('week');
  };

  const handleOpenBreakFolder = (brk: KpmPenggalBreak) => {
    setOpenBreak(brk);
    setScreen('break');
  };

  const handlePrintWeekFolder = (targetSunday: string) => {
    setOpenBreak(null);
    setMode('print');
    setScreen('week');
    if (targetSunday === weekStartDate) {
      window.setTimeout(() => window.print(), 180);
    } else {
      pendingPrintWeekRef.current = targetSunday;
      onChangeWeek(targetSunday);
    }
  };

  const buildTargetAttendanceMap = async (
    targetSunday: string
  ): Promise<Record<KelasName, WeeklyAttendanceRecord | undefined>> => {
    const map = {} as Record<KelasName, WeeklyAttendanceRecord | undefined>;
    const docs =
      targetSunday === weekStartDate
        ? KELAS_LIST.map((k) => attendanceMap[k]).filter((d): d is WeeklyAttendanceRecord => Boolean(d))
        : await fetchAttendanceForWeek(targetSunday);
    for (const k of KELAS_LIST) {
      map[k] = docs.find((d) => d.kelas === k);
    }
    return map;
  };

  const handleExportFolderPdf = async (
    targetSunday: string,
    targetMinggu: number,
    holidayLabelOverride?: string,
    folderKey?: string
  ) => {
    setExportingFolderKey(folderKey || targetSunday);
    try {
      const targetDates = getSchoolWeekDates(targetSunday);
      const targetMap = await buildTargetAttendanceMap(targetSunday);
      const effectiveHol = (holidayLabelOverride ?? getHolidayLabelForWeekStart(targetSunday)).trim();
      const kpmDayLabels = getKpm2027HolidayLabels(targetDates);
      await exportWeeklyAttendancePdf(
        targetSunday,
        targetDates,
        targetMinggu,
        students,
        targetMap,
        effectiveHol || undefined,
        kpmDayLabels
      );
      onToast(
        effectiveHol
          ? `Fail PDF Rekod Kehadiran (${effectiveHol}) berjaya dijana.`
          : `Fail PDF Rekod Kehadiran Minggu ${targetMinggu} berjaya dijana.`
      );
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal menjana fail PDF.', 'error');
    } finally {
      setExportingFolderKey(null);
    }
  };

  const handleExportFolderExcel = async (
    targetSunday: string,
    targetMinggu: number,
    holidayLabelOverride?: string,
    folderKey?: string
  ) => {
    setExportingFolderKey(folderKey || `xl_${targetSunday}`);
    try {
      const targetDates = getSchoolWeekDates(targetSunday);
      const targetMap = await buildTargetAttendanceMap(targetSunday);
      const effectiveHol = (holidayLabelOverride ?? getHolidayLabelForWeekStart(targetSunday)).trim();
      const kpmDayLabels = getKpm2027HolidayLabels(targetDates);
      exportWeeklyAttendanceExcel(
        targetSunday,
        targetDates,
        targetMinggu,
        students,
        targetMap,
        effectiveHol || undefined,
        kpmDayLabels
      );
      onToast(
        effectiveHol
          ? `Fail Excel Rekod Kehadiran (${effectiveHol}) telah dimuat turun.`
          : `Fail Excel Rekod Kehadiran Minggu ${targetMinggu} telah dimuat turun.`
      );
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal mengeksport fail Excel.', 'error');
    } finally {
      setExportingFolderKey(null);
    }
  };

  const overallStats = React.useMemo(() => {
    let totalMurid = 0;
    let totalHadir = 0;
    let totalTidakHadir = 0;
    let totalPossible = 0;
    for (const k of KELAS_LIST) {
      const s = computeAttendanceStats(
        activeStudentsByClass[k],
        drafts[k].entries,
        getEffectiveDayHolidays(k)
      );
      totalMurid += s.totalMurid;
      totalHadir += s.totalHadir;
      totalTidakHadir += s.totalTidakHadir;
      totalPossible += s.totalPossible;
    }
    return {
      totalMurid,
      totalHadir,
      totalTidakHadir,
      peratus: totalPossible > 0 ? Number(((totalHadir / totalPossible) * 100).toFixed(1)) : 0,
    };
  }, [activeStudentsByClass, drafts, getEffectiveDayHolidays]);

  const currentStudents = activeStudentsByClass[selectedKelas];
  const currentDraft = drafts[selectedKelas];
  const currentEffectiveHolidays = getEffectiveDayHolidays(selectedKelas);
  const currentStats = computeAttendanceStats(
    currentStudents,
    currentDraft.entries,
    currentEffectiveHolidays
  );
  const dirtyCount = KELAS_LIST.filter((k) => drafts[k].dirty).length;

  const renderPrintClassTable = (
    kelas: KelasName,
    rowHeightMm: number,
    compactHeader: boolean
  ) => {
    const clsStudents = activeStudentsByClass[kelas];
    const effectiveHolidays = getEffectiveDayHolidays(kelas);

    return (
      <div className="print-avoid-break">
        <div className="flex items-center justify-between bg-slate-100 border border-slate-900 border-b-0 px-2.5 py-1 print:py-1.5">
          <div className={`font-bold text-slate-950 tracking-wide ${compactHeader ? 'text-[10px] print:text-[9pt]' : 'text-[10.5px] print:text-[9.5pt]'}`}>
            KELAS: {kelas.toUpperCase()}
            {effectiveIsHolidayWeek ? ` — ${effectiveHolidayLabel.toUpperCase()}` : ''}
          </div>
          <div className="text-[9px] print:text-[8.5pt] font-medium text-slate-700 tabular-nums">
            Bil. Murid: {clsStudents.length} orang
          </div>
        </div>

        <div className="overflow-x-auto print:overflow-visible">
        <table className="w-full border border-slate-900 table-fixed text-[9px] sm:text-[9pt] print:text-[9pt] leading-tight">
          <thead>
            <tr className="bg-slate-50">
              <th className="border border-slate-900 py-1.5 px-1 w-[6%] text-center font-bold print:text-[8.5pt]">
                Bil
              </th>
              <th className="border border-slate-900 py-1.5 px-2 text-left font-bold whitespace-nowrap w-[60%] print:text-[9pt]">
                Senarai Nama Murid
              </th>
              {HARI_PERSEKOLAHAN.map((hari, i) => (
                <th
                  key={hari}
                  className="border border-slate-900 py-1.5 px-0.5 w-[6.8%] text-center font-bold print:text-[7.8pt]"
                >
                  <div>{hari.slice(0, 3).toUpperCase()}</div>
                  <div className="font-mono text-[6.5px] sm:text-[7.5px] print:text-[6.8pt] font-normal tabular-nums mt-0.5">
                    {formatTarikhPendek(dayDates[i])}
                  </div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {clsStudents.length === 0 ? (
              <tr style={{ height: `${rowHeightMm}mm` }}>
                <td className="border border-slate-900 px-1 text-center font-mono text-slate-400">
                  -
                </td>
                <td className="border border-slate-900 px-2 italic text-slate-500 text-[9pt]">
                  Tiada murid aktif berdaftar
                </td>
                {HARI_PERSEKOLAHAN.map((_, i) => (
                  <td
                    key={i}
                    className={`border border-slate-900 px-0.5 text-center ${
                      effectiveHolidays[i] ? 'text-[6.5pt] font-semibold bg-slate-100 text-slate-700' : ''
                    }`}
                  >
                    {effectiveHolidays[i] ? 'CUTI' : '\u00A0'}
                  </td>
                ))}
              </tr>
            ) : (
              clsStudents.map((stu, idx) => (
                <tr key={stu.id} style={{ height: `${rowHeightMm}mm` }}>
                  <td className="border border-slate-900 px-1 py-1 text-center font-mono tabular-nums whitespace-nowrap print:text-[9pt]">
                    {idx + 1}
                  </td>
                  <td className="border border-slate-900 px-2 py-1 font-medium text-slate-900 whitespace-nowrap overflow-hidden text-ellipsis print:text-[9pt]">
                    {stu.nama}
                  </td>
                  {HARI_PERSEKOLAHAN.map((_, i) => {
                    if (effectiveHolidays[i]) {
                      return (
                        <td
                          key={i}
                          className="border border-slate-900 px-0.5 text-center text-[6.5pt] font-semibold bg-slate-100 text-slate-700"
                        >
                          CUTI
                        </td>
                      );
                    }
                    return (
                      <td
                        key={i}
                        className="border border-slate-900 px-0.5 text-center"
                      >
                        &nbsp;
                      </td>
                    );
                  })}
                </tr>
              ))
            )}
          </tbody>
          <tfoot>
            <tr className={`bg-slate-50 font-bold ${compactHeader ? 'h-[20px] print:h-[6mm]' : 'h-[26px] print:h-[7.5mm]'}`}>
              <td colSpan={2} className="border border-slate-900 px-2 text-right print:text-[9.5pt]">
                Jumlah Murid Hadir
              </td>
              {HARI_PERSEKOLAHAN.map((_, i) => (
                <td
                  key={i}
                  className="border border-slate-900 px-0.5 text-center"
                >
                  {effectiveHolidays[i] ? (
                    <span className="text-[6.5pt] font-semibold text-slate-600">CUTI</span>
                  ) : (
                    <>&nbsp;</>
                  )}
                </td>
              ))}
            </tr>
            <tr className={`bg-slate-50 font-bold ${compactHeader ? 'h-[20px] print:h-[6mm]' : 'h-[26px] print:h-[7.5mm]'}`}>
              <td colSpan={2} className="border border-slate-900 px-2 text-right print:text-[9.5pt]">
                Jumlah Murid Tidak Hadir
              </td>
              {HARI_PERSEKOLAHAN.map((_, i) => (
                <td
                  key={i}
                  className="border border-slate-900 px-0.5 text-center"
                >
                  {effectiveHolidays[i] ? (
                    <span className="text-[6.5pt] font-semibold text-slate-600">CUTI</span>
                  ) : (
                    <>&nbsp;</>
                  )}
                </td>
              ))}
            </tr>
          </tfoot>
        </table>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-5">
      {/* Toolbar (hidden on print) */}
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
            <DieCutIconSticker variant="green" icon="calendar" size="sm" tilt={-3} />
            <div>
              <h2 className="text-xl sm:text-2xl font-bold text-[#0E5A36] tracking-tight">
                {isEn ? 'Weekly Attendance Record' : 'Rekod Kehadiran Mingguan'}
              </h2>
              {screen === 'folders' && (
                <p className="text-xs text-slate-500 mt-0.5">
                  {isEn
                    ? `Academic Calendar Group A ${CALENDAR_2027_KUMPULAN_A_INFO.tahun} (${CALENDAR_2027_KUMPULAN_A_INFO.negeri}) · Week 1–${CALENDAR_2027_KUMPULAN_A_INFO.jumlahMinggu} & Term Holidays`
                    : `Takwim Persekolahan Kumpulan A ${CALENDAR_2027_KUMPULAN_A_INFO.tahun} (${CALENDAR_2027_KUMPULAN_A_INFO.negeri}) · Minggu 1–${CALENDAR_2027_KUMPULAN_A_INFO.jumlahMinggu} & Cuti Penggal`}
                </p>
              )}
            </div>
          </div>

          {screen === 'folders' && (
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => handleOpenWeekFolder(getWeekStartForFolder(clampedCurrentMinggu), 'edit')}
                className="h-9 inline-flex items-center justify-center gap-1.5 px-3 text-xs font-semibold text-white bg-[#0E5A36] hover:bg-emerald-800 rounded-xl shadow-sm whitespace-nowrap shrink-0"
              >
                <FolderOpen className="w-3.5 h-3.5 shrink-0" />
                {isEn ? `Week ${clampedCurrentMinggu}` : `Minggu ${clampedCurrentMinggu}`}
              </button>
            </div>
          )}

          {screen === 'week' && (
            <div className="flex flex-wrap items-center gap-1.5">
              <div className="h-9 inline-flex items-center gap-0.5 p-0.5 bg-emerald-950/8 rounded-xl shrink-0">
                <button
                  type="button"
                  onClick={() => setMode('edit')}
                  className={`h-8 inline-flex items-center justify-center px-2.5 text-xs font-semibold rounded-lg transition-all whitespace-nowrap shrink-0 ${
                    mode === 'edit' ? 'bg-white text-[#0E5A36] shadow-xs' : 'text-slate-600 hover:text-[#0E5A36]'
                  }`}
                >
                  {canEdit ? 'Edit' : isEn ? 'Table' : 'Jadual'}
                </button>
                <button
                  type="button"
                  onClick={() => setMode('print')}
                  className={`h-8 inline-flex items-center justify-center px-2.5 text-xs font-semibold rounded-lg transition-all whitespace-nowrap shrink-0 ${
                    mode === 'print' ? 'bg-white text-[#0E5A36] shadow-xs' : 'text-slate-600 hover:text-[#0E5A36]'
                  }`}
                >
                  {isEn ? 'Preview' : 'Pratonton'}
                </button>
              </div>

              <button
                type="button"
                disabled={exportingPdf}
                onClick={handleExportPdf}
                className="h-9 inline-flex items-center justify-center gap-1.5 px-3 text-xs font-semibold text-slate-700 bg-white/90 border border-slate-200 hover:bg-red-50/70 hover:border-red-200 rounded-xl shadow-xs transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
              >
                <FileDown className="w-3.5 h-3.5 text-[#991B1B] shrink-0" />
                {exportingPdf ? (isEn ? 'Generating...' : 'Menjana...') : 'PDF'}
              </button>

              <button
                type="button"
                onClick={onExportExcel}
                className="h-9 inline-flex items-center justify-center gap-1.5 px-3 text-xs font-semibold text-slate-700 bg-white/90 border border-slate-200 hover:bg-emerald-50/70 hover:border-emerald-200 rounded-xl shadow-xs transition-colors whitespace-nowrap shrink-0"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                Excel
              </button>

              <button
                type="button"
                onClick={handlePrint}
                className="h-9 inline-flex items-center justify-center gap-1.5 px-3 text-xs font-semibold text-white bg-[#0E5A36] hover:bg-emerald-800 rounded-xl shadow-sm transition-colors whitespace-nowrap shrink-0"
              >
                <Printer className="w-3.5 h-3.5 shrink-0" />
                {isEn ? 'Print A4' : 'Cetak A4'}
              </button>
            </div>
          )}
        </div>

        {/* Week Selector + Save Bar (only when inside a week folder) */}
        {screen === 'week' && (
        <div className="apple-card rounded-3xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onChangeWeek(addDaysToDateStr(weekStartDate, -7))}
              className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center border border-slate-200 bg-white/80 rounded-xl hover:bg-emerald-50 hover:border-emerald-200 text-[#0E5A36] transition-colors"
              title="Minggu Sebelumnya"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <input
              type="date"
              value={weekStartDate}
              onChange={(e) => {
                if (!e.target.value) return;
                const d = new Date(`${e.target.value}T00:00:00`);
                onChangeWeek(getWeekStartSunday(d));
              }}
              className="min-h-[40px] px-3 py-1.5 text-sm font-mono bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#0E5A36]"
            />
            <button
              type="button"
              onClick={() => onChangeWeek(addDaysToDateStr(weekStartDate, 7))}
              className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center border border-slate-200 bg-white/80 rounded-xl hover:bg-emerald-50 hover:border-emerald-200 text-[#0E5A36] transition-colors"
              title="Minggu Seterusnya"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
            <select
              aria-label="Pilih minggu Kalendar Akademik 2027 Kumpulan A"
              value={kpmWeek ? weekStartDate : ''}
              onChange={(e) => {
                if (e.target.value) onChangeWeek(e.target.value);
              }}
              className="min-h-[40px] max-w-[235px] px-2.5 py-1.5 text-xs font-semibold text-slate-800 bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#0E5A36]"
            >
              <option value="">Kalendar KPM 2027 (Kump. A)...</option>
              {(['Penggal 1', 'Penggal 2', 'Penggal 3', 'Penggal Akhir', 'Cuti'] as const).map(
                (groupName) => (
                  <optgroup
                    key={groupName}
                    label={groupName === 'Cuti' ? 'Cuti Penggal & Akhir Sesi' : groupName}
                  >
                    {KPM_2027_WEEKS.filter((w) => w.penggal === groupName).map((w) => (
                      <option key={w.weekStartDate} value={w.weekStartDate}>
                        {w.displayLabel} ({formatTarikhPendek(w.weekStartDate)}–{formatTarikhPendek(w.weekEndDate)})
                        {!w.isFullHolidayWeek && w.holidayDates.length > 0
                          ? ` · ${w.holidayDates.length} cuti`
                          : ''}
                      </option>
                    ))}
                  </optgroup>
                )
              )}
            </select>
            <datalist id="attendance-week-cuti-options">
              {WEEK_HOLIDAY_SUGGESTIONS.map((item) => (
                <option key={item} value={item} />
              ))}
            </datalist>
            <div
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 border rounded-xl min-h-[40px] ${
                effectiveIsHolidayWeek
                  ? 'bg-sky-50 border-sky-300'
                  : 'bg-emerald-50/90 border-emerald-200/80'
              }`}
              title={
                isKpmFullHoliday
                  ? 'Cuti rasmi Kalendar Akademik KPM 2027 (Kumpulan A) — dikunci'
                  : 'Taip nombor minggu (cth: 12) atau nama cuti sekolah (cth: Cuti Penggal 1)'
              }
            >
              <span
                className={`text-xs font-semibold whitespace-nowrap ${
                  effectiveIsHolidayWeek ? 'text-sky-900' : 'text-[#0E5A36]'
                }`}
              >
                Minggu
              </span>
              <input
                type="text"
                list="attendance-week-cuti-options"
                disabled={!canEditWeekLabel}
                maxLength={MAX_LENGTHS.labelMinggu}
                value={mingguInput}
                onChange={(e) => setMingguInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    void handleSaveWeekLabel();
                  }
                }}
                placeholder="No. / Cuti Penggal 1"
                aria-label="Minggu Persekolahan atau Cuti Sekolah"
                className={`w-36 sm:w-44 px-2 py-0.5 text-xs sm:text-sm font-semibold bg-white border rounded-lg focus:outline-none focus:ring-2 disabled:bg-slate-100 ${
                  effectiveIsHolidayWeek
                    ? 'border-sky-300 text-sky-900 focus:ring-sky-500'
                    : 'border-emerald-200 text-[#0E5A36] focus:ring-[#0E5A36]'
                }`}
              />
              {canEditWeekLabel && weekInputChanged && (
                <button
                  type="button"
                  disabled={savingWeekLabel}
                  onClick={() => void handleSaveWeekLabel()}
                  className="px-2.5 py-1 text-[11px] font-bold text-white bg-[#0E5A36] hover:bg-emerald-800 rounded-lg whitespace-nowrap disabled:opacity-60"
                >
                  {savingWeekLabel ? '...' : 'Simpan'}
                </button>
              )}
            </div>
            <span className="text-xs text-slate-600 ml-1 hidden sm:inline">
              {effectiveIsHolidayWeek ? (
                <span className="font-semibold text-sky-800">
                  Minggu Cuti · Pengisian dibekukan
                </span>
              ) : (
                <>
                  Keseluruhan: <strong className="text-[#0E5A36]">{overallStats.totalHadir}</strong> hadir / <strong className="text-red-700">{overallStats.totalTidakHadir}</strong> tidak hadir ({overallStats.peratus.toFixed(1)}%)
                </>
              )}
            </span>
          </div>

          {isAttendanceEditable && dirtyCount > 0 && (
            <button
              type="button"
              disabled={saving}
              onClick={saveAllDirty}
              className="h-9 inline-flex items-center justify-center gap-1.5 px-3 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-xl shadow-sm disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              <Save className="w-3.5 h-3.5 shrink-0" />
              {saving ? '...' : `Simpan (${dirtyCount})`}
            </button>
          )}
        </div>
        )}
      </div>

      {/* LEVEL 1: Folder Grid (Minggu 1 – Minggu 44 + Cuti Penggal Takwim KPM 2027 Kumpulan A) */}
      {screen === 'folders' && (
        <div className="no-print space-y-4">
          <div className="apple-card rounded-2xl p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={folderSearch}
                onChange={(e) => setFolderSearch(e.target.value)}
                placeholder={
                  isEn
                    ? 'Search week, holiday (e.g. Penggal 1) or date...'
                    : 'Cari minggu, cuti (cth: Penggal 1) atau tarikh...'
                }
                className="w-full min-h-[40px] pl-10 pr-9 py-2 text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#0E5A36]"
              />
              {folderSearch && (
                <button
                  type="button"
                  onClick={() => setFolderSearch('')}
                  className="p-1 text-slate-400 hover:text-slate-700 absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg"
                  aria-label={isEn ? 'Clear search' : 'Kosongkan carian'}
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-slate-600 tabular-nums">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-emerald-500" />
                {isEn ? 'Complete (6/6)' : 'Lengkap (6/6)'}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-amber-400" />
                {isEn ? 'Partial' : 'Sebahagian'}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-sky-500" />
                {isEn ? 'Holiday Week' : 'Minggu Cuti'}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-slate-200" />
                {isEn ? 'Not filled' : 'Belum diisi'}
              </span>
              <span className="text-slate-300 hidden sm:inline" aria-hidden="true">|</span>
              <span className="font-semibold text-slate-800">
                {overviewLoaded
                  ? isEn
                    ? `${totalSavedClassDocs} class records`
                    : `${totalSavedClassDocs} rekod kelas disimpan`
                  : isEn
                  ? 'Loading...'
                  : 'Memuatkan...'}
              </span>
            </div>
          </div>

          {visibleWeeks.length === 0 && visibleBreaks.length === 0 ? (
            <div className="apple-card rounded-3xl p-10 text-center space-y-2">
              <Folder className="w-10 h-10 text-slate-300 mx-auto" />
              <p className="text-sm font-semibold text-slate-700">
                {isEn
                  ? `No week folder matches "${folderSearch}".`
                  : `Tiada folder minggu sepadan dengan "${folderSearch}".`}
              </p>
              <div className="flex flex-wrap items-center justify-center gap-1.5 pt-2">
                <BackToHomeButton onClick={onGoHome} />
                <button
                  type="button"
                  onClick={() => setFolderSearch('')}
                  className="h-9 inline-flex items-center justify-center px-3 text-xs font-semibold text-white bg-[#0E5A36] hover:bg-emerald-800 rounded-xl shadow-xs whitespace-nowrap cursor-pointer"
                >
                  {isEn ? 'Show all folders' : 'Papar semua folder'}
                </button>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 gap-3.5">
              {visibleWeeks.map((weekNum) => {
                const ws = getWeekStartForFolder(weekNum);
                const folderDates = getDayDatesForFolder(weekNum);
                const weekDocs = overviewByWeek[ws] || {};
                const filledCount = KELAS_LIST.filter((k) =>
                  hasRealAttendanceData(weekDocs[k])
                ).length;
                const isComplete = filledCount === KELAS_LIST.length;
                const partialHolidayCount = folderDates.filter((d) =>
                  Boolean(getKpm2027DayHoliday(d))
                ).length;
                const holidayLabel = getHolidayLabelForWeekStart(ws);
                const isHolidayFolder = Boolean(holidayLabel);
                const isCurrent = activeWeekIn2027 && weekNum === clampedCurrentMinggu;
                const breaksAfter = visibleBreaks.filter((b) => b.afterWeek === weekNum);
                const isExportingThis = exportingFolderKey === ws;

                // Weighted overall percentage across class docs with actual filled marks
                let sumHadir = 0;
                let sumTidakHadir = 0;
                for (const k of KELAS_LIST) {
                  const rec = weekDocs[k];
                  if (hasRealAttendanceData(rec) && rec) {
                    sumHadir += rec.totalHadir || 0;
                    sumTidakHadir += rec.totalTidakHadir || 0;
                  }
                }
                const avgPct =
                  sumHadir + sumTidakHadir > 0
                    ? ((sumHadir / (sumHadir + sumTidakHadir)) * 100).toFixed(1)
                    : null;

                return (
                  <React.Fragment key={weekNum}>
                    <div
                      className={`group apple-card apple-card-hover rounded-2xl p-4 text-left flex flex-col justify-between gap-3 transition-all ${
                        isHolidayFolder
                          ? 'bg-sky-50/55 border-sky-200'
                          : isCurrent
                          ? 'ring-2 ring-[#0E5A36]/35 bg-white'
                          : ''
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => handleOpenWeekFolder(ws, 'edit')}
                        className="text-left flex flex-col gap-3 focus:outline-none active:scale-[0.99] transition-transform"
                      >
                        <div className="flex items-start justify-between gap-2 w-full">
                          <div
                            className={`w-11 h-11 rounded-2xl flex items-center justify-center transition-colors ${
                              isHolidayFolder
                                ? 'bg-sky-100 text-sky-700'
                                : isComplete
                                ? 'bg-emerald-50 text-emerald-700'
                                : isCurrent
                                ? 'bg-emerald-50 text-[#0E5A36]'
                                : filledCount > 0
                                ? 'bg-amber-50 text-amber-600'
                                : 'bg-slate-100/90 text-slate-400 group-hover:bg-emerald-50/70 group-hover:text-[#0E5A36]'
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
                              {isEn ? 'Holiday' : 'Cuti'}
                            </span>
                          ) : isCurrent ? (
                            <span className="text-[10px] font-bold text-[#0E5A36] bg-emerald-50 border border-emerald-200/80 px-2 py-0.5 rounded-lg">
                              {isEn ? 'Current' : 'Semasa'}
                            </span>
                          ) : isComplete ? (
                            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-1" />
                          ) : (
                            <ChevronRight className="w-4 h-4 text-slate-300 group-hover:text-[#0E5A36] group-hover:translate-x-0.5 transition-all shrink-0 mt-1" />
                          )}
                        </div>

                        <div className="w-full">
                          <div className="text-base font-bold text-slate-900 group-hover:text-[#0E5A36] transition-colors">
                            {isEn ? `Week ${weekNum}` : `Minggu ${weekNum}`}
                          </div>
                          <div className="text-[11px] font-mono text-slate-500 mt-0.5 tabular-nums">
                            {formatTarikhPendek(folderDates[0])} – {formatTarikhPendek(folderDates[4])} 2027
                          </div>
                          <div
                            className={`text-xs mt-0.5 tabular-nums leading-snug ${
                              isHolidayFolder
                                ? 'text-sky-800 font-semibold'
                                : partialHolidayCount > 0
                                ? 'text-sky-700 font-medium'
                                : 'text-slate-500'
                            }`}
                          >
                            {isHolidayFolder
                              ? holidayLabel
                              : isComplete
                              ? avgPct
                                ? `${isEn ? 'Complete' : 'Lengkap'} · ${avgPct}%`
                                : isEn
                                ? 'Complete (6/6)'
                                : 'Lengkap (6/6)'
                              : filledCount > 0
                              ? `${filledCount}/6 ${isEn ? 'classes' : 'kelas'}${avgPct ? ` · ${avgPct}%` : ''}`
                              : partialHolidayCount > 0
                              ? `${partialHolidayCount} ${isEn ? 'KPM holiday(s)' : 'hari cuti KPM'}`
                              : 'Ahad – Khamis'}
                          </div>
                        </div>

                        <div className="space-y-1.5 w-full">
                          <div className="grid grid-cols-6 gap-1">
                            {KELAS_LIST.map((kelas) => {
                              const rec = weekDocs[kelas];
                              const isFilled = hasRealAttendanceData(rec);
                              return (
                                <span
                                  key={kelas}
                                  title={
                                    isHolidayFolder
                                      ? `${kelas}: ${holidayLabel}`
                                      : isFilled && rec
                                      ? `${kelas}: ${rec.peratusKehadiran.toFixed(1)}%`
                                      : `${kelas}: ${isEn ? 'Not filled' : 'Belum diisi'}`
                                  }
                                  className={`h-1.5 rounded-full transition-colors ${
                                    isHolidayFolder
                                      ? 'bg-sky-400'
                                      : isFilled
                                      ? isComplete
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
                              {isHolidayFolder ? 'CUTI SEKOLAH' : 'S1 – S6'}
                            </span>
                            <span
                              className={`font-bold ${
                                isHolidayFolder
                                  ? 'text-sky-700'
                                  : isComplete
                                  ? 'text-emerald-700'
                                  : filledCount > 0
                                  ? 'text-amber-700'
                                  : 'text-slate-400'
                              }`}
                            >
                              {isHolidayFolder ? 'BEKU' : `${filledCount}/6`}
                            </span>
                          </div>
                        </div>
                      </button>

                      <div className="pt-2.5 border-t border-slate-100 grid grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          disabled={Boolean(exportingFolderKey)}
                          onClick={() => void handleExportFolderPdf(ws, weekNum, holidayLabel || undefined, ws)}
                          title={
                            isHolidayFolder
                              ? `Muat turun PDF ${holidayLabel} (Minggu ${weekNum})`
                              : `Muat turun PDF Kehadiran Minggu ${weekNum}`
                          }
                          className="h-8 inline-flex items-center justify-center gap-1 px-2 text-[11px] font-semibold text-[#991B1B] bg-red-50/70 hover:bg-red-100/80 border border-red-200/70 rounded-lg transition-colors disabled:opacity-60 whitespace-nowrap"
                        >
                          <FileDown className="w-3.5 h-3.5 shrink-0" />
                          {isExportingThis ? '...' : 'PDF'}
                        </button>
                        <button
                          type="button"
                          onClick={() => handlePrintWeekFolder(ws)}
                          title={
                            isHolidayFolder
                              ? `Cetak A4 ${holidayLabel} (Minggu ${weekNum})`
                              : `Cetak A4 Kehadiran Minggu ${weekNum}`
                          }
                          className="h-8 inline-flex items-center justify-center gap-1 px-2 text-[11px] font-semibold text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200/80 rounded-lg transition-colors whitespace-nowrap"
                        >
                          <Printer className="w-3.5 h-3.5 shrink-0" />
                          {isEn ? 'Print' : 'Cetak'}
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
                          onClick={() => handleOpenBreakFolder(brk)}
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
                            <div className="text-xs text-sky-700 mt-1 leading-snug">
                              {brk.note}
                            </div>
                          </div>
                          <div className="space-y-1.5 w-full">
                            <div className="grid grid-cols-6 gap-1">
                              {KELAS_LIST.map((k) => (
                                <span key={k} className="h-1.5 rounded-full bg-sky-400" />
                              ))}
                            </div>
                            <div className="flex items-center justify-between text-[11px] font-mono tabular-nums">
                              <span className="text-sky-700">
                                {brk.weekStartDates.length} {isEn ? 'WEEKS' : 'MINGGU'}
                              </span>
                              <span className="font-bold text-sky-800">BEKU</span>
                            </div>
                          </div>
                        </button>
                        <div className="pt-2.5 border-t border-sky-200/70 grid grid-cols-2 gap-1.5">
                          <button
                            type="button"
                            disabled={Boolean(exportingFolderKey)}
                            onClick={() =>
                              void handleExportFolderPdf(
                                brk.weekStartDates[0],
                                brk.afterWeek,
                                brk.label,
                                `brk_${brk.id}`
                              )
                            }
                            className="h-8 inline-flex items-center justify-center gap-1 px-2 text-[11px] font-semibold text-sky-900 bg-white hover:bg-sky-100 border border-sky-200 rounded-lg transition-colors disabled:opacity-60 whitespace-nowrap"
                          >
                            <FileDown className="w-3.5 h-3.5 shrink-0" />
                            {exportingFolderKey === `brk_${brk.id}` ? '...' : 'PDF'}
                          </button>
                          <button
                            type="button"
                            onClick={() => handlePrintWeekFolder(brk.weekStartDates[0])}
                            className="h-8 inline-flex items-center justify-center gap-1 px-2 text-[11px] font-semibold text-sky-900 bg-white hover:bg-sky-100 border border-sky-200 rounded-lg transition-colors whitespace-nowrap"
                          >
                            <Printer className="w-3.5 h-3.5 shrink-0" />
                            {isEn ? 'Print' : 'Cetak'}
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
                      onClick={() => handleOpenBreakFolder(brk)}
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
                        disabled={Boolean(exportingFolderKey)}
                        onClick={() =>
                          void handleExportFolderPdf(
                            brk.weekStartDates[0],
                            brk.afterWeek,
                            brk.label,
                            `brk_${brk.id}`
                          )
                        }
                        className="h-8 inline-flex items-center justify-center gap-1 px-2 text-[11px] font-semibold text-sky-900 bg-white hover:bg-sky-100 border border-sky-200 rounded-lg transition-colors disabled:opacity-60 whitespace-nowrap"
                      >
                        <FileDown className="w-3.5 h-3.5 shrink-0" />
                        {exportingFolderKey === `brk_${brk.id}` ? '...' : 'PDF'}
                      </button>
                      <button
                        type="button"
                        onClick={() => handlePrintWeekFolder(brk.weekStartDates[0])}
                        className="h-8 inline-flex items-center justify-center gap-1 px-2 text-[11px] font-semibold text-sky-900 bg-white hover:bg-sky-100 border border-sky-200 rounded-lg transition-colors whitespace-nowrap"
                      >
                        <Printer className="w-3.5 h-3.5 shrink-0" />
                        {isEn ? 'Print' : 'Cetak'}
                      </button>
                    </div>
                  </div>
                ))}
            </div>
          )}

          <div className="pt-2 flex justify-start">
            <BackToHomeButton label={isEn ? 'Back to Home' : 'Kembali ke Utama'} onClick={onGoHome} />
          </div>
        </div>
      )}

      {/* LEVEL 2: Inside a Cuti Penggal / Pertengahan / Akhir Persekolahan Break Folder */}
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
                  Ruang pengisian Rekod Kehadiran Murid dibekukan sepanjang tempoh cuti ini. Muat turun PDF, Excel atau cetak A4 akan memaparkan catatan cuti ini.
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
                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleOpenWeekFolder(ws, 'edit')}
                        className="h-9 inline-flex items-center justify-center gap-1.5 px-3 text-xs font-semibold rounded-xl bg-white border border-sky-200 text-sky-900 hover:bg-sky-100 whitespace-nowrap shrink-0"
                      >
                        <FolderOpen className="w-3.5 h-3.5 shrink-0" />
                        {isEn ? 'View' : 'Lihat'}
                      </button>
                      <button
                        type="button"
                        disabled={Boolean(exportingFolderKey)}
                        onClick={() =>
                          void handleExportFolderPdf(ws, openBreak.afterWeek, openBreak.label, `brkp_${ws}`)
                        }
                        className="h-9 inline-flex items-center justify-center gap-1.5 px-3 text-xs font-semibold rounded-xl bg-white border border-sky-200 text-sky-900 hover:bg-sky-100 disabled:opacity-60 whitespace-nowrap shrink-0"
                      >
                        <FileDown className="w-3.5 h-3.5 shrink-0" />
                        {exportingFolderKey === `brkp_${ws}` ? '...' : 'PDF'}
                      </button>
                      <button
                        type="button"
                        disabled={Boolean(exportingFolderKey)}
                        onClick={() =>
                          void handleExportFolderExcel(ws, openBreak.afterWeek, openBreak.label, `brkx_${ws}`)
                        }
                        className="h-9 inline-flex items-center justify-center gap-1.5 px-3 text-xs font-semibold rounded-xl bg-white border border-sky-200 text-emerald-800 hover:bg-emerald-50 disabled:opacity-60 whitespace-nowrap shrink-0"
                      >
                        <FileSpreadsheet className="w-3.5 h-3.5 shrink-0" />
                        Excel
                      </button>
                      <button
                        type="button"
                        onClick={() => handlePrintWeekFolder(ws)}
                        className="h-9 inline-flex items-center justify-center gap-1.5 px-3 text-xs font-semibold rounded-xl bg-sky-700 text-white hover:bg-sky-800 whitespace-nowrap shrink-0"
                      >
                        <Printer className="w-3.5 h-3.5 shrink-0" />
                        {isEn ? 'Print A4' : 'Cetak A4'}
                      </button>
                    </div>
                  </div>
                );
              })}
              <div className="pt-3 border-t border-sky-200/80 flex items-center gap-1.5 flex-wrap">
                <BackToHomeButton label={isEn ? 'Back to Home' : 'Kembali ke Utama'} onClick={onGoHome} />
                <button
                  type="button"
                  onClick={() => setScreen('folders')}
                  className="h-9 inline-flex items-center justify-center gap-1.5 px-3 text-xs font-bold text-white bg-slate-700 hover:bg-slate-600 active:bg-slate-800 border-2 border-slate-700 rounded-xl shadow-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5 stroke-[2.5] shrink-0" />
                  {isEn ? 'All Folders' : 'Semua Folder'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* LEVEL 3: Inside a Week Folder — Interactive Edit */}
      {screen === 'week' && mode === 'edit' && (
        <div className="no-print max-w-4xl mx-auto apple-card rounded-3xl overflow-hidden">
          <div className="h-1.5 bg-gradient-to-r from-[#0E5A36] via-emerald-600 to-teal-500" />
          {/* Class Tabs */}
          <div className="px-3.5 sm:px-4 py-3 border-b border-slate-200/80 flex flex-col gap-2.5 bg-emerald-50/40">
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-1 p-0.5 bg-emerald-950/6 rounded-xl">
              {KELAS_LIST.map((k) => {
                const active = selectedKelas === k;
                const isDirty = drafts[k].dirty;
                return (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setSelectedKelas(k)}
                    className={`h-8 inline-flex items-center justify-center px-2 text-xs font-semibold rounded-lg transition-all whitespace-nowrap ${
                      active
                        ? 'bg-[#0E5A36] text-white shadow-xs'
                        : 'text-slate-600 hover:text-[#0E5A36] hover:bg-white/70'
                    }`}
                  >
                    {k}
                    {isDirty ? ' *' : ''}
                  </button>
                );
              })}
            </div>

            {isAttendanceEditable && (
              <button
                type="button"
                disabled={saving}
                onClick={() => saveClass(selectedKelas)}
                className="w-full sm:w-auto sm:self-end h-9 inline-flex items-center justify-center gap-1.5 px-3 text-xs font-semibold text-white bg-[#0E5A36] hover:bg-emerald-800 rounded-xl shadow-sm transition-colors whitespace-nowrap disabled:opacity-60"
              >
                <Save className="w-3.5 h-3.5 shrink-0" />
                {saving ? 'Menyimpan...' : `Simpan ${selectedKelas}`}
              </button>
            )}
          </div>

          {effectiveIsHolidayWeek ? (
            <div className="px-4 py-3 bg-sky-50 border-b border-sky-200 flex items-start sm:items-center gap-2.5 text-xs sm:text-sm text-sky-950">
              <Lock className="w-4 h-4 text-sky-700 shrink-0 mt-0.5 sm:mt-0" />
              <div>
                <strong>Minggu Cuti: {effectiveHolidayLabel}</strong> — Ruang pengisian kehadiran murid dibekukan bagi minggu ini.
                {isKpmFullHoliday
                  ? ' (Kalendar Akademik KPM 2027 Kumpulan A — Negeri Kedah).'
                  : <> Tukar ruangan <em>Minggu</em> di atas kembali kepada nombor untuk membuka semula.</>}
              </div>
            </div>
          ) : partialHolidaySummary ? (
            <div className="px-4 py-2.5 bg-sky-50/90 border-b border-sky-200 flex items-start sm:items-center gap-2.5 text-xs text-sky-950">
              <Lock className="w-3.5 h-3.5 text-sky-700 shrink-0 mt-0.5 sm:mt-0" />
              <div>
                <strong>Cuti KPM 2027 (Kumpulan A) dibekukan:</strong> {partialHolidaySummary}
              </div>
            </div>
          ) : null}

          {/* Attendance Legend */}
          <div className="px-4 py-2.5 border-b border-slate-200/80 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 bg-white/60">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className="font-semibold text-slate-700">
                {effectiveIsHolidayWeek
                  ? 'Status: Minggu Cuti Sekolah'
                  : canEdit
                  ? 'Klik petak untuk tukar:'
                  : 'Mod Lihat Sahaja:'}
              </span>
              <span><strong>H</strong> Hadir</span>
              <span><strong>T</strong> Tidak Hadir</span>
              <span><strong>S</strong> Sakit</span>
              <span><strong>C</strong> Cuti</span>
              <span><strong>—</strong> Kosong</span>
            </div>
            <div className="font-mono tabular-nums font-bold text-[#0E5A36] bg-emerald-50 border border-emerald-200/70 px-2.5 py-1 rounded-lg">
              {effectiveIsHolidayWeek
                ? effectiveHolidayLabel
                : `${selectedKelas}: ${currentStats.peratusKehadiran.toFixed(1)}%`}
            </div>
          </div>

          {/* Unified Portrait Table (Phone, Tablet & Desktop): Bil + Nama Murid di sebelah kiri Ahad, 1 baris */}
          <div className="overflow-x-auto">
            <table className="w-full text-xs sm:text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-[10px] sm:text-xs text-slate-700">
                <tr>
                  <th className="py-2.5 px-1 sm:px-2 text-center w-7 sm:w-10 font-semibold whitespace-nowrap">
                    Bil
                  </th>
                  <th className="py-2.5 px-1.5 sm:px-3 text-left font-semibold whitespace-nowrap">
                    Nama Murid ({selectedKelas})
                  </th>
                  {HARI_PERSEKOLAHAN.map((hari, i) => {
                    const kpmDayHol = kpmDayHolidays[i];
                    return (
                      <th
                        key={hari}
                        title={kpmDayHol ? `${hari}: ${kpmDayHol.name} (Dibekukan)` : undefined}
                        className={`py-2 px-0.5 sm:px-1.5 text-center w-9 sm:w-[68px] font-semibold whitespace-nowrap ${
                          kpmDayHol ? 'bg-sky-50/90 text-sky-900' : ''
                        }`}
                      >
                        <div className="text-[9.5px] sm:text-xs">
                          {hari.slice(0, 3).toUpperCase()}
                        </div>
                        <div className={`font-mono text-[8px] sm:text-[10px] font-normal tabular-nums ${kpmDayHol ? 'text-sky-700' : 'text-slate-500'}`}>
                          {formatTarikhPendek(dayDates[i])}
                        </div>
                        {kpmDayHol && !effectiveIsHolidayWeek ? (
                          <div className="mt-1 inline-flex items-center justify-center gap-0.5 px-1 py-0.5 text-[7.5px] sm:text-[9px] font-bold text-sky-800 bg-sky-100 border border-sky-200 rounded leading-none">
                            <Lock className="w-2.5 h-2.5 hidden sm:inline" />
                            CUTI
                          </div>
                        ) : isAttendanceEditable ? (
                          <div className="mt-1 flex flex-col items-center gap-0.5 sm:gap-1">
                            {!currentDraft.dayHolidays[i] && (
                              <button
                                type="button"
                                onClick={() => markAllPresentForDay(selectedKelas, i)}
                                className="inline-flex items-center justify-center gap-0.5 w-full py-0.5 px-0.5 text-[8px] sm:text-[10px] font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded leading-none"
                                title={`Tanda semua Hadir untuk ${hari}`}
                              >
                                <CheckCheck className="w-2.5 h-2.5 hidden sm:inline" />
                                <span className="sm:hidden">H</span>
                                <span className="hidden sm:inline">Semua</span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => toggleHoliday(selectedKelas, i)}
                              className={`w-full py-0.5 px-0.5 text-[8px] sm:text-[10px] font-semibold rounded border leading-none ${
                                currentDraft.dayHolidays[i]
                                  ? 'bg-slate-800 text-white border-slate-800'
                                  : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                              }`}
                              title={
                                currentDraft.dayHolidays[i]
                                  ? `Buka semula ${hari}`
                                  : `Tandakan ${hari} sebagai Cuti`
                              }
                            >
                              <span className="sm:hidden">
                                {currentDraft.dayHolidays[i] ? 'B' : 'C'}
                              </span>
                              <span className="hidden sm:inline">
                                {currentDraft.dayHolidays[i] ? 'Buka' : 'Cuti'}
                              </span>
                            </button>
                          </div>
                        ) : null}
                      </th>
                    );
                  })}
                </tr>
              </thead>

              <tbody className="divide-y divide-slate-100">
                {Array.from({ length: Math.max(MIN_CLASS_ROWS, currentStudents.length) }, (_, idx) => {
                  const stu = currentStudents[idx];
                  if (!stu) {
                    return (
                      <tr key={`empty-edit-${selectedKelas}-${idx}`} className="bg-white/40">
                        <td className="py-2 px-1 sm:px-2 text-center font-mono tabular-nums text-slate-300 text-[10px] sm:text-xs whitespace-nowrap">
                          {idx + 1}
                        </td>
                        <td className="py-2 px-1.5 sm:px-3 text-[9.5px] sm:text-xs md:text-[13px] text-slate-300 whitespace-nowrap">
                          &nbsp;
                        </td>
                        {HARI_PERSEKOLAHAN.map((_, i) => (
                          <td
                            key={i}
                            className={`py-1.5 px-0.5 sm:px-1 text-center ${
                              currentEffectiveHolidays[i]
                                ? 'bg-sky-50/70 text-[8px] sm:text-[10px] font-semibold text-sky-600'
                                : ''
                            }`}
                          >
                            {currentEffectiveHolidays[i] ? (
                              'CUTI'
                            ) : (
                              <span className="inline-block w-7 h-7 sm:w-11 sm:h-9 rounded-lg sm:rounded-xl border border-dashed border-slate-200/80 bg-slate-50/40 align-middle" />
                            )}
                          </td>
                        ))}
                      </tr>
                    );
                  }

                  return (
                    <tr key={stu.id} className="hover:bg-slate-50/70">
                      <td className="py-2 px-1 sm:px-2 text-center font-mono tabular-nums text-slate-500 text-[10px] sm:text-xs whitespace-nowrap">
                        {idx + 1}
                      </td>
                      <td className="py-2 px-1.5 sm:px-3 font-medium text-slate-900 text-[9.5px] sm:text-xs md:text-[13px] whitespace-nowrap">
                        {stu.nama}
                      </td>
                      {HARI_PERSEKOLAHAN.map((hari, i) => {
                        if (currentEffectiveHolidays[i]) {
                          return (
                            <td
                              key={i}
                              title={kpmDayHolidays[i]?.name || 'Cuti'}
                              className="py-1.5 px-0.5 sm:px-1 text-center bg-sky-50/80 text-[8px] sm:text-[10px] font-semibold text-sky-700 whitespace-nowrap"
                            >
                              CUTI
                            </td>
                          );
                        }
                        const ch = getChar(selectedKelas, stu.id, i);
                        const meta = ATTENDANCE_META[ch];
                        return (
                          <td key={i} className="py-1.5 px-0.5 sm:px-1 text-center">
                            <button
                              type="button"
                              disabled={!isAttendanceEditable}
                              onClick={() =>
                                isAttendanceEditable && setChar(selectedKelas, stu.id, i, nextAttendanceChar(ch))
                              }
                              title={isAttendanceEditable ? `${stu.nama} (${hari}): ${meta.label} — klik untuk tukar` : meta.label}
                              aria-label={`${stu.nama} - ${hari}: ${meta.label}`}
                              className={`w-7 h-7 sm:w-11 sm:h-9 rounded-lg sm:rounded-xl border text-[10px] sm:text-xs font-bold transition-all active:scale-95 disabled:cursor-default ${meta.colorClass}`}
                            >
                              {ch === '-' ? '—' : ch}
                            </button>
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>

              <tfoot className="bg-slate-50 border-t-2 border-slate-200 text-[10px] sm:text-xs font-semibold">
                <tr>
                  <td colSpan={2} className="py-2 px-1.5 sm:px-3 text-right text-slate-700 whitespace-nowrap">
                    Jumlah Hadir
                  </td>
                  {currentStats.dailyHadir.map((n, i) => (
                    <td
                      key={i}
                      className="py-2 px-0.5 sm:px-1 text-center font-mono tabular-nums text-emerald-800 whitespace-nowrap"
                    >
                      {currentEffectiveHolidays[i] ? (
                        <span className="text-sky-700">CUTI</span>
                      ) : (
                        n
                      )}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td colSpan={2} className="py-2 px-1.5 sm:px-3 text-right text-slate-700 whitespace-nowrap">
                    Tidak Hadir
                  </td>
                  {currentStats.dailyTidakHadir.map((n, i) => (
                    <td
                      key={i}
                      className="py-2 px-0.5 sm:px-1 text-center font-mono tabular-nums text-red-800 whitespace-nowrap"
                    >
                      {currentEffectiveHolidays[i] ? (
                        <span className="text-sky-700">CUTI</span>
                      ) : (
                        n
                      )}
                    </td>
                  ))}
                </tr>
                <tr className="bg-emerald-50/90">
                  <td colSpan={2} className="py-2.5 px-1.5 sm:px-3 text-right text-[#0E5A36] whitespace-nowrap">
                    Rumusan ({selectedKelas})
                  </td>
                  <td colSpan={5} className="py-2.5 px-1 sm:px-2 text-center text-[#0E5A36] tabular-nums">
                    {effectiveIsHolidayWeek ? (
                      <span className="font-semibold text-sky-900 text-[10px] sm:text-xs">
                        {effectiveHolidayLabel} (Dibekukan)
                      </span>
                    ) : (
                      <span className="inline-flex flex-wrap items-center justify-center gap-x-2.5 sm:gap-x-4 gap-y-0.5 font-mono text-[10px] sm:text-xs font-bold">
                        <span>H: {currentStats.totalHadir}</span>
                        <span className="text-red-700">TH: {currentStats.totalTidakHadir}</span>
                        <span className="text-[#0E5A36]">%: {currentStats.peratusKehadiran.toFixed(1)}%</span>
                      </span>
                    )}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      )}

      {/* Mode 2: Official Print Preview (A4 Portrait, 2 Classes per Page — always printed on window.print) */}
      <div className={screen === 'week' && mode === 'print' ? 'space-y-6 pb-2' : 'hidden print:block'}>
        {(() => {
          const calcPageRowMm = (compact: boolean) => {
            let minMm = 12; // Match Saujana 6 (Page 3) cap across all 6 classes
            KELAS_PAIRS.forEach(([kA, kB], idx) => {
              const last = idx === KELAS_PAIRS.length - 1;
              const tot =
                Math.max(1, activeStudentsByClass[kA].length) +
                Math.max(1, activeStudentsByClass[kB].length);
              const fixedMm = (last ? 148 : 102) - (compact ? 18 : 0);
              const avail = Math.max(tot * 4.8, 276 - fixedMm);
              minMm = Math.min(minMm, avail / tot);
            });
            return minMm;
          };
          const uniformCompact = calcPageRowMm(false) < 5.6;
          const uniformRowHeightMm = Number(
            Math.max(4.6, Math.min(12, calcPageRowMm(uniformCompact))).toFixed(2)
          );

          return KELAS_PAIRS.map(([kelasA, kelasB], pageIdx) => {
            const isLastPage = pageIdx === KELAS_PAIRS.length - 1;
            const useCompact = uniformCompact;
            const rowHeightMm = uniformRowHeightMm;

            return (
            <div
              key={`${kelasA}-${kelasB}`}
              className="print-sheet print-page-break bg-white border border-slate-300 shadow-sm mx-auto w-full max-w-[210mm] min-h-[297mm] print:h-[280mm] pl-8 sm:pl-[22mm] pr-3 sm:pr-[10mm] py-4 sm:py-[8mm] print:p-0 flex flex-col justify-between"
            >
              <div className="flex-1 flex flex-col justify-between gap-2">
                <div>
                  <OfficialLetterhead
                    compact
                    title="REKOD KEHADIRAN MURID"
                    subtitle={`${effectiveIsHolidayWeek ? effectiveHolidayLabel.toUpperCase() : `Minggu ${minggu}`} · ${formatTarikhMelayu(dayDates[0])} hingga ${formatTarikhMelayu(dayDates[4])} · ${kelasA} & ${kelasB} (Muka Surat ${pageIdx + 1}/3)`}
                  />

                  {/* Kelas A */}
                  {renderPrintClassTable(kelasA, rowHeightMm, useCompact)}
                </div>

                {/* Partition space between the 2 classes */}
                <div className="my-1 border-t border-dashed border-slate-400" aria-hidden="true" />

                {/* Kelas B */}
                <div>
                  {renderPrintClassTable(kelasB, rowHeightMm, useCompact)}

                  {/* Rumusan Keseluruhan Harian PPKI — diletakkan selepas Saujana 6 pada muka surat ketiga */}
                  {isLastPage && (() => {
                    const allDayHolidays = HARI_PERSEKOLAHAN.map(
                      (_, i) =>
                        effectiveIsHolidayWeek ||
                        Boolean(kpmDayHolidays[i]) ||
                        KELAS_LIST.every((k) => Boolean(drafts[k]?.dayHolidays[i]))
                    );
                    return (
                      <div className="mt-4 print-avoid-break">
                        <div className="bg-slate-100 border border-slate-900 border-b-0 px-2.5 py-1.5 text-[9.5px] print:text-[9.5pt] font-bold text-slate-950 uppercase tracking-wide">
                          {effectiveIsHolidayWeek
                            ? `Rumusan Keseluruhan Harian PPKI — Catatan: ${effectiveHolidayLabel.toUpperCase()}`
                            : `Rumusan Keseluruhan Harian PPKI (Saujana 1 hingga Saujana 6 — Minggu ${minggu})`}
                        </div>
                        <div className="overflow-x-auto print:overflow-visible">
                          <table className="w-full border border-slate-900 text-[9.5px] print:text-[10.5pt] leading-tight table-fixed">
                            <thead>
                              <tr className="bg-slate-50 font-bold">
                                <th className="border border-slate-900 py-1.5 px-2 text-left w-[66%] print:text-[9pt]">
                                  Perkara
                                </th>
                                {HARI_PERSEKOLAHAN.map((hari, i) => (
                                  <th
                                    key={hari}
                                    className="border border-slate-900 py-1.5 px-0.5 text-center w-[6.8%] print:text-[7.8pt]"
                                  >
                                    <div>{hari.slice(0, 3).toUpperCase()}</div>
                                    <div className="font-mono text-[6.5px] sm:text-[7.5px] print:text-[6.8pt] font-normal tabular-nums mt-0.5">
                                      {formatTarikhPendek(dayDates[i])}
                                    </div>
                                  </th>
                                ))}
                              </tr>
                            </thead>
                            <tbody>
                              <tr className="bg-white h-[30px] print:h-[9.5mm]">
                                <td className="border border-slate-900 px-2 font-bold text-slate-900">
                                  Jumlah Murid Hadir
                                </td>
                                {allDayHolidays.map((hol, i) => (
                                  <td
                                    key={i}
                                    className={`border border-slate-900 px-0.5 text-center ${
                                      hol ? 'bg-slate-100 text-[6.5pt] font-bold text-slate-600' : ''
                                    }`}
                                  >
                                    {hol ? 'CUTI' : '\u00A0'}
                                  </td>
                                ))}
                              </tr>
                              <tr className="bg-white h-[30px] print:h-[9.5mm]">
                                <td className="border border-slate-900 px-2 font-bold text-slate-900">
                                  Jumlah Murid Tidak Hadir
                                </td>
                                {allDayHolidays.map((hol, i) => (
                                  <td
                                    key={i}
                                    className={`border border-slate-900 px-0.5 text-center ${
                                      hol ? 'bg-slate-100 text-[6.5pt] font-bold text-slate-600' : ''
                                    }`}
                                  >
                                    {hol ? 'CUTI' : '\u00A0'}
                                  </td>
                                ))}
                              </tr>
                              <tr className="bg-white h-[30px] print:h-[9.5mm]">
                                <td className="border border-slate-900 px-2 font-bold text-slate-900">
                                  Peratus Kehadiran Murid (%)
                                </td>
                                {allDayHolidays.map((hol, i) => (
                                  <td
                                    key={i}
                                    className={`border border-slate-900 px-1 font-mono font-bold ${
                                      hol
                                        ? 'bg-slate-100 text-[6.5pt] text-center text-slate-600'
                                        : 'text-right text-slate-500'
                                    }`}
                                  >
                                    {hol ? 'CUTI' : '%'}
                                  </td>
                                ))}
                              </tr>
                            </tbody>
                          </table>
                        </div>
                      </div>
                    );
                  })()}
                </div>
              </div>

              <div className="mt-2 pt-1.5 border-t border-slate-300 flex items-center justify-between gap-3 text-[7.5px] print:text-[7.2pt] text-slate-600">
                <span>
                  {effectiveIsHolidayWeek
                    ? `Catatan: ${effectiveHolidayLabel} (Pengisian kehadiran dibekukan)`
                    : partialHolidaySummary
                    ? `Cuti: ${partialHolidaySummary}`
                    : 'Petunjuk: ( / ) Hadir · ( 0 ) Tidak Hadir · ( S ) Sakit/MC · ( C ) Cuti Bersebab'}
                </span>
                <span className="whitespace-nowrap shrink-0">Muka Surat {pageIdx + 1}/3</span>
              </div>
            </div>
          );
        });
        })()}
        {mode === 'print' && (
          <div className="no-print max-w-[210mm] mx-auto pt-2 flex justify-start">
            <BackToHomeButton onClick={onGoHome} />
          </div>
        )}
      </div>
    </div>
  );
};
