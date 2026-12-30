import React from 'react';
import {
  ArrowLeft,
  CalendarDays,
  FileDown,
  FileSpreadsheet,
  FolderOpen,
  Printer,
  RotateCcw,
  Save,
  Search,
  Users,
  X,
} from 'lucide-react';
import {
  SCHOOL_INFO,
  type DutyScheduleRecord,
  type DutyScheduleRow,
  type StaffMemberRecord,
} from '../types';
import { buildDefaultDutyScheduleRows, saveDutySchedule } from '../lib/dataService';
import {
  DUTY_SCHEDULE_SEED_KPM_2027,
  formatKpmBreakRange,
  getKpm2027BreaksAfterWeek,
  getKpm2027WeekHolidayMeta,
  hasDutyRowStaff,
} from '../lib/dutyScheduleSeed';
import { PERDANA_DUTY_SCHEDULE_SEED_2027 } from '../lib/perdanaDutyScheduleSeed';
import { exportDutyScheduleExcel } from '../lib/exportExcel';
import { exportDutySchedulePdf } from '../lib/exportPdf';
import { BackToHomeButton } from './BackToHomeButton';
import { LencanaSekolah } from './OfficialCrests';
import { PerdanaDutyFolder } from './PerdanaDutyFolder';
import { DutyTaskColumns } from './DutyTaskColumns';

interface DutyScheduleViewProps {
  schedule: DutyScheduleRecord | null;
  perdanaSchedule: DutyScheduleRecord | null;
  staff: StaffMemberRecord[];
  currentMinggu: number;
  tahunSesi?: number;
  lang: 'bm' | 'en';
  canEdit: boolean;
  onSaved: (record: DutyScheduleRecord) => void;
  onPerdanaSaved: (record: DutyScheduleRecord) => void;
  onGoHome: () => void;
  onToast: (msg: string, tone?: 'success' | 'error') => void;
}

const TOTAL_WEEKS = 44;
const DUTY_GURU_SYNC_KEY = 'ehem_duty_guru_roster_2027_v2';

function formatTarikhTwoLines(raw: string): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) return '';
  if (trimmed.includes('\n')) return trimmed;
  const m = trimmed.match(/^(\d{1,2}\/\d{1,2})(?:\/(\d{4}))?\s*[–-]\s*(\d{1,2}\/\d{1,2})\/(\d{4})$/);
  if (m) {
    const startYear = m[2] || m[4];
    return `${m[1]}/${startYear} -\n${m[3]}/${m[4]}`;
  }
  return trimmed;
}

function buildKpm2027AlignedRows(source?: DutyScheduleRow[] | null): DutyScheduleRow[] {
  const defaults = buildDefaultDutyScheduleRows(TOTAL_WEEKS);
  if (!source || source.length === 0) return defaults;

  const byMinggu = new Map<number, DutyScheduleRow>();
  for (const r of source) {
    if (typeof r.minggu === 'number' && r.minggu >= 1 && r.minggu <= TOTAL_WEEKS) {
      byMinggu.set(r.minggu, r);
    }
  }

  return defaults.map((def) => {
    const hol = getKpm2027WeekHolidayMeta(def.minggu);
    // Minggu cuti penuh (M6 & M19): pastikan tiada guru/PPM bertugas
    if (hol.isFullHolidayWeek) {
      return {
        minggu: def.minggu,
        tarikh: def.tarikh,
        guru1: '',
        guru2: '',
        ppm1: '',
        ppm2: '',
        ppm3: '',
      };
    }

    const saved = byMinggu.get(def.minggu);
    const seed = DUTY_SCHEDULE_SEED_KPM_2027[def.minggu];
    // Kemaskini nama guru (guru1, guru2) ikut senarai terkini; kekalkan tarikh Takwim KPM 2027 & PPM sedia ada
    return {
      minggu: def.minggu,
      tarikh: def.tarikh,
      guru1: seed ? seed.guru1 : saved?.guru1 || '',
      guru2: seed ? seed.guru2 : saved?.guru2 || '',
      ppm1: saved?.ppm1?.trim() ? saved.ppm1 : def.ppm1,
      ppm2: saved?.ppm2?.trim() ? saved.ppm2 : def.ppm2,
      ppm3: saved?.ppm3?.trim() ? saved.ppm3 : def.ppm3,
    };
  });
}

function needsKpm2027Realignment(source?: DutyScheduleRow[] | null): boolean {
  if (!source || source.length === 0) return true;
  if (source.length !== TOTAL_WEEKS) return true;
  const byMinggu = new Map<number, DutyScheduleRow>();
  for (const r of source) {
    if (typeof r.minggu === 'number') byMinggu.set(r.minggu, r);
  }
  const hasAny11To44 = source.some(
    (r) => typeof r.minggu === 'number' && r.minggu >= 11 && r.minggu <= 44 && hasDutyRowStaff(r)
  );
  if (!hasAny11To44) return true;

  // Semak jika M20 masih belum guna tarikh 06/06/2027 selepas Cuti Pertengahan Tahun
  const m20 = byMinggu.get(20);
  if (!m20 || !(m20.tarikh || '').trim().startsWith('06/06/2027')) {
    return true;
  }

  // Semak jika M6 atau M19 (cuti penuh) masih mempunyai guru/PPM bertugas
  const m6 = byMinggu.get(6);
  const m19 = byMinggu.get(19);
  if ((m6 && hasDutyRowStaff(m6)) || (m19 && hasDutyRowStaff(m19))) {
    return true;
  }

  return false;
}

function needsGuruRosterSync(source?: DutyScheduleRow[] | null): boolean {
  if (!source || source.length === 0) return false;
  const byMinggu = new Map<number, DutyScheduleRow>();
  for (const r of source) {
    if (typeof r.minggu === 'number') byMinggu.set(r.minggu, r);
  }
  for (let m = 1; m <= TOTAL_WEEKS; m++) {
    const seed = DUTY_SCHEDULE_SEED_KPM_2027[m];
    if (!seed) continue;
    const saved = byMinggu.get(m);
    if (!saved) return true;
    if (
      (saved.guru1 || '').trim().toUpperCase() !== seed.guru1.toUpperCase() ||
      (saved.guru2 || '').trim().toUpperCase() !== seed.guru2.toUpperCase()
    ) {
      return true;
    }
  }
  return false;
}

function hasDoneGuruRosterSync(): boolean {
  try {
    return window.localStorage.getItem(DUTY_GURU_SYNC_KEY) === 'done';
  } catch {
    return false;
  }
}

function markGuruRosterSyncDone(): void {
  try {
    window.localStorage.setItem(DUTY_GURU_SYNC_KEY, 'done');
  } catch {
    // Ignore storage errors
  }
}

function normalizeRows(source?: DutyScheduleRow[] | null): DutyScheduleRow[] {
  const defaults = buildDefaultDutyScheduleRows(TOTAL_WEEKS);
  if (!source || source.length === 0) return defaults;

  if (needsKpm2027Realignment(source)) {
    return buildKpm2027AlignedRows(source);
  }

  const byMinggu = new Map<number, DutyScheduleRow>();
  for (const r of source) {
    if (typeof r.minggu === 'number' && r.minggu >= 1 && r.minggu <= TOTAL_WEEKS) {
      byMinggu.set(r.minggu, r);
    }
  }

  return defaults.map((def) => {
    const hol = getKpm2027WeekHolidayMeta(def.minggu);
    if (hol.isFullHolidayWeek) {
      return {
        minggu: def.minggu,
        tarikh: def.tarikh,
        guru1: '',
        guru2: '',
        ppm1: '',
        ppm2: '',
        ppm3: '',
      };
    }
    const saved = byMinggu.get(def.minggu);
    if (!saved) return def;
    const seed = DUTY_SCHEDULE_SEED_KPM_2027[def.minggu];
    if (seed && !hasDutyRowStaff(saved)) {
      return def;
    }
    return {
      minggu: def.minggu,
      tarikh: formatTarikhTwoLines(saved.tarikh ?? def.tarikh),
      guru1: saved.guru1 || '',
      guru2: saved.guru2 || '',
      ppm1: saved.ppm1 || '',
      ppm2: saved.ppm2 || '',
      ppm3: saved.ppm3 || '',
    };
  });
}

export const DutyScheduleView: React.FC<DutyScheduleViewProps> = ({
  schedule,
  perdanaSchedule,
  staff,
  currentMinggu,
  tahunSesi,
  lang,
  canEdit,
  onSaved,
  onPerdanaSaved,
  onGoHome,
  onToast,
}) => {
  const isEn = lang === 'en';
  const sessionYear = tahunSesi || 2027;
  const [activeFolder, setActiveFolder] = React.useState<'hub' | 'ppki' | 'perdana'>('hub');

  const [rows, setRows] = React.useState<DutyScheduleRow[]>(() => normalizeRows(schedule?.rows));
  const [search, setSearch] = React.useState('');
  const [dirty, setDirty] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [exportingPdf, setExportingPdf] = React.useState(false);
  const autoSeededRef = React.useRef(false);

  React.useEffect(() => {
    if (!dirty) {
      setRows(normalizeRows(schedule?.rows));
    }
  }, [schedule, dirty]);

  // Auto-persist KPM Kumpulan A 2027 alignment & updated teacher roster once (keeps dates, holidays & PPM intact)
  React.useEffect(() => {
    if (!canEdit || !schedule?.rows || autoSeededRef.current) return;
    const needAlign = needsKpm2027Realignment(schedule.rows);
    const needGuruSync = !hasDoneGuruRosterSync() && needsGuruRosterSync(schedule.rows);
    if (!needAlign && !needGuruSync) {
      autoSeededRef.current = true;
      markGuruRosterSyncDone();
      return;
    }
    autoSeededRef.current = true;
    const aligned = buildKpm2027AlignedRows(schedule.rows);
    setRows(aligned);
    void saveDutySchedule(aligned)
      .then((saved) => {
        markGuruRosterSyncDone();
        onSaved(saved);
        onToast(
          isEn
            ? 'Duty teacher names updated while preserving the KPM 2027 calendar and PPM assignments.'
            : 'Nama guru bertugas (M1–M44) telah dikemas kini dengan takwim KPM 2027 & PPM dikekalkan.'
        );
      })
      .catch(() => {
        setDirty(true);
      });
  }, [canEdit, schedule, onSaved, onToast, isEn]);

  const guruOptions = React.useMemo(
    () => staff.filter((s) => s.jawatan === 'Guru').map((s) => s.nama),
    [staff]
  );

  const ppmOptions = React.useMemo(
    () => staff.filter((s) => s.jawatan === 'PPM').map((s) => s.nama),
    [staff]
  );

  const handleFieldChange = (
    mingguNum: number,
    field: keyof Omit<DutyScheduleRow, 'minggu'>,
    value: string
  ) => {
    setRows((prev) =>
      prev.map((row) => (row.minggu === mingguNum ? { ...row, [field]: value } : row))
    );
    setDirty(true);
  };

  const handleFillDates2027 = () => {
    const aligned = buildKpm2027AlignedRows(rows);
    setRows(aligned);
    setDirty(true);
    onToast(
      isEn
        ? 'Aligned to KPM Group A 2027 school weeks & holidays. Click Save to store.'
        : 'Diselaraskan mengikut Takwim KPM Kumpulan A 2027 & cuti sekolah. Klik Simpan untuk merekod.'
    );
  };

  const handleSave = async () => {
    if (!canEdit) return;
    setSaving(true);
    try {
      const saved = await saveDutySchedule(rows);
      onSaved(saved);
      setDirty(false);
      onToast(
        isEn
          ? 'Duty schedule (M1–M44) saved successfully.'
          : 'Jadual Guru & PPM Bertugas (M1–M44) berjaya disimpan.'
      );
    } catch (err) {
      onToast(
        err instanceof Error
          ? err.message
          : isEn
          ? 'Failed to save duty schedule.'
          : 'Gagal menyimpan jadual bertugas.',
        'error'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleExport = () => {
    exportDutyScheduleExcel(rows, sessionYear);
    onToast(
      isEn
        ? 'Excel file for duty schedule M1–M44 downloaded.'
        : 'Fail Excel Jadual Bertugas M1–M44 telah dimuat turun.'
    );
  };

  const handleExportPdf = async () => {
    setExportingPdf(true);
    try {
      await exportDutySchedulePdf(rows, sessionYear);
      onToast(
        isEn
          ? 'PDF file for KPM 2027 duty schedule downloaded.'
          : 'Fail PDF Jadual Guru & PPM Bertugas (KPM 2027) berjaya dijana.'
      );
    } catch (err) {
      onToast(
        err instanceof Error
          ? err.message
          : isEn
          ? 'Failed to generate PDF.'
          : 'Gagal menjana fail PDF.',
        'error'
      );
    } finally {
      setExportingPdf(false);
    }
  };

  const handlePrint = () => {
    window.print();
  };

  const q = search.trim().toLowerCase();
  const visibleRows = React.useMemo(() => {
    if (!q) return rows;
    return rows.filter(
      (r) =>
        `m${r.minggu}`.includes(q) ||
        String(r.minggu) === q ||
        r.tarikh.toLowerCase().includes(q) ||
        r.guru1.toLowerCase().includes(q) ||
        r.guru2.toLowerCase().includes(q) ||
        r.ppm1.toLowerCase().includes(q) ||
        r.ppm2.toLowerCase().includes(q) ||
        r.ppm3.toLowerCase().includes(q)
    );
  }, [rows, q]);

  const schoolWeekRows = React.useMemo(
    () => rows.filter((r) => !getKpm2027WeekHolidayMeta(r.minggu).isFullHolidayWeek),
    [rows]
  );

  const filledCount = React.useMemo(
    () => schoolWeekRows.filter((r) => hasDutyRowStaff(r)).length,
    [schoolWeekRows]
  );

  const perdanaFilledCount = React.useMemo(() => {
    const byMinggu = new Map<number, DutyScheduleRow>();
    for (const r of perdanaSchedule?.rows || []) {
      if (typeof r.minggu === 'number') byMinggu.set(r.minggu, r);
    }
    let count = 0;
    for (let m = 1; m <= TOTAL_WEEKS; m++) {
      if (getKpm2027WeekHolidayMeta(m).isFullHolidayWeek) continue;
      const saved = byMinggu.get(m);
      const hasSaved = Boolean(
        saved && (saved.guru1?.trim() || saved.guru2?.trim() || saved.ppm1?.trim() || saved.ppm2?.trim())
      );
      if (hasSaved || Boolean(PERDANA_DUTY_SCHEDULE_SEED_2027[m])) {
        count++;
      }
    }
    return count;
  }, [perdanaSchedule]);

  if (activeFolder === 'perdana') {
    return (
      <PerdanaDutyFolder
        schedule={perdanaSchedule}
        ppkiRows={rows}
        currentMinggu={currentMinggu}
        tahunSesi={sessionYear}
        lang={lang}
        canEdit={canEdit}
        onSaved={onPerdanaSaved}
        onBackToFolders={() => setActiveFolder('hub')}
        onGoHome={onGoHome}
        onToast={onToast}
      />
    );
  }

  if (activeFolder === 'hub') {
    return (
      <div className="space-y-5">
        <div className="no-print flex items-center justify-between gap-2">
          <BackToHomeButton
            label={isEn ? 'Back to Home' : 'Kembali ke Utama'}
            onClick={onGoHome}
          />
        </div>

        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-purple-950 tracking-tight">
            {isEn ? 'Duty Schedule' : 'Jadual Bertugas'}
          </h1>
          <p className="text-xs font-medium text-purple-800/80 mt-0.5">
            {isEn
              ? 'Select a duty schedule folder below'
              : 'Sila pilih folder jadual bertugas di bawah'}
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 max-w-3xl">
          <button
            type="button"
            onClick={() => setActiveFolder('ppki')}
            className="group relative w-full min-h-[192px] rounded-2xl text-white bg-gradient-to-br from-[#5B21B6] via-[#6D28D9] to-[#4C1D95] shadow-sm hover:shadow-md hover:-translate-y-0.5 active:scale-[0.98] transition-all flex flex-col items-center justify-center text-center p-5 overflow-hidden"
          >
            <span
              className="absolute top-0 left-0 h-2 w-14 rounded-br-lg bg-purple-300/85"
              aria-hidden="true"
            />
            <span
              className="absolute -top-8 -right-8 w-24 h-24 rounded-full bg-white/15 pointer-events-none"
              aria-hidden="true"
            />
            <div className="relative w-12 h-12 rounded-xl bg-white/20 backdrop-blur-xs flex items-center justify-center shadow-xs group-hover:scale-105 transition-transform">
              <FolderOpen className="w-6 h-6" />
            </div>
            <span className="relative mt-3 text-[10px] font-semibold uppercase tracking-wider text-purple-100">
              Folder 1
            </span>
            <span className="relative mt-0.5 text-sm sm:text-base font-bold leading-snug tracking-tight">
              {isEn ? 'Teacher & PPM Duty Schedule' : 'Jadual Guru & PPM Bertugas'}
            </span>
            <span className="relative mt-2 text-xs font-mono font-semibold text-white/95 tabular-nums">
              {filledCount}/{schoolWeekRows.length}{' '}
              {isEn ? 'weeks filled' : 'minggu diisi'}
            </span>
            <span className="relative mt-0.5 text-[11px] text-purple-100/90">
              {isEn
                ? 'PPKI · KPM Group A 2027'
                : 'PPKI · Takwim KPM Kumpulan A 2027'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveFolder('perdana')}
            className="group relative w-full min-h-[192px] rounded-2xl text-white bg-gradient-to-br from-blue-700 via-indigo-700 to-sky-800 shadow-sm hover:shadow-md hover:-translate-y-0.5 active:scale-[0.98] transition-all flex flex-col items-center justify-center text-center p-5 overflow-hidden"
          >
            <span
              className="absolute top-0 left-0 h-2 w-14 rounded-br-lg bg-sky-300/85"
              aria-hidden="true"
            />
            <span
              className="absolute -top-8 -right-8 w-24 h-24 rounded-full bg-white/15 pointer-events-none"
              aria-hidden="true"
            />
            <div className="relative w-12 h-12 rounded-xl bg-white/20 backdrop-blur-xs flex items-center justify-center shadow-xs group-hover:scale-105 transition-transform">
              <Users className="w-6 h-6" />
            </div>
            <span className="relative mt-3 text-[10px] font-semibold uppercase tracking-wider text-sky-100">
              Folder 2
            </span>
            <span className="relative mt-0.5 text-sm sm:text-base font-bold leading-snug tracking-tight">
              {isEn
                ? 'Mainstream Teachers Duty Schedule'
                : 'Jadual Guru Bertugas Perdana'}
            </span>
            <span className="relative mt-2 text-xs font-mono font-semibold text-white/95 tabular-nums">
              {perdanaFilledCount}/{schoolWeekRows.length}{' '}
              {isEn ? 'weeks filled' : 'minggu diisi'}
            </span>
            <span className="relative mt-0.5 text-[11px] text-sky-100/90">
              {isEn
                ? '2 PPKI & 4 mainstream teachers · KPM 2027'
                : '2 guru PPKI & 4 guru perdana · KPM 2027'}
            </span>
          </button>
        </div>

        <DutyTaskColumns lang={lang} canEdit={canEdit} onToast={onToast} />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Top-left Back to Home & Back to Folders Buttons */}
      <div className="no-print flex flex-wrap items-center gap-2">
        <BackToHomeButton
          label={isEn ? 'Back to Home' : 'Kembali ke Utama'}
          onClick={onGoHome}
        />
        <button
          type="button"
          onClick={() => setActiveFolder('hub')}
          className="inline-flex items-center gap-1.5 h-9 px-3 text-xs font-semibold text-purple-900 bg-white hover:bg-purple-50 border border-purple-200 rounded-xl shadow-xs transition-colors whitespace-nowrap shrink-0"
        >
          <ArrowLeft className="w-3.5 h-3.5 text-purple-700 shrink-0" />
          {isEn ? 'Back to Folders' : 'Kembali ke Folder'}
        </button>
      </div>

      {/* Clean Large Title Only + Compact Action Bar */}
      <div className="no-print flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-purple-950 tracking-tight">
            {isEn
              ? 'Teacher & PPM Duty Schedule'
              : 'Jadual Guru & PPM Bertugas'}
          </h1>
          <p className="text-xs font-medium text-purple-800/80 mt-0.5">
            {isEn
              ? 'Aligned with KPM Group A (Kedah) 2027 Academic Calendar'
              : 'Mengikut Takwim Persekolahan KPM Kumpulan A (Kedah) 2027'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canEdit && (
            <button
              type="button"
              onClick={handleFillDates2027}
              className="inline-flex items-center gap-1.5 h-9 px-3 text-xs font-semibold text-purple-900 bg-white hover:bg-purple-50 border border-purple-200 rounded-xl shadow-xs transition-colors whitespace-nowrap shrink-0"
              title={isEn ? 'Align schedule with KPM Group A 2027 calendar' : 'Selaras mengikut takwim KPM Kumpulan A 2027'}
            >
              <RotateCcw className="w-3.5 h-3.5 text-purple-700 shrink-0" />
              {isEn ? 'Align KPM 2027' : 'Selaras Takwim KPM 2027'}
            </button>
          )}
          <button
            type="button"
            disabled={exportingPdf}
            onClick={() => void handleExportPdf()}
            className="inline-flex items-center gap-1.5 h-9 px-3 text-xs font-semibold text-red-900 bg-white hover:bg-red-50 border border-red-200 rounded-xl shadow-xs transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
          >
            <FileDown className="w-3.5 h-3.5 text-[#991B1B] shrink-0" />
            {exportingPdf
              ? isEn
                ? 'Generating...'
                : 'Menjana...'
              : 'PDF'}
          </button>
          <button
            type="button"
            onClick={handleExport}
            className="inline-flex items-center gap-1.5 h-9 px-3 text-xs font-semibold text-emerald-900 bg-white hover:bg-emerald-50 border border-emerald-200 rounded-xl shadow-xs transition-colors whitespace-nowrap shrink-0"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
            Excel
          </button>
          <button
            type="button"
            onClick={handlePrint}
            className="inline-flex items-center gap-1.5 h-9 px-3 text-xs font-semibold text-slate-900 bg-white hover:bg-slate-50 border border-slate-200 rounded-xl shadow-xs transition-colors whitespace-nowrap shrink-0"
          >
            <Printer className="w-3.5 h-3.5 text-slate-700 shrink-0" />
            {isEn ? 'Print A4' : 'Cetak A4'}
          </button>
          {canEdit && (
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSave()}
              className={`inline-flex items-center gap-1.5 h-9 px-4 text-xs font-bold text-white rounded-xl shadow-sm transition-colors whitespace-nowrap shrink-0 disabled:opacity-60 ${
                dirty
                  ? 'bg-[#6D28D9] hover:bg-[#5B21B6] ring-2 ring-purple-300'
                  : 'bg-[#7C3AED] hover:bg-[#6D28D9]'
              }`}
            >
              <Save className="w-3.5 h-3.5 shrink-0" />
              {saving
                ? isEn
                  ? 'Saving...'
                  : 'Menyimpan...'
                : dirty
                ? isEn
                  ? 'Save Changes'
                  : 'Simpan Perubahan'
                : isEn
                ? 'Save Schedule'
                : 'Simpan Jadual'}
            </button>
          )}
        </div>
      </div>

      {/* Autocomplete datalists populated from Staff Directory */}
      <datalist id="duty-schedule-guru-list">
        {guruOptions.map((nama) => (
          <option key={nama} value={nama} />
        ))}
      </datalist>
      <datalist id="duty-schedule-ppm-list">
        {ppmOptions.map((nama) => (
          <option key={nama} value={nama} />
        ))}
      </datalist>

      {/* Portrait A4 Sheet Container */}
      <div className="max-w-[920px] mx-auto bg-white rounded-2xl border border-purple-200/80 shadow-sm overflow-hidden print-sheet">
        {/* Crest Top Accent Strip (screen only) */}
        <div className="no-print h-1.5 w-full grid grid-cols-3">
          <div className="bg-[#0E5A36]" />
          <div className="bg-[#FACC15]" />
          <div className="bg-[#C81E1E]" />
        </div>

        {/* Filter Toolbar (screen only) */}
        <div className="no-print px-4 py-3 border-b border-purple-100 bg-purple-50/40 flex flex-wrap items-center justify-between gap-2.5">
          <div className="relative flex-1 min-w-[200px] max-w-xs">
            <Search className="w-3.5 h-3.5 text-purple-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={isEn ? 'Search week or name...' : 'Cari minggu atau nama...'}
              className="w-full h-8 pl-8 pr-7 text-xs bg-white border border-purple-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-400/50 focus:border-purple-500"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                aria-label="Kosongkan carian"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-3 text-[11px] font-semibold text-purple-900">
            <span className="inline-flex items-center gap-1.5">
              <CalendarDays className="w-3.5 h-3.5 text-purple-700" />
              {filledCount}/{schoolWeekRows.length}{' '}
              {isEn ? 'school weeks filled' : 'minggu persekolahan diisi'}
            </span>
            {dirty && (
              <span className="text-amber-700 font-bold">
                {isEn ? 'Unsaved edits' : 'Belum disimpan'}
              </span>
            )}
          </div>
        </div>

        {/* Print-only Official School Letterhead */}
        <div className="hidden print:flex items-center gap-3 pb-2 mb-2 border-b-2 border-slate-900 px-1">
          <LencanaSekolah size={46} />
          <div className="leading-tight">
            <div className="text-[12px] font-bold tracking-wide text-black">
              {SCHOOL_INFO.nama}
            </div>
            <div className="text-[9.5px] text-slate-800">{SCHOOL_INFO.alamat}</div>
            <div className="text-[10px] font-bold text-black mt-0.5">
              {SCHOOL_INFO.program}
            </div>
            <div className="text-[10.5px] font-bold text-black uppercase mt-0.5">
              {isEn
                ? `TEACHER & PPM DUTY SCHEDULE — KPM GROUP A (KEDAH) ${sessionYear}`
                : `JADUAL GURU & PPM BERTUGAS — TAKWIM KPM KUMPULAN A (KEDAH) ${sessionYear}`}
            </div>
          </div>
        </div>

        {/* Portrait Table (M1 – M44): 1 cell for 2 Guru (equal split), 1 cell for 3 PPM */}
        <div className="overflow-x-auto print:overflow-visible">
          <table className="w-full min-w-[540px] print:min-w-0 table-fixed border-collapse text-[11px] print:text-[7.4px]">
            <colgroup>
              <col className="w-[38px] print:w-[22px]" />
              <col className="w-[52px] print:w-[32px]" />
              <col className="w-[104px] print:w-[68px]" />
              <col />
              <col />
            </colgroup>
            <thead>
              <tr className="bg-[#5B21B6] text-white print:bg-[#5B21B6] print:text-white">
                <th className="border border-purple-400/50 print:border-slate-700 py-2 px-1 text-center font-bold">
                  {isEn ? 'No.' : 'Bil'}
                </th>
                <th className="border border-purple-400/50 print:border-slate-700 py-2 px-1 text-center font-bold">
                  {isEn ? 'Week' : 'Minggu'}
                </th>
                <th className="border border-purple-400/50 print:border-slate-700 py-2 px-1.5 text-center font-bold">
                  {isEn ? 'Date' : 'Tarikh'}
                </th>
                <th className="border border-purple-400/50 print:border-slate-700 py-2 px-2 text-left font-bold bg-[#6D28D9] print:bg-slate-200">
                  {isEn ? 'Teachers on Duty (2)' : 'Guru Bertugas (2 Orang)'}
                </th>
                <th className="border border-purple-400/50 print:border-slate-700 py-2 px-2 text-left font-bold bg-[#4C1D95] print:bg-slate-200">
                  {isEn ? 'PPM on Duty (3)' : 'PPM Bertugas (3 Orang)'}
                </th>
              </tr>
            </thead>
            <tbody>
              {visibleRows.length === 0 ? (
                <tr>
                  <td
                    colSpan={5}
                    className="py-8 text-center text-xs text-slate-500 border border-slate-200"
                  >
                    {isEn
                      ? 'No matching week or name found.'
                      : 'Tiada minggu atau nama yang sepadan dijumpai.'}
                  </td>
                </tr>
              ) : (
                visibleRows.map((row) => {
                  const isCurrentWeek = row.minggu === currentMinggu;
                  const hol = getKpm2027WeekHolidayMeta(row.minggu);
                  const breaksAfter = !q ? getKpm2027BreaksAfterWeek(row.minggu) : [];

                  return (
                    <React.Fragment key={row.minggu}>
                      {hol.isFullHolidayWeek ? (
                        <tr className="bg-rose-100/85 print:bg-rose-100 text-rose-950 print-avoid-break">
                          <td className="border border-rose-300 print:border-slate-700 px-1 py-2.5 text-center font-mono tabular-nums text-rose-800">
                            {row.minggu}
                          </td>
                          <td className="border border-rose-300 print:border-slate-700 px-1 py-2.5 text-center font-mono font-bold text-rose-900 text-[10px] leading-tight">
                            <div>M{row.minggu}</div>
                            <div className="text-[9px] text-rose-700">CUTI</div>
                          </td>
                          <td className="border border-rose-300 print:border-slate-700 px-1.5 py-2.5 text-center font-mono text-[10px] leading-[1.3] whitespace-pre-line font-semibold">
                            {row.tarikh}
                          </td>
                          <td
                            colSpan={2}
                            className="border border-rose-300 print:border-slate-700 px-3 py-2.5 text-center"
                          >
                            <p className="text-xs font-bold uppercase tracking-wide text-rose-950">
                              {hol.fullHolidayTitle || 'Cuti Penuh Minggu Persekolahan'} — Tiada Guru / PPM Bertugas
                            </p>
                            <p className="text-[10.5px] text-rose-900 mt-1 leading-snug">
                              {hol.entries.map((e) => `${e.dateLabel}: ${e.name}`).join(' · ')}
                            </p>
                          </td>
                        </tr>
                      ) : (
                        <>
                          <tr
                            className={`print-avoid-break transition-colors align-middle ${
                              isCurrentWeek
                                ? 'bg-amber-50/90 print:bg-transparent'
                                : row.minggu % 2 === 0
                                ? 'bg-purple-50/25 print:bg-slate-50/60'
                                : 'bg-white'
                            }`}
                          >
                            <td className="border border-slate-200 print:border-slate-700 px-1 py-1 print:py-[2px] text-center font-mono tabular-nums text-slate-600 print:text-black">
                              {row.minggu}
                            </td>
                            <td
                              className={`border border-slate-200 print:border-slate-700 px-1 py-1 print:py-[2px] text-center font-mono font-bold tabular-nums ${
                                isCurrentWeek
                                  ? 'text-amber-900 print:text-black'
                                  : 'text-purple-900 print:text-black'
                              }`}
                            >
                              M{row.minggu}
                            </td>
                            <td className="border border-slate-200 print:border-slate-700 p-0 align-middle">
                              {canEdit ? (
                                <div className="print:hidden flex items-center justify-center h-[84px] px-1">
                                  <textarea
                                    rows={2}
                                    value={row.tarikh}
                                    onChange={(e) =>
                                      handleFieldChange(row.minggu, 'tarikh', e.target.value)
                                    }
                                    placeholder={'03/01/2027 -\n07/01/2027'}
                                    className="w-full resize-none bg-transparent text-[10.5px] font-mono leading-[1.35] text-slate-800 text-center focus:outline-none focus:bg-white focus:ring-1 focus:ring-purple-500 rounded px-1 py-0.5 overflow-hidden"
                                  />
                                </div>
                              ) : (
                                <div className="print:hidden px-1.5 py-1 text-[10.5px] font-mono leading-[1.35] text-slate-800 text-center whitespace-pre-line">
                                  {row.tarikh || '-'}
                                </div>
                              )}
                              <span className="hidden print:block px-1 py-[2px] text-center font-mono leading-[1.25] whitespace-pre-line">
                                {row.tarikh || '-'}
                              </span>
                            </td>

                            {/* 1 Cell for 2 Guru Names — Distributed Equally */}
                            <td className="border border-slate-200 print:border-slate-700 p-0 align-middle">
                              <div className="print:hidden grid grid-rows-2 h-[84px] divide-y divide-slate-200/80">
                                {(['guru1', 'guru2'] as const).map((field, idx) => (
                                  <div key={field} className="flex items-center px-2 h-full">
                                    <span className="text-[10px] font-mono font-semibold text-purple-600/80 w-4 shrink-0 select-none">
                                      {idx + 1}.
                                    </span>
                                    {canEdit ? (
                                      <input
                                        type="text"
                                        list="duty-schedule-guru-list"
                                        value={row[field]}
                                        onChange={(e) =>
                                          handleFieldChange(row.minggu, field, e.target.value)
                                        }
                                        placeholder={
                                          isEn ? `Teacher ${idx + 1}` : `Nama Guru ${idx + 1}`
                                        }
                                        className="w-full h-full text-[11.5px] bg-transparent text-slate-900 placeholder:text-slate-300 focus:outline-none focus:bg-white/90"
                                      />
                                    ) : (
                                      <span className="text-[11.5px] text-slate-900 truncate">
                                        {row[field] || '-'}
                                      </span>
                                    )}
                                  </div>
                                ))}
                              </div>
                              <div className="hidden print:grid print:grid-rows-2 print:min-h-[34px] px-1.5 py-[1px] leading-tight divide-y divide-slate-300/60">
                                <div className="flex items-center py-[1px] break-words">
                                  1.{row.guru1 ? ` ${row.guru1}` : ''}
                                </div>
                                <div className="flex items-center py-[1px] break-words">
                                  2.{row.guru2 ? ` ${row.guru2}` : ''}
                                </div>
                              </div>
                            </td>

                            {/* 1 Cell for 3 PPM Names — Distributed Equally */}
                            <td className="border border-slate-200 print:border-slate-700 p-0 align-middle">
                              <div className="print:hidden grid grid-rows-3 h-[84px] divide-y divide-slate-200/80">
                                {(['ppm1', 'ppm2', 'ppm3'] as const).map((field, idx) => (
                                  <div key={field} className="flex items-center px-2 h-full">
                                    <span className="text-[10px] font-mono font-semibold text-purple-600/80 w-4 shrink-0 select-none">
                                      {idx + 1}.
                                    </span>
                                    {canEdit ? (
                                      <input
                                        type="text"
                                        list="duty-schedule-ppm-list"
                                        value={row[field]}
                                        onChange={(e) =>
                                          handleFieldChange(row.minggu, field, e.target.value)
                                        }
                                        placeholder={`PPM ${idx + 1}`}
                                        className="w-full h-full text-[11.5px] bg-transparent text-slate-900 placeholder:text-slate-300 focus:outline-none focus:bg-white/90"
                                      />
                                    ) : (
                                      <span className="text-[11.5px] text-slate-900 truncate">
                                        {row[field] || '-'}
                                      </span>
                                    )}
                                  </div>
                                ))}
                              </div>
                              <div className="hidden print:grid print:grid-rows-3 print:min-h-[34px] px-1.5 py-[1px] leading-tight divide-y divide-slate-300/60">
                                <div className="flex items-center py-[1px] break-words">
                                  1.{row.ppm1 ? ` ${row.ppm1}` : ''}
                                </div>
                                <div className="flex items-center py-[1px] break-words">
                                  2.{row.ppm2 ? ` ${row.ppm2}` : ''}
                                </div>
                                <div className="flex items-center py-[1px] break-words">
                                  3.{row.ppm3 ? ` ${row.ppm3}` : ''}
                                </div>
                              </div>
                            </td>
                          </tr>

                          {/* Nota cuti harian dalam minggu persekolahan */}
                          {hol.entries.length > 0 && (
                            <tr className="bg-rose-50/90 print:bg-rose-50 print-avoid-break">
                              <td
                                colSpan={5}
                                className="border border-rose-200 print:border-slate-700 px-3 py-1 text-[10.5px] print:text-[7.5px] text-rose-900 leading-snug"
                              >
                                <span className="font-bold uppercase tracking-wide mr-1.5">
                                  Cuti (M{row.minggu}):
                                </span>
                                {hol.entries.map((e) => `${e.dateLabel} — ${e.name}`).join(' · ')}
                                {hol.schoolDayNote && (
                                  <span className="ml-2 font-semibold text-teal-900">
                                    ({hol.schoolDayNote})
                                  </span>
                                )}
                              </td>
                            </tr>
                          )}
                        </>
                      )}

                      {/* Sepanduk Cuti Penggal antara minggu persekolahan */}
                      {breaksAfter.map((brk) => (
                        <tr
                          key={brk.id}
                          className="bg-pink-200/85 print:bg-pink-100 text-pink-950 print-avoid-break"
                        >
                          <td
                            colSpan={5}
                            className="border border-pink-300 print:border-slate-700 px-3 py-2 text-center"
                          >
                            <div className="text-[11px] print:text-[8px] font-bold uppercase tracking-wide">
                              {brk.label} ({formatKpmBreakRange(brk)})
                            </div>
                            {brk.note && (
                              <div className="text-[10px] print:text-[7px] text-pink-900 mt-0.5">
                                {brk.note}
                              </div>
                            )}
                          </td>
                        </tr>
                      ))}
                    </React.Fragment>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Bottom Save Strip (screen only when editing) */}
        {canEdit && (
          <div className="no-print px-4 py-2.5 border-t border-purple-100 bg-purple-50/40 flex items-center justify-end gap-2">
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSave()}
              className="inline-flex items-center gap-1.5 h-8 px-4 text-xs font-bold text-white bg-[#6D28D9] hover:bg-[#5B21B6] rounded-xl shadow-xs transition-colors disabled:opacity-60"
            >
              <Save className="w-3.5 h-3.5 shrink-0" />
              {saving
                ? isEn
                  ? 'Saving...'
                  : 'Menyimpan...'
                : isEn
                ? 'Save Schedule'
                : 'Simpan Jadual'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
