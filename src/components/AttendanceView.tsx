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
import { saveWeeklyAttendance, syncDraftDutyReportsForWeek } from '../lib/dataService';
import { computeAttendanceStats } from '../lib/exportExcel';
import { exportWeeklyAttendancePdf } from '../lib/exportPdf';
import { OfficialLetterhead } from './OfficialLetterhead';
import { DieCutIconSticker } from './DieCutSticker';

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
  onToast,
}) => {
  const [mode, setMode] = React.useState<'edit' | 'print'>('edit');
  const [selectedKelas, setSelectedKelas] = React.useState<KelasName>('Saujana 1');
  const [saving, setSaving] = React.useState(false);
  const [savingWeekLabel, setSavingWeekLabel] = React.useState(false);
  const [exportingPdf, setExportingPdf] = React.useState(false);
  const effectiveHolidayLabel = isHolidayWeek ? weekLabel.trim() : '';
  const isAttendanceEditable = canEdit && !isHolidayWeek;
  const [mingguInput, setMingguInput] = React.useState<string>(() =>
    isHolidayWeek && weekLabel ? weekLabel : String(minggu)
  );

  React.useEffect(() => {
    setMingguInput(isHolidayWeek && weekLabel ? weekLabel : String(minggu));
  }, [weekStartDate, minggu, weekLabel, isHolidayWeek]);

  const weekInputChanged = React.useMemo(() => {
    const expected = isHolidayWeek && weekLabel ? weekLabel.trim() : String(minggu);
    return mingguInput.trim() !== expected;
  }, [mingguInput, isHolidayWeek, weekLabel, minggu]);

  const handleSaveWeekLabel = async () => {
    if (!canEdit) return;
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

  const saveClass = async (kelas: KelasName) => {
    if (isHolidayWeek) {
      onToast(`Minggu ini dibekukan (${effectiveHolidayLabel}).`, 'error');
      return;
    }
    setSaving(true);
    try {
      const d = drafts[kelas];
      const clsStudents = activeStudentsByClass[kelas];
      const stats = computeAttendanceStats(clsStudents, d.entries, d.dayHolidays);
      await saveWeeklyAttendance({
        weekStartDate,
        weekEndDate: dayDates[4],
        minggu,
        kelas,
        dayDates,
        entries: d.entries,
        dayHolidays: d.dayHolidays,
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
    if (isHolidayWeek) {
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
        const stats = computeAttendanceStats(clsStudents, d.entries, d.dayHolidays);
        await saveWeeklyAttendance({
          weekStartDate,
          weekEndDate: dayDates[4],
          minggu,
          kelas: k,
          dayDates,
          entries: d.entries,
          dayHolidays: d.dayHolidays,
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
        effectiveHolidayLabel || undefined
      );
      onToast(
        isHolidayWeek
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
        drafts[k].dayHolidays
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
  }, [activeStudentsByClass, drafts]);

  const currentStudents = activeStudentsByClass[selectedKelas];
  const currentDraft = drafts[selectedKelas];
  const currentStats = computeAttendanceStats(
    currentStudents,
    currentDraft.entries,
    currentDraft.dayHolidays
  );
  const dirtyCount = KELAS_LIST.filter((k) => drafts[k].dirty).length;

  const renderPrintClassTable = (kelas: KelasName) => {
    const clsStudents = activeStudentsByClass[kelas];
    const d = drafts[kelas];
    const rowCount = Math.max(MIN_CLASS_ROWS, clsStudents.length);
    const rows = Array.from({ length: rowCount }, (_, i) => clsStudents[i] || null);
    const effectiveHolidays = isHolidayWeek ? [true, true, true, true, true] : d.dayHolidays;

    return (
      <div className="print-avoid-break">
        <div className="flex items-center justify-between bg-slate-100 border border-slate-900 border-b-0 px-2 py-0.5">
          <div className="font-bold text-[10px] text-slate-950 tracking-wide">
            KELAS: {kelas.toUpperCase()}
            {isHolidayWeek ? ` — ${effectiveHolidayLabel.toUpperCase()}` : ''}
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
                {isHolidayWeek ? `Catatan: ${effectiveHolidayLabel}` : 'Jumlah keseluruhan kehadiran minggu ini'}
              </td>
              <td className="border border-slate-900 px-1.5 text-center font-semibold">
                {isHolidayWeek ? 'CUTI' : '\u00A0'}
              </td>
              <td className="border border-slate-900 px-1.5 text-center font-semibold">
                {isHolidayWeek ? 'CUTI' : '\u00A0'}
              </td>
              <td className={`border border-slate-900 px-1.5 font-mono text-slate-700 ${isHolidayWeek ? 'text-center font-bold' : 'text-right pr-2'}`}>
                {isHolidayWeek ? 'CUTI' : '%'}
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
                {isHolidayWeek ? effectiveHolidayLabel : `Minggu ${minggu}`} (Ahad–Khamis)
                <span className="mx-2 text-slate-300" aria-hidden="true">·</span>
                {formatTarikhMelayu(dayDates[0])} hingga {formatTarikhMelayu(dayDates[4])}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 p-1 bg-emerald-950/8 rounded-2xl">
              <button
                type="button"
                onClick={() => setMode('edit')}
                className={`min-h-[38px] px-3.5 py-1.5 text-xs font-semibold rounded-xl transition-all whitespace-nowrap shrink-0 ${
                  mode === 'edit' ? 'bg-white text-[#0E5A36] shadow-sm' : 'text-slate-600 hover:text-[#0E5A36]'
                }`}
              >
                {canEdit ? 'Tanda & Edit' : 'Jadual Kelas'}
              </button>
              <button
                type="button"
                onClick={() => setMode('print')}
                className={`min-h-[38px] px-3.5 py-1.5 text-xs font-semibold rounded-xl transition-all whitespace-nowrap shrink-0 ${
                  mode === 'print' ? 'bg-white text-[#0E5A36] shadow-sm' : 'text-slate-600 hover:text-[#0E5A36]'
                }`}
              >
                Pratonton Cetakan (2 Kelas / MS)
              </button>
            </div>

            <button
              type="button"
              disabled={exportingPdf}
              onClick={handleExportPdf}
              className="min-h-[42px] inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium text-slate-700 bg-white/90 border border-slate-200 hover:bg-red-50/70 hover:border-red-200 rounded-xl shadow-xs transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
            >
              <FileDown className="w-4 h-4 text-[#991B1B]" />
              {exportingPdf ? 'Menjana...' : 'Jana PDF'}
            </button>

            <button
              type="button"
              onClick={onExportExcel}
              className="min-h-[42px] inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium text-slate-700 bg-white/90 border border-slate-200 hover:bg-emerald-50/70 hover:border-emerald-200 rounded-xl shadow-xs transition-colors whitespace-nowrap shrink-0"
            >
              <FileSpreadsheet className="w-4 h-4 text-emerald-700" />
              Eksport Excel
            </button>

            <button
              type="button"
              onClick={handlePrint}
              className="min-h-[42px] inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-[#0E5A36] hover:bg-emerald-800 rounded-xl shadow-sm transition-colors whitespace-nowrap shrink-0"
            >
              <Printer className="w-4 h-4" />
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
            <datalist id="attendance-week-cuti-options">
              {WEEK_HOLIDAY_SUGGESTIONS.map((item) => (
                <option key={item} value={item} />
              ))}
            </datalist>
            <div
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 border rounded-xl min-h-[40px] ${
                isHolidayWeek
                  ? 'bg-sky-50 border-sky-300'
                  : 'bg-emerald-50/90 border-emerald-200/80'
              }`}
              title="Taip nombor minggu (cth: 12) atau nama cuti sekolah (cth: Cuti Penggal 1)"
            >
              <span
                className={`text-xs font-semibold whitespace-nowrap ${
                  isHolidayWeek ? 'text-sky-900' : 'text-[#0E5A36]'
                }`}
              >
                Minggu
              </span>
              <input
                type="text"
                list="attendance-week-cuti-options"
                disabled={!canEdit}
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
                  isHolidayWeek
                    ? 'border-sky-300 text-sky-900 focus:ring-sky-500'
                    : 'border-emerald-200 text-[#0E5A36] focus:ring-[#0E5A36]'
                }`}
              />
              {canEdit && weekInputChanged && (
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
              {isHolidayWeek ? (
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
              className="min-h-[40px] inline-flex items-center gap-2 px-4 py-1.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-xl shadow-sm disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              <Save className="w-3.5 h-3.5" />
              {saving ? 'Menyimpan...' : `Simpan Semua (${dirtyCount} Kelas)`}
            </button>
          )}
        </div>
      </div>

      {/* Mode 1: Interactive Edit (Portrait Table, Bil & Single-Line Name Left of Ahad) */}
      {mode === 'edit' && (
        <div className="no-print max-w-4xl mx-auto apple-card rounded-3xl overflow-hidden">
          <div className="h-1.5 bg-gradient-to-r from-[#0E5A36] via-emerald-600 to-teal-500" />
          {/* Class Tabs */}
          <div className="px-3.5 sm:px-4 py-3 border-b border-slate-200/80 flex flex-col gap-3 bg-emerald-50/40">
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-1 p-1 bg-emerald-950/6 rounded-2xl">
              {KELAS_LIST.map((k) => {
                const active = selectedKelas === k;
                const isDirty = drafts[k].dirty;
                return (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setSelectedKelas(k)}
                    className={`min-h-[38px] px-2 py-1.5 text-xs font-semibold rounded-xl transition-all whitespace-nowrap ${
                      active
                        ? 'bg-[#0E5A36] text-white shadow-sm'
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
                className="w-full sm:w-auto sm:self-end min-h-[42px] inline-flex items-center justify-center gap-2 px-5 py-2 text-sm font-semibold text-white bg-[#0E5A36] hover:bg-emerald-800 rounded-xl shadow-sm transition-colors whitespace-nowrap disabled:opacity-60"
              >
                <Save className="w-4 h-4" />
                {saving ? 'Menyimpan...' : `Simpan ${selectedKelas}`}
              </button>
            )}
          </div>

          {isHolidayWeek && (
            <div className="px-4 py-3 bg-sky-50 border-b border-sky-200 flex items-start sm:items-center gap-2.5 text-xs sm:text-sm text-sky-950">
              <Lock className="w-4 h-4 text-sky-700 shrink-0 mt-0.5 sm:mt-0" />
              <div>
                <strong>Minggu Cuti: {effectiveHolidayLabel}</strong> — Ruang pengisian kehadiran murid dibekukan bagi minggu ini. Tukar ruangan <em>Minggu</em> di atas kembali kepada nombor untuk membuka semula.
              </div>
            </div>
          )}

          {/* Attendance Legend */}
          <div className="px-4 py-2.5 border-b border-slate-200/80 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 bg-white/60">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className="font-semibold text-slate-700">
                {isHolidayWeek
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
              {isHolidayWeek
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
                  {HARI_PERSEKOLAHAN.map((hari, i) => (
                    <th
                      key={hari}
                      className="py-2 px-0.5 sm:px-1.5 text-center w-9 sm:w-[68px] font-semibold whitespace-nowrap"
                    >
                      <div className="text-[9.5px] sm:text-xs">
                        {hari.slice(0, 3).toUpperCase()}
                      </div>
                      <div className="font-mono text-[8px] sm:text-[10px] font-normal text-slate-500 tabular-nums">
                        {formatTarikhPendek(dayDates[i])}
                      </div>
                      {isAttendanceEditable && (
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
                      )}
                    </th>
                  ))}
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
                              isHolidayWeek || currentDraft.dayHolidays[i]
                                ? 'bg-slate-100 text-[8px] sm:text-[10px] font-semibold text-slate-400'
                                : ''
                            }`}
                          >
                            {isHolidayWeek || currentDraft.dayHolidays[i] ? (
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
                        if (isHolidayWeek || currentDraft.dayHolidays[i]) {
                          return (
                            <td
                              key={i}
                              className="py-1.5 px-0.5 sm:px-1 text-center bg-slate-100 text-[8px] sm:text-[10px] font-semibold text-slate-500 whitespace-nowrap"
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
                      {isHolidayWeek || currentDraft.dayHolidays[i] ? 'CUTI' : n}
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
                      {isHolidayWeek || currentDraft.dayHolidays[i] ? 'CUTI' : n}
                    </td>
                  ))}
                </tr>
                <tr className="bg-emerald-50/90">
                  <td colSpan={2} className="py-2.5 px-1.5 sm:px-3 text-right text-[#0E5A36] whitespace-nowrap">
                    Rumusan ({selectedKelas})
                  </td>
                  <td colSpan={5} className="py-2.5 px-1 sm:px-2 text-center text-[#0E5A36] tabular-nums">
                    {isHolidayWeek ? (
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
              value={isHolidayWeek ? effectiveHolidayLabel : currentDraft.catatanMingguan}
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
                  subtitle={`${isHolidayWeek ? effectiveHolidayLabel.toUpperCase() : `Minggu ${minggu}`} · ${formatTarikhMelayu(dayDates[0])} hingga ${formatTarikhMelayu(dayDates[4])} · ${kelasA} & ${kelasB} (Muka Surat ${pageIdx + 1}/3)`}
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
                    {isHolidayWeek
                      ? `Rumusan Keseluruhan Mingguan PPKI — Catatan: ${effectiveHolidayLabel.toUpperCase()}`
                      : `Rumusan Keseluruhan Mingguan PPKI (Saujana 1 hingga Saujana 6 — Minggu ${minggu})`}
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-center">
                    <div className="border border-slate-900 bg-white py-1 px-2">
                      <div className="text-[7.5px] text-slate-600 font-semibold uppercase">
                        Jumlah Murid Hadir
                      </div>
                      <div className="h-5 flex items-center justify-center text-[11px] font-bold font-mono text-slate-950">
                        {isHolidayWeek ? 'CUTI' : '\u00A0'}
                      </div>
                    </div>
                    <div className="border border-slate-900 bg-white py-1 px-2">
                      <div className="text-[7.5px] text-slate-600 font-semibold uppercase">
                        Jumlah Murid Tidak Hadir
                      </div>
                      <div className="h-5 flex items-center justify-center text-[11px] font-bold font-mono text-slate-950">
                        {isHolidayWeek ? 'CUTI' : '\u00A0'}
                      </div>
                    </div>
                    <div className="border border-slate-900 bg-white py-1 px-2">
                      <div className="text-[7.5px] text-slate-600 font-semibold uppercase">
                        Peratus Kehadiran Murid
                      </div>
                      <div className={`h-5 flex items-center text-[10px] font-bold font-mono text-slate-700 ${isHolidayWeek ? 'justify-center' : 'justify-end pr-2'}`}>
                        {isHolidayWeek ? effectiveHolidayLabel : '%'}
                      </div>
                    </div>
                  </div>
                  <div className="mt-1.5 flex items-center justify-between text-[7.5px] text-slate-600">
                    <span>
                      {isHolidayWeek
                        ? `Catatan: ${effectiveHolidayLabel} (Pengisian kehadiran dibekukan)`
                        : 'Petunjuk: ( / ) Hadir · ( 0 ) Tidak Hadir · ( S ) Sakit/MC · ( C ) Cuti Bersebab'}
                    </span>
                    <span>Tandatangan Penyelaras HEM: ________________________</span>
                  </div>
                </div>
              ) : (
                <div className="mt-2 pt-1.5 border-t border-slate-300 flex items-center justify-between text-[7.5px] text-slate-600">
                  <span>
                    {isHolidayWeek
                      ? `Catatan: ${effectiveHolidayLabel}`
                      : 'Petunjuk: ( / ) Hadir · ( 0 ) Tidak Hadir · ( S ) Sakit/MC · ( C ) Cuti Bersebab'}
                  </span>
                  <span>Muka Surat {pageIdx + 1}/3</span>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
