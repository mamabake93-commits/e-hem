import React from 'react';
import {
  ArrowLeft,
  CalendarDays,
  FileDown,
  FileSpreadsheet,
  Printer,
  Save,
  Search,
  X,
} from 'lucide-react';
import {
  SCHOOL_INFO,
  type DutyScheduleRecord,
  type DutyScheduleRow,
} from '../types';
import {
  buildDefaultPerdanaDutyScheduleRows,
  savePerdanaDutySchedule,
} from '../lib/dataService';
import {
  formatKpmBreakRange,
  getKpm2027BreaksAfterWeek,
  getKpm2027WeekHolidayMeta,
} from '../lib/dutyScheduleSeed';
import {
  buildPpkiTeacherNameSet,
  isPpkiTeacherName,
} from '../lib/perdanaDutyScheduleSeed';
import { exportPerdanaDutyScheduleExcel } from '../lib/exportExcel';
import { exportPerdanaDutySchedulePdf } from '../lib/exportPdf';
import { BackToHomeButton } from './BackToHomeButton';
import { LencanaSekolah } from './OfficialCrests';

interface PerdanaDutyFolderProps {
  schedule: DutyScheduleRecord | null;
  ppkiRows: DutyScheduleRow[];
  currentMinggu: number;
  tahunSesi?: number;
  lang: 'bm' | 'en';
  canEdit: boolean;
  onSaved: (record: DutyScheduleRecord) => void;
  onBackToFolders: () => void;
  onGoHome: () => void;
  onToast: (msg: string, tone?: 'success' | 'error') => void;
}

const TOTAL_WEEKS = 44;
const PERDANA_SEED_SYNC_KEY = 'ehem_perdana_duty_roster_2027_v1';
const PERDANA_FIELDS = ['guru1', 'guru2', 'ppm1', 'ppm2'] as const;
type PerdanaField = (typeof PERDANA_FIELDS)[number];

function hasDonePerdanaSeedSync(): boolean {
  try {
    return window.localStorage.getItem(PERDANA_SEED_SYNC_KEY) === '1';
  } catch {
    return false;
  }
}

function markPerdanaSeedSyncDone(): void {
  try {
    window.localStorage.setItem(PERDANA_SEED_SYNC_KEY, '1');
  } catch {
    // ignore storage errors
  }
}

function hasAnySavedPerdanaTeacher(source?: DutyScheduleRow[] | null): boolean {
  if (!source || source.length === 0) return false;
  return source.some(
    (r) =>
      !getKpm2027WeekHolidayMeta(r.minggu).isFullHolidayWeek &&
      hasPerdanaRowContent(r)
  );
}

function normalizePerdanaRows(source?: DutyScheduleRow[] | null): DutyScheduleRow[] {
  const defaults = buildDefaultPerdanaDutyScheduleRows(TOTAL_WEEKS);
  if (!source || source.length === 0) return defaults;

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
    if (!saved || !hasPerdanaRowContent(saved)) return def;
    return {
      minggu: def.minggu,
      tarikh: def.tarikh,
      guru1: saved.guru1 || '',
      guru2: saved.guru2 || '',
      ppm1: saved.ppm1 || '',
      ppm2: saved.ppm2 || '',
      ppm3: '',
    };
  });
}

function hasPerdanaRowContent(row?: Partial<DutyScheduleRow> | null): boolean {
  if (!row) return false;
  return Boolean(
    row.guru1?.trim() || row.guru2?.trim() || row.ppm1?.trim() || row.ppm2?.trim()
  );
}

export const PerdanaDutyFolder: React.FC<PerdanaDutyFolderProps> = ({
  schedule,
  ppkiRows,
  currentMinggu,
  tahunSesi,
  lang,
  canEdit,
  onSaved,
  onBackToFolders,
  onGoHome,
  onToast,
}) => {
  const isEn = lang === 'en';
  const sessionYear = tahunSesi || 2027;

  const [rows, setRows] = React.useState<DutyScheduleRow[]>(() =>
    normalizePerdanaRows(schedule?.rows)
  );
  const [search, setSearch] = React.useState('');
  const [dirty, setDirty] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [exportingPdf, setExportingPdf] = React.useState(false);

  const autoSyncedRef = React.useRef(false);

  React.useEffect(() => {
    if (!dirty) {
      setRows(normalizePerdanaRows(schedule?.rows));
    }
  }, [schedule, dirty]);

  // Auto-persist ordered Perdana duty roster (M1–M44, excluding M6 & M19) once if empty in Firestore
  React.useEffect(() => {
    if (!canEdit || autoSyncedRef.current || dirty) return;
    const alreadyPopulated = hasAnySavedPerdanaTeacher(schedule?.rows);
    if (alreadyPopulated || hasDonePerdanaSeedSync()) {
      autoSyncedRef.current = true;
      if (alreadyPopulated) markPerdanaSeedSyncDone();
      return;
    }
    autoSyncedRef.current = true;
    const seeded = buildDefaultPerdanaDutyScheduleRows(TOTAL_WEEKS);
    setRows(seeded);
    void savePerdanaDutySchedule(seeded)
      .then((saved) => {
        markPerdanaSeedSyncDone();
        onSaved(saved);
      })
      .catch(() => {
        autoSyncedRef.current = false;
      });
  }, [canEdit, schedule, dirty, onSaved]);

  const ppkiByMinggu = React.useMemo(() => {
    const map = new Map<number, DutyScheduleRow>();
    for (const r of ppkiRows) {
      map.set(r.minggu, r);
    }
    return map;
  }, [ppkiRows]);

  const ppkiNameSet = React.useMemo(
    () => buildPpkiTeacherNameSet(ppkiRows),
    [ppkiRows]
  );

  const handleFieldChange = (
    mingguNum: number,
    field: PerdanaField,
    value: string
  ) => {
    setRows((prev) =>
      prev.map((row) => (row.minggu === mingguNum ? { ...row, [field]: value } : row))
    );
    setDirty(true);
  };

  const handleSave = async () => {
    if (!canEdit) return;
    setSaving(true);
    try {
      const saved = await savePerdanaDutySchedule(rows);
      onSaved(saved);
      setDirty(false);
      onToast(
        isEn
          ? 'Mainstream (Perdana) duty schedule saved.'
          : 'Jadual Guru Bertugas Perdana (M1–M44) berjaya disimpan.'
      );
    } catch (err) {
      onToast(
        err instanceof Error
          ? err.message
          : isEn
          ? 'Failed to save Perdana duty schedule.'
          : 'Gagal menyimpan Jadual Guru Bertugas Perdana.',
        'error'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleExportExcel = () => {
    exportPerdanaDutyScheduleExcel(rows, sessionYear, ppkiRows);
    onToast(
      isEn
        ? 'Excel file for Perdana duty schedule downloaded.'
        : 'Fail Excel Jadual Guru Bertugas Perdana telah dimuat turun.'
    );
  };

  const handleExportPdf = async () => {
    setExportingPdf(true);
    try {
      await exportPerdanaDutySchedulePdf(rows, sessionYear, ppkiRows);
      onToast(
        isEn
          ? 'PDF file for Perdana duty schedule downloaded.'
          : 'Fail PDF Jadual Guru Bertugas Perdana berjaya dijana.'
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

  const q = search.trim().toLowerCase();
  const visibleRows = React.useMemo(() => {
    if (!q) return rows;
    return rows.filter((r) => {
      const ppki = ppkiByMinggu.get(r.minggu);
      return (
        `m${r.minggu}`.includes(q) ||
        String(r.minggu) === q ||
        r.tarikh.toLowerCase().includes(q) ||
        (ppki?.guru1 || '').toLowerCase().includes(q) ||
        (ppki?.guru2 || '').toLowerCase().includes(q) ||
        r.guru1.toLowerCase().includes(q) ||
        r.guru2.toLowerCase().includes(q) ||
        r.ppm1.toLowerCase().includes(q) ||
        r.ppm2.toLowerCase().includes(q)
      );
    });
  }, [rows, q, ppkiByMinggu]);

  const schoolWeekRows = React.useMemo(
    () => rows.filter((r) => !getKpm2027WeekHolidayMeta(r.minggu).isFullHolidayWeek),
    [rows]
  );

  const filledCount = React.useMemo(
    () => schoolWeekRows.filter((r) => hasPerdanaRowContent(r)).length,
    [schoolWeekRows]
  );

  return (
    <div className="space-y-4">
      <div className="no-print flex flex-wrap items-center gap-2">
        <BackToHomeButton
          label={isEn ? 'Back to Home' : 'Kembali ke Utama'}
          onClick={onGoHome}
        />
        <button
          type="button"
          onClick={onBackToFolders}
          className="inline-flex items-center gap-1.5 h-9 px-3 text-xs font-semibold text-blue-900 bg-white hover:bg-blue-50 border border-blue-200 rounded-xl shadow-xs transition-colors whitespace-nowrap shrink-0"
        >
          <ArrowLeft className="w-3.5 h-3.5 text-blue-700 shrink-0" />
          {isEn ? 'Back to Folders' : 'Kembali ke Folder'}
        </button>
      </div>

      <div className="no-print flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-blue-950 tracking-tight">
            {isEn ? 'Mainstream Teachers Duty Schedule' : 'Jadual Guru Bertugas Perdana'}
          </h1>
          <p className="text-xs font-medium text-blue-800/80 mt-0.5">
            {isEn
              ? 'Aligned with KPM Group A (Kedah) 2027 Academic Calendar'
              : 'Mengikut Takwim Persekolahan KPM Kumpulan A (Kedah) 2027'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={exportingPdf}
            onClick={() => void handleExportPdf()}
            className="inline-flex items-center gap-1.5 h-9 px-3 text-xs font-semibold text-red-900 bg-white hover:bg-red-50 border border-red-200 rounded-xl shadow-xs transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
          >
            <FileDown className="w-3.5 h-3.5 text-[#991B1B] shrink-0" />
            {exportingPdf ? (isEn ? 'Generating...' : 'Menjana...') : 'PDF'}
          </button>
          <button
            type="button"
            onClick={handleExportExcel}
            className="inline-flex items-center gap-1.5 h-9 px-3 text-xs font-semibold text-emerald-900 bg-white hover:bg-emerald-50 border border-emerald-200 rounded-xl shadow-xs transition-colors whitespace-nowrap shrink-0"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
            Excel
          </button>
          <button
            type="button"
            onClick={() => window.print()}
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
                  ? 'bg-blue-800 hover:bg-blue-900 ring-2 ring-blue-300'
                  : 'bg-blue-700 hover:bg-blue-800'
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

      <div className="max-w-[920px] mx-auto bg-white rounded-2xl border border-blue-200/80 shadow-sm overflow-hidden print-sheet">
        <div className="no-print h-1.5 w-full grid grid-cols-3">
          <div className="bg-[#0E5A36]" />
          <div className="bg-[#FACC15]" />
          <div className="bg-[#C81E1E]" />
        </div>

        <div className="no-print px-4 py-3 border-b border-blue-100 bg-blue-50/40 flex flex-wrap items-center justify-between gap-2.5">
          <div className="relative flex-1 min-w-[200px] max-w-xs">
            <Search className="w-3.5 h-3.5 text-blue-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={isEn ? 'Search week or teacher...' : 'Cari minggu atau nama guru...'}
              className="w-full h-8 pl-8 pr-7 text-xs bg-white border border-blue-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-400/50 focus:border-blue-500"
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

          <div className="flex flex-wrap items-center gap-3 text-[11px] font-semibold text-blue-900">
            <span className="inline-flex items-center gap-1.5 text-slate-900">
              <span
                className="inline-block w-3 h-3 rounded-sm bg-[#39FF14] border border-emerald-700/40 shrink-0"
                aria-hidden="true"
              />
              {isEn ? 'PPKI Teacher' : 'Guru PPKI'}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <CalendarDays className="w-3.5 h-3.5 text-blue-700" />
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

        <div className="hidden print:flex items-center gap-3 pb-2 mb-2 border-b-2 border-slate-900 px-1">
          <LencanaSekolah size={46} />
          <div className="leading-tight">
            <div className="text-[12px] font-bold tracking-wide text-black">
              {SCHOOL_INFO.nama}
            </div>
            <div className="text-[9.5px] text-slate-800">{SCHOOL_INFO.alamat}</div>
            <div className="text-[10.5px] font-bold text-black uppercase mt-0.5">
              {isEn
                ? `MAINSTREAM TEACHERS DUTY SCHEDULE — KPM GROUP A (KEDAH) ${sessionYear}`
                : `JADUAL GURU BERTUGAS PERDANA — TAKWIM KPM KUMPULAN A (KEDAH) ${sessionYear}`}
            </div>
          </div>
        </div>

        <div className="overflow-x-auto print:overflow-visible">
          <table className="w-full min-w-[540px] print:min-w-0 table-fixed border-collapse border-2 border-slate-900 print:border-black text-[11px] print:text-[7.4px]">
            <colgroup>
              <col className="w-[38px] print:w-[22px]" />
              <col className="w-[52px] print:w-[32px]" />
              <col className="w-[104px] print:w-[68px]" />
              <col />
              <col />
            </colgroup>
            <thead>
              <tr className="bg-[#1E40AF] text-white">
                <th className="border-2 border-slate-900 print:border-black py-2 px-1 text-center font-bold">
                  {isEn ? 'No.' : 'Bil'}
                </th>
                <th className="border-2 border-slate-900 print:border-black py-2 px-1 text-center font-bold">
                  {isEn ? 'Week' : 'Minggu'}
                </th>
                <th className="border-2 border-slate-900 print:border-black py-2 px-1.5 text-center font-bold">
                  {isEn ? 'Date' : 'Tarikh'}
                </th>
                <th className="border-2 border-slate-900 print:border-black py-2 px-2 text-left font-bold bg-[#5B21B6] print:bg-slate-200 print:text-black">
                  {isEn ? 'PPKI Teachers on Duty (2)' : 'Guru Bertugas PPKI (2 Orang)'}
                </th>
                <th className="border-2 border-slate-900 print:border-black py-2 px-2 text-left font-bold bg-[#1D4ED8] print:bg-slate-200 print:text-black">
                  {isEn ? 'Mainstream Teachers on Duty (4)' : 'Guru Bertugas Perdana (4 Orang)'}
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
                      ? 'No matching week or teacher found.'
                      : 'Tiada minggu atau nama yang sepadan dijumpai.'}
                  </td>
                </tr>
              ) : (
                visibleRows.map((row) => {
                  const isCurrentWeek = row.minggu === currentMinggu;
                  const hol = getKpm2027WeekHolidayMeta(row.minggu);
                  const breaksAfter = !q ? getKpm2027BreaksAfterWeek(row.minggu) : [];
                  const ppki = ppkiByMinggu.get(row.minggu);

                  return (
                    <React.Fragment key={row.minggu}>
                      {hol.isFullHolidayWeek ? (
                        <tr className="bg-rose-100/85 print:bg-rose-100 text-rose-950 print-avoid-break">
                          <td className="border-2 border-slate-900 print:border-black px-1 py-2.5 text-center font-mono font-bold tabular-nums text-rose-900">
                            {row.minggu}
                          </td>
                          <td className="border-2 border-slate-900 print:border-black px-1 py-2.5 text-center font-mono font-bold text-rose-900 text-[10px] leading-tight">
                            <div>M{row.minggu}</div>
                            <div className="text-[9px] text-rose-700">CUTI</div>
                          </td>
                          <td className="border-2 border-slate-900 print:border-black px-1.5 py-2.5 text-center font-mono text-[10px] leading-[1.3] whitespace-pre-line font-semibold">
                            {row.tarikh}
                          </td>
                          <td
                            colSpan={2}
                            className="border-2 border-slate-900 print:border-black px-3 py-2.5 text-center"
                          >
                            <p className="text-xs font-bold uppercase tracking-wide text-rose-950">
                              {hol.fullHolidayTitle || 'Cuti Penuh Minggu Persekolahan'} — Tiada Guru Bertugas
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
                                ? 'bg-blue-50/25 print:bg-slate-50/60'
                                : 'bg-white'
                            }`}
                          >
                            <td className="border-2 border-slate-900 print:border-black px-1 py-1 print:py-[2px] text-center font-mono font-semibold tabular-nums text-slate-800 print:text-black">
                              {row.minggu}
                            </td>
                            <td
                              className={`border-2 border-slate-900 print:border-black px-1 py-1 print:py-[2px] text-center font-mono font-bold tabular-nums ${
                                isCurrentWeek
                                  ? 'text-amber-900 print:text-black'
                                  : 'text-blue-900 print:text-black'
                              }`}
                            >
                              M{row.minggu}
                            </td>
                            <td className="border-2 border-slate-900 print:border-black px-1.5 py-1 text-center font-mono text-[10.5px] leading-[1.35] text-slate-900 whitespace-pre-line">
                              {row.tarikh || '-'}
                            </td>

                            {/* Auto-synced PPKI Teachers (2) */}
                            <td className="border-2 border-slate-900 print:border-black p-0 align-middle bg-purple-50/25 print:bg-transparent">
                              <div className="print:hidden grid grid-rows-2 h-[112px] divide-y divide-purple-300/80">
                                {[ppki?.guru1 || '', ppki?.guru2 || ''].map((name, idx) => (
                                  <div key={idx} className="flex items-center px-2 h-full">
                                    <span className="text-[10px] font-mono font-semibold text-purple-600/80 w-4 shrink-0 select-none">
                                      {idx + 1}.
                                    </span>
                                    <span className="text-[11.5px] text-slate-900 font-medium truncate">
                                      {name || '-'}
                                    </span>
                                  </div>
                                ))}
                              </div>
                              <div className="hidden print:grid print:grid-rows-2 print:min-h-[34px] px-1.5 py-[1px] leading-tight divide-y divide-slate-400/80">
                                <div className="flex items-center py-[1px] break-words">
                                  1.{ppki?.guru1 ? ` ${ppki.guru1}` : ''}
                                </div>
                                <div className="flex items-center py-[1px] break-words">
                                  2.{ppki?.guru2 ? ` ${ppki.guru2}` : ''}
                                </div>
                              </div>
                            </td>

                            {/* Editable Perdana Teachers (4) */}
                            <td className="border-2 border-slate-900 print:border-black p-0 align-middle">
                              <div className="print:hidden grid grid-rows-4 h-[112px] divide-y divide-slate-300/90">
                                {PERDANA_FIELDS.map((field, idx) => {
                                  const isPpki = isPpkiTeacherName(row[field], ppkiNameSet);
                                  return (
                                    <div
                                      key={field}
                                      className={`flex items-center px-2 h-full transition-colors ${
                                        isPpki
                                          ? 'bg-[#39FF14]/80 hover:bg-[#39FF14] text-slate-950'
                                          : ''
                                      }`}
                                    >
                                      <span
                                        className={`text-[10px] font-mono w-4 shrink-0 select-none ${
                                          isPpki
                                            ? 'font-bold text-emerald-950'
                                            : 'font-semibold text-blue-600/80'
                                        }`}
                                      >
                                        {idx + 1}.
                                      </span>
                                      {canEdit ? (
                                        <input
                                          type="text"
                                          value={row[field]}
                                          onChange={(e) =>
                                            handleFieldChange(row.minggu, field, e.target.value)
                                          }
                                          placeholder={
                                            isEn
                                              ? `Teacher ${idx + 1}`
                                              : `Guru Perdana ${idx + 1}`
                                          }
                                          className={`w-full h-full text-[11.5px] bg-transparent placeholder:text-slate-300 focus:outline-none ${
                                            isPpki
                                              ? 'font-bold text-slate-950 focus:bg-[#39FF14]'
                                              : 'text-slate-900 focus:bg-white/90'
                                          }`}
                                        />
                                      ) : (
                                        <span
                                          className={`text-[11.5px] truncate ${
                                            isPpki ? 'font-bold text-slate-950' : 'text-slate-900'
                                          }`}
                                        >
                                          {row[field] || '-'}
                                        </span>
                                      )}
                                    </div>
                                  );
                                })}
                              </div>
                              <div className="hidden print:grid print:grid-rows-4 print:min-h-[44px] leading-tight divide-y divide-slate-300/60">
                                {PERDANA_FIELDS.map((field, idx) => {
                                  const isPpki = isPpkiTeacherName(row[field], ppkiNameSet);
                                  return (
                                    <div
                                      key={field}
                                      className={`flex items-center px-1.5 py-[1px] break-words ${
                                        isPpki
                                          ? 'bg-[#39FF14] text-black font-bold [print-color-adjust:exact]'
                                          : ''
                                      }`}
                                    >
                                      {idx + 1}.{row[field] ? ` ${row[field]}` : ''}
                                    </div>
                                  );
                                })}
                              </div>
                            </td>
                          </tr>

                          {hol.entries.length > 0 && (
                            <tr className="bg-rose-50/90 print:bg-rose-50 print-avoid-break">
                              <td
                                colSpan={5}
                                className="border-x-2 border-b-2 border-t border-slate-900 print:border-black px-3 py-1 text-[10.5px] print:text-[7.5px] text-rose-900 leading-snug"
                              >
                                <span className="font-bold uppercase tracking-wide mr-1.5">
                                  Cuti (M{row.minggu}):
                                </span>
                                {hol.entries.map((e) => `${e.dateLabel} — ${e.name}`).join(' · ')}
                              </td>
                            </tr>
                          )}
                        </>
                      )}

                      {breaksAfter.map((brk) => (
                        <tr
                          key={brk.id}
                          className="bg-pink-200/85 print:bg-pink-100 text-pink-950 print-avoid-break"
                        >
                          <td
                            colSpan={5}
                            className="border-2 border-slate-900 print:border-black px-3 py-2 text-center"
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

        {canEdit && (
          <div className="no-print px-4 py-2.5 border-t border-blue-100 bg-blue-50/40 flex items-center justify-end gap-2">
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSave()}
              className="inline-flex items-center gap-1.5 h-8 px-4 text-xs font-bold text-white bg-blue-700 hover:bg-blue-800 rounded-xl shadow-xs transition-colors disabled:opacity-60"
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
