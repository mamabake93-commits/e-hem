import React from 'react';
import {
  CheckCheck,
  ChevronLeft,
  ChevronRight,
  FileDown,
  FileSpreadsheet,
  Lock,
  Printer,
  Save,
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
  type WeeklyAttendanceRecord,
} from '../types';
import {
  addDaysToDateStr,
  formatTarikhMelayu,
  formatTarikhPendek,
  getWeekStartSunday,
  parseWeekInput,
} from '../lib/dateUtils';
import {
  CALENDAR_2027_KUMPULAN_A_INFO,
  KPM_2027_WEEKS,
  formatKpm2027HolidaySummary,
  getKpm2027HolidayLabels,
  getKpm2027Week,
  getKpm2027WeekDayHolidays,
} from '../lib/academicCalendar2027';
import { saveWeeklyAttendance, syncDraftDutyReportsForWeek } from '../lib/dataService';
import { computeAttendanceStats } from '../lib/exportExcel';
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

export const AttendanceView: React.FC<AttendanceViewProps> = ({
  students,
  weekStartDate,
  dayDates,
  minggu,
  weekLabel = '',
  isHolidayWeek = false,
  attendanceMap,
  canEdit,
  onChangeWeek,
  onChangeMinggu,
  onSaveWeekMeta,
  onRefreshWeek,
  onExportExcel,
  onGoHome,
  onToast,
}) => {
  const [mode, setMode] = React.useState<'edit' | 'print'>('edit');
  const [selectedKelas, setSelectedKelas] = React.useState<KelasName>('Saujana 1');
  const [saving, setSaving] = React.useState(false);
  const [savingWeekLabel, setSavingWeekLabel] = React.useState(false);
  const [exportingPdf, setExportingPdf] = React.useState(false);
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

  const renderPrintClassTable = (kelas: KelasName) => {
    const clsStudents = activeStudentsByClass[kelas];
    const rowCount = Math.max(MIN_CLASS_ROWS, clsStudents.length);
    const rows = Array.from({ length: rowCount }, (_, i) => clsStudents[i] || null);
    const effectiveHolidays = getEffectiveDayHolidays(kelas);

    return (
      <div className="print-avoid-break">
        <div className="flex items-center justify-between bg-slate-100 border border-slate-900 border-b-0 px-2 py-0.5">
          <div className="font-bold text-[10px] text-slate-950 tracking-wide">
            KELAS: {kelas.toUpperCase()}
            {effectiveIsHolidayWeek ? ` — ${effectiveHolidayLabel.toUpperCase()}` : ''}
          </div>
          <div className="text-[8.5px] font-medium text-slate-700 tabular-nums">
            Bil. Murid: {clsStudents.length} orang
          </div>
        </div>

        <div className="overflow-x-auto print:overflow-visible">
        <table className="w-full border border-slate-900 text-[8px] sm:text-[9px] print:text-[8.5px] leading-none">
          <thead>
            <tr className="bg-slate-50">
              <th className="border border-slate-900 py-1 px-1 w-6 sm:w-8 print:w-7 text-center font-bold">
                Bil
              </th>
              <th className="border border-slate-900 py-1 px-1.5 sm:px-2 text-left font-bold whitespace-nowrap">
                Senarai Nama Murid
              </th>
              {HARI_PERSEKOLAHAN.map((hari, i) => (
                <th
                  key={hari}
                  className="border border-slate-900 py-1 px-0.5 sm:px-1 w-7 sm:w-12 print:w-11 text-center font-bold"
                >
                  <div>{hari.slice(0, 3).toUpperCase()}</div>
                  <div className="font-mono text-[6.5px] sm:text-[7.5px] print:text-[7px] font-normal tabular-nums mt-0.5">
                    {formatTarikhPendek(dayDates[i])}
                  </div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((stu, idx) => (
              <tr key={stu ? stu.id : `empty-${kelas}-${idx}`} className="h-[17px] print:h-[16px]">
                <td className="border border-slate-900 px-1 text-center font-mono tabular-nums whitespace-nowrap text-[8px]">
                  {idx + 1}
                </td>
                <td className="border border-slate-900 px-1.5 sm:px-2 font-medium text-slate-900 whitespace-nowrap">
                  {stu ? stu.nama : '\u00A0'}
                </td>
                {HARI_PERSEKOLAHAN.map((_, i) => {
                  if (effectiveHolidays[i]) {
                    return (
                      <td
                        key={i}
                        className="border border-slate-900 px-0.5 text-center text-[6.5px] font-semibold bg-slate-100 text-slate-700"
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
            ))}
          </tbody>
          <tfoot>
            <tr className="bg-slate-50 font-bold h-[19px] print:h-[18px]">
              <td colSpan={2} className="border border-slate-900 px-2 text-right text-[8.5px]">
                Jumlah Murid Hadir
              </td>
              {HARI_PERSEKOLAHAN.map((_, i) => (
                <td
                  key={i}
                  className="border border-slate-900 px-0.5 text-center"
                >
                  {effectiveHolidays[i] ? (
                    <span className="text-[6.5px] font-semibold text-slate-600">CUTI</span>
                  ) : (
                    <>&nbsp;</>
                  )}
                </td>
              ))}
            </tr>
            <tr className="bg-slate-50 font-bold h-[19px] print:h-[18px]">
              <td colSpan={2} className="border border-slate-900 px-2 text-right text-[8.5px]">
                Jumlah Murid Tidak Hadir
              </td>
              {HARI_PERSEKOLAHAN.map((_, i) => (
                <td
                  key={i}
                  className="border border-slate-900 px-0.5 text-center"
                >
                  {effectiveHolidays[i] ? (
                    <span className="text-[6.5px] font-semibold text-slate-600">CUTI</span>
                  ) : (
                    <>&nbsp;</>
                  )}
                </td>
              ))}
            </tr>
          </tfoot>
        </table>
        </div>

        {/* Total H / TH / % mingguan kelas */}
        <table className="w-full border border-slate-900 border-t-0 text-[8.5px] leading-tight">
          <thead>
            <tr className="bg-slate-100 font-bold">
              <th className="border border-slate-900 border-t-0 py-0.5 px-2 text-left w-[52%]">
                Rumusan Mingguan Kelas ({kelas})
              </th>
              <th className="border border-slate-900 border-t-0 py-0.5 px-1.5 text-center w-[16%]">
                H (Jumlah Hadir)
              </th>
              <th className="border border-slate-900 border-t-0 py-0.5 px-1.5 text-center w-[16%]">
                TH (Tidak Hadir)
              </th>
              <th className="border border-slate-900 border-t-0 py-0.5 px-1.5 text-center w-[16%]">
                % (Peratus)
              </th>
            </tr>
          </thead>
          <tbody>
            <tr className="bg-white h-[21px] print:h-[20px]">
              <td className="border border-slate-900 px-2 text-[8px] text-slate-600">
                {effectiveIsHolidayWeek
                  ? `Catatan: ${effectiveHolidayLabel}`
                  : partialHolidaySummary
                  ? `Cuti: ${partialHolidaySummary}`
                  : 'Jumlah keseluruhan kehadiran minggu ini'}
              </td>
              <td className="border border-slate-900 px-1.5 text-center font-semibold">
                {effectiveIsHolidayWeek ? 'CUTI' : '\u00A0'}
              </td>
              <td className="border border-slate-900 px-1.5 text-center font-semibold">
                {effectiveIsHolidayWeek ? 'CUTI' : '\u00A0'}
              </td>
              <td className={`border border-slate-900 px-1.5 font-mono text-slate-700 ${effectiveIsHolidayWeek ? 'text-center font-bold' : 'text-right pr-2'}`}>
                {effectiveIsHolidayWeek ? 'CUTI' : '%'}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    );
  };

  return (
    <div className="space-y-5">
      {/* Toolbar (hidden on print) */}
      <div className="no-print flex flex-col gap-4">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <DieCutIconSticker variant="green" icon="calendar" size="sm" tilt={-3} />
            <div>
              <h2 className="text-xl sm:text-2xl font-bold text-[#0E5A36] tracking-tight">
                Rekod Kehadiran Mingguan
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
                {effectiveIsHolidayWeek ? effectiveHolidayLabel : `Minggu ${minggu}`} (Ahad–Khamis)
                <span className="mx-2 text-slate-300" aria-hidden="true">·</span>
                {formatTarikhMelayu(dayDates[0])} hingga {formatTarikhMelayu(dayDates[4])}
                {kpmWeek && (
                  <>
                    <span className="mx-2 text-slate-300" aria-hidden="true">·</span>
                    <span className="font-semibold text-[#0E5A36]">
                      KPM {CALENDAR_2027_KUMPULAN_A_INFO.tahun} Kump. {CALENDAR_2027_KUMPULAN_A_INFO.kumpulan}
                      {kpmWeek.penggal !== 'Cuti' ? ` (${kpmWeek.penggal})` : ''}
                    </span>
                  </>
                )}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <BackToHomeButton onClick={onGoHome} />

            <div className="h-9 inline-flex items-center gap-0.5 p-0.5 bg-emerald-950/8 rounded-xl shrink-0">
              <button
                type="button"
                onClick={() => setMode('edit')}
                className={`h-8 inline-flex items-center justify-center px-2.5 text-xs font-semibold rounded-lg transition-all whitespace-nowrap shrink-0 ${
                  mode === 'edit' ? 'bg-white text-[#0E5A36] shadow-xs' : 'text-slate-600 hover:text-[#0E5A36]'
                }`}
              >
                {canEdit ? 'Edit' : 'Jadual'}
              </button>
              <button
                type="button"
                onClick={() => setMode('print')}
                className={`h-8 inline-flex items-center justify-center px-2.5 text-xs font-semibold rounded-lg transition-all whitespace-nowrap shrink-0 ${
                  mode === 'print' ? 'bg-white text-[#0E5A36] shadow-xs' : 'text-slate-600 hover:text-[#0E5A36]'
                }`}
              >
                Pratonton
              </button>
            </div>

            <button
              type="button"
              disabled={exportingPdf}
              onClick={handleExportPdf}
              className="h-9 inline-flex items-center justify-center gap-1.5 px-3 text-xs font-semibold text-slate-700 bg-white/90 border border-slate-200 hover:bg-red-50/70 hover:border-red-200 rounded-xl shadow-xs transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
            >
              <FileDown className="w-3.5 h-3.5 text-[#991B1B] shrink-0" />
              {exportingPdf ? 'Menjana...' : 'PDF'}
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
              Cetak A4
            </button>
          </div>
        </div>

        {/* Week Selector + Save Bar */}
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
      </div>

      {/* Mode 1: Interactive Edit (Portrait Table, Bil & Single-Line Name Left of Ahad) */}
      {mode === 'edit' && (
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

          <div className="p-4 border-t border-slate-200/80 bg-white/70">
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Catatan Mingguan Kelas {selectedKelas} (Pilihan)
            </label>
            <input
              type="text"
              disabled={!isAttendanceEditable}
              maxLength={MAX_LENGTHS.catatanMingguan}
              value={effectiveIsHolidayWeek ? effectiveHolidayLabel : currentDraft.catatanMingguan}
              onChange={(e) =>
                setDrafts((prev) => ({
                  ...prev,
                  [selectedKelas]: {
                    ...prev[selectedKelas],
                    catatanMingguan: e.target.value,
                    dirty: true,
                  },
                }))
              }
              placeholder={canEdit ? 'Contoh: Aktiviti terapi renang hari Selasa, 1 murid MC minggu ini.' : 'Tiada catatan'}
              className="w-full min-h-[42px] px-3.5 py-2 text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#0E5A36] disabled:bg-slate-50 disabled:text-slate-600"
            />
            <div className="mt-4 pt-3 border-t border-slate-200/80 flex justify-start">
              <BackToHomeButton onClick={onGoHome} />
            </div>
          </div>
        </div>
      )}

      {/* Mode 2: Official Print Preview (A4 Portrait, 2 Classes per Page — always printed on window.print) */}
      <div className={mode === 'print' ? 'space-y-6 pb-2' : 'hidden print:block'}>
        {KELAS_PAIRS.map(([kelasA, kelasB], pageIdx) => {
          const isLastPage = pageIdx === KELAS_PAIRS.length - 1;

          return (
            <div
              key={`${kelasA}-${kelasB}`}
              className="print-sheet print-page-break bg-white border border-slate-300 shadow-sm mx-auto w-full max-w-[210mm] min-h-[297mm] p-3 sm:p-5 print:p-0 flex flex-col justify-between"
            >
              <div>
                <OfficialLetterhead
                  compact
                  title="REKOD KEHADIRAN MURID"
                  subtitle={`${effectiveIsHolidayWeek ? effectiveHolidayLabel.toUpperCase() : `Minggu ${minggu}`} · ${formatTarikhMelayu(dayDates[0])} hingga ${formatTarikhMelayu(dayDates[4])} · ${kelasA} & ${kelasB} (Muka Surat ${pageIdx + 1}/3)`}
                />

                {/* Kelas A */}
                {renderPrintClassTable(kelasA)}

                {/* Partition space between the 2 classes */}
                <div className="my-2.5 border-t border-dashed border-slate-400" aria-hidden="true" />

                {/* Kelas B */}
                {renderPrintClassTable(kelasB)}
              </div>

              {/* Rumusan Keseluruhan Mingguan PPKI — diletakkan pada muka surat ketiga sahaja */}
              {isLastPage ? (
                <div className="mt-2.5 border border-slate-900 bg-slate-50 p-2 print-avoid-break">
                  <div className="text-[9px] font-bold text-slate-950 uppercase tracking-wide mb-1">
                    {effectiveIsHolidayWeek
                      ? `Rumusan Keseluruhan Mingguan PPKI — Catatan: ${effectiveHolidayLabel.toUpperCase()}`
                      : `Rumusan Keseluruhan Mingguan PPKI (Saujana 1 hingga Saujana 6 — Minggu ${minggu})`}
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-center">
                    <div className="border border-slate-900 bg-white py-1 px-2">
                      <div className="text-[7.5px] text-slate-600 font-semibold uppercase">
                        Jumlah Murid Hadir
                      </div>
                      <div className="h-5 flex items-center justify-center text-[11px] font-bold font-mono text-slate-950">
                        {effectiveIsHolidayWeek ? 'CUTI' : '\u00A0'}
                      </div>
                    </div>
                    <div className="border border-slate-900 bg-white py-1 px-2">
                      <div className="text-[7.5px] text-slate-600 font-semibold uppercase">
                        Jumlah Murid Tidak Hadir
                      </div>
                      <div className="h-5 flex items-center justify-center text-[11px] font-bold font-mono text-slate-950">
                        {effectiveIsHolidayWeek ? 'CUTI' : '\u00A0'}
                      </div>
                    </div>
                    <div className="border border-slate-900 bg-white py-1 px-2">
                      <div className="text-[7.5px] text-slate-600 font-semibold uppercase">
                        Peratus Kehadiran Murid
                      </div>
                      <div className={`h-5 flex items-center text-[10px] font-bold font-mono text-slate-700 ${effectiveIsHolidayWeek ? 'justify-center' : 'justify-end pr-2'}`}>
                        {effectiveIsHolidayWeek ? effectiveHolidayLabel : '%'}
                      </div>
                    </div>
                  </div>
                  <div className="mt-1.5 flex items-center justify-between gap-3 text-[7.5px] text-slate-600">
                    <span>
                      {effectiveIsHolidayWeek
                        ? `Catatan: ${effectiveHolidayLabel} (Pengisian kehadiran dibekukan)`
                        : partialHolidaySummary
                        ? `Cuti: ${partialHolidaySummary}`
                        : 'Petunjuk: ( / ) Hadir · ( 0 ) Tidak Hadir · ( S ) Sakit/MC · ( C ) Cuti Bersebab'}
                    </span>
                    <span className="whitespace-nowrap shrink-0">Tandatangan Penyelaras HEM: ________________________</span>
                  </div>
                </div>
              ) : (
                <div className="mt-2 pt-1.5 border-t border-slate-300 flex items-center justify-between gap-3 text-[7.5px] text-slate-600">
                  <span>
                    {effectiveIsHolidayWeek
                      ? `Catatan: ${effectiveHolidayLabel}`
                      : partialHolidaySummary
                      ? `Cuti: ${partialHolidaySummary}`
                      : 'Petunjuk: ( / ) Hadir · ( 0 ) Tidak Hadir · ( S ) Sakit/MC · ( C ) Cuti Bersebab'}
                  </span>
                  <span className="whitespace-nowrap shrink-0">Muka Surat {pageIdx + 1}/3</span>
                </div>
              )}
            </div>
          );
        })}
        {mode === 'print' && (
          <div className="no-print max-w-[210mm] mx-auto pt-2 flex justify-start">
            <BackToHomeButton onClick={onGoHome} />
          </div>
        )}
      </div>
    </div>
  );
};
