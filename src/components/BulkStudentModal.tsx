import React from 'react';
import {
  AlertTriangle,
  ClipboardPaste,
  Download,
  FileSpreadsheet,
  ListChecks,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  KELAS_LIST,
  MAX_LENGTHS,
  type KelasName,
  type StudentRecord,
} from '../types';
import { bulkImportStudents } from '../lib/dataService';
import {
  formatNoKp,
  getEffectiveAge,
  getEffectiveDob,
  parseMalaysianIc,
} from '../lib/dateUtils';
import {
  downloadStudentsTemplateExcel,
  parseBulkStudentsText,
  parseStudentsExcelFile,
  type ImportedStudentRow,
} from '../lib/exportExcel';
import { BackToHomeButton } from './BackToHomeButton';

interface BulkStudentModalProps {
  open: boolean;
  existingStudents: StudentRecord[];
  defaultKelas: KelasName;
  onClose: () => void;
  onImported: () => Promise<void>;
  onGoHome?: () => void;
  onToast: (msg: string, tone?: 'success' | 'error') => void;
}

interface EditableRow extends ImportedStudentRow {
  rowKey: string;
}

function makeDupKey(nama: string, kelas: KelasName): string {
  return `${nama.trim().replace(/\s+/g, ' ').toUpperCase()}||${kelas}`;
}

export const BulkStudentModal: React.FC<BulkStudentModalProps> = ({
  open,
  existingStudents,
  defaultKelas,
  onClose,
  onImported,
  onGoHome,
  onToast,
}) => {
  const [tab, setTab] = React.useState<'paste' | 'excel'>('paste');
  const [fallbackKelas, setFallbackKelas] = React.useState<KelasName>(defaultKelas);
  const [fallbackJantina, setFallbackJantina] = React.useState<'L' | 'P'>('L');
  const [fallbackKategori, setFallbackKategori] = React.useState('Masalah Pembelajaran');
  const [rawText, setRawText] = React.useState('');
  const [rows, setRows] = React.useState<EditableRow[]>([]);
  const [skipDuplicates, setSkipDuplicates] = React.useState(true);
  const [parsingFile, setParsingFile] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [sourceLabel, setSourceLabel] = React.useState('');
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);
  const keyCounterRef = React.useRef(1);

  React.useEffect(() => {
    if (open) {
      setFallbackKelas(defaultKelas);
      setTab('paste');
      setRawText('');
      setRows([]);
      setSkipDuplicates(true);
      setSourceLabel('');
    }
  }, [open, defaultKelas]);

  const existingDupSet = React.useMemo(() => {
    const set = new Set<string>();
    for (const s of existingStudents) {
      set.add(makeDupKey(s.nama, s.kelas));
    }
    return set;
  }, [existingStudents]);

  const rowFlags = React.useMemo(() => {
    const seenInBatch = new Set<string>();
    return rows.map((r) => {
      const k = makeDupKey(r.nama, r.kelas);
      const isExistingDup = existingDupSet.has(k);
      const isBatchDup = seenInBatch.has(k);
      seenInBatch.add(k);
      const isInvalid = r.nama.trim().length < 2;
      return {
        isDuplicate: isExistingDup || isBatchDup,
        isExistingDup,
        isBatchDup,
        isInvalid,
      };
    });
  }, [rows, existingDupSet]);

  const stats = React.useMemo(() => {
    let dupCount = 0;
    let invalidCount = 0;
    let readyCount = 0;
    rowFlags.forEach((f) => {
      if (f.isInvalid) {
        invalidCount++;
      } else if (f.isDuplicate) {
        dupCount++;
        if (!skipDuplicates) readyCount++;
      } else {
        readyCount++;
      }
    });
    return { dupCount, invalidCount, readyCount };
  }, [rowFlags, skipDuplicates]);

  const attachKeys = (parsed: ImportedStudentRow[]): EditableRow[] =>
    parsed.map((item) => ({
      ...item,
      rowKey: `bulk_${keyCounterRef.current++}`,
    }));

  const handleParseText = () => {
    const parsed = parseBulkStudentsText(rawText, {
      kelas: fallbackKelas,
      jantina: fallbackJantina,
      kategoriOku: fallbackKategori,
    });
    if (parsed.length === 0) {
      onToast(
        'Tiada nama murid sah dikesan. Masukkan sekurang-kurangnya satu nama setiap baris.',
        'error'
      );
      return;
    }
    setRows(attachKeys(parsed));
    setSourceLabel(`Teks yang ditampal (${parsed.length} baris)`);
    onToast(`${parsed.length} baris murid berjaya diproses ke pratonton.`);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setParsingFile(true);
    try {
      const parsed = await parseStudentsExcelFile(
        file,
        fallbackKelas,
        fallbackJantina,
        fallbackKategori
      );
      if (parsed.length === 0) {
        onToast(
          'Tiada rekod sah ditemui. Pastikan fail mempunyai lajur "Nama Murid" (atau muat turun templat).',
          'error'
        );
        return;
      }
      setRows(attachKeys(parsed));
      setSourceLabel(`${file.name} (${parsed.length} baris)`);
      onToast(`${parsed.length} baris murid dimuatkan ke pratonton. Sila semak sebelum simpan.`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal membaca fail Excel / CSV.', 'error');
    } finally {
      setParsingFile(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const updateRow = (rowKey: string, patch: Partial<ImportedStudentRow>) => {
    setRows((prev) =>
      prev.map((r) => {
        if (r.rowKey !== rowKey) return r;
        const next: EditableRow = { ...r, ...patch };
        if (patch.noKp !== undefined) {
          const parsed = parseMalaysianIc(patch.noKp);
          if (parsed?.dob) {
            next.tarikhLahir = parsed.dob;
          }
          if (parsed?.jantina) {
            next.jantina = parsed.jantina;
          }
        }
        return next;
      })
    );
  };

  const removeRow = (rowKey: string) => {
    setRows((prev) => prev.filter((r) => r.rowKey !== rowKey));
  };

  const handleApplyFallbackKelasAll = () => {
    setRows((prev) => prev.map((r) => ({ ...r, kelas: fallbackKelas })));
    onToast(`Semua baris pratonton ditukar kepada ${fallbackKelas}.`);
  };

  const handleSaveBulk = async () => {
    let targetRows = rows;
    let flags = rowFlags;

    // Convenience: if user pasted text and directly clicked Save without clicking preview
    if (targetRows.length === 0 && tab === 'paste' && rawText.trim()) {
      const parsed = parseBulkStudentsText(rawText, {
        kelas: fallbackKelas,
        jantina: fallbackJantina,
        kategoriOku: fallbackKategori,
      });
      if (parsed.length === 0) {
        onToast('Tiada nama murid sah dikesan untuk disimpan.', 'error');
        return;
      }
      targetRows = attachKeys(parsed);
      setRows(targetRows);
      setSourceLabel(`Teks yang ditampal (${parsed.length} baris)`);
      const seen = new Set<string>();
      flags = targetRows.map((r) => {
        const k = makeDupKey(r.nama, r.kelas);
        const isExistingDup = existingDupSet.has(k);
        const isBatchDup = seen.has(k);
        seen.add(k);
        return {
          isDuplicate: isExistingDup || isBatchDup,
          isExistingDup,
          isBatchDup,
          isInvalid: r.nama.trim().length < 2,
        };
      });
    }

    const toInsert = targetRows
      .filter((_, idx) => {
        const f = flags[idx];
        if (!f || f.isInvalid) return false;
        if (skipDuplicates && f.isDuplicate) return false;
        return true;
      })
      .map((r) => {
        const cleanNoKp = formatNoKp(r.noKp);
        return {
          nama: r.nama.trim().toUpperCase(),
          kelas: r.kelas,
          jantina: r.jantina,
          noKp: cleanNoKp,
          tarikhLahir: getEffectiveDob(r.tarikhLahir, cleanNoKp),
          kategoriOku: r.kategoriOku.trim(),
        };
      });

    if (toInsert.length === 0) {
      onToast('Tiada rekod baharu yang sah untuk disimpan.', 'error');
      return;
    }

    setSaving(true);
    try {
      const savedCount = await bulkImportStudents(toInsert);
      const skipped = targetRows.length - Math.min(toInsert.length, 150);
      onToast(
        skipped > 0
          ? `${savedCount} murid berjaya disimpan secara pukal (${skipped} dilangkau).`
          : `${savedCount} murid berjaya disimpan secara pukal.`
      );
      await onImported();
      onClose();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal menyimpan data murid secara pukal.', 'error');
    } finally {
      setSaving(false);
    }
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
      <div className="bg-white rounded-3xl border border-slate-200 shadow-2xl max-w-4xl w-full max-h-[92vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 sm:px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-3 shrink-0">
          <div>
            <h3 className="text-lg font-bold text-[#92400E]">
              Masuk Data Murid Secara Pukal
            </h3>
            <p className="text-xs text-slate-600 mt-0.5">
              Tampal senarai nama terus daripada WhatsApp / Excel atau muat naik fail Excel / CSV (maksimum 150 rekod sekali simpan).
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-xl shrink-0"
            aria-label="Tutup"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="p-5 sm:p-6 space-y-5 overflow-y-auto flex-1">
          {/* Mode Tabs */}
          <div className="inline-flex items-center gap-1 p-1 bg-amber-950/6 rounded-2xl">
            <button
              type="button"
              onClick={() => setTab('paste')}
              className={`min-h-[38px] inline-flex items-center gap-2 px-4 py-1.5 text-xs font-semibold rounded-xl transition-all ${
                tab === 'paste'
                  ? 'bg-[#B45309] text-white shadow-sm'
                  : 'text-slate-600 hover:text-[#92400E]'
              }`}
            >
              <ClipboardPaste className="w-4 h-4" />
              Tampal Senarai
            </button>
            <button
              type="button"
              onClick={() => setTab('excel')}
              className={`min-h-[38px] inline-flex items-center gap-2 px-4 py-1.5 text-xs font-semibold rounded-xl transition-all ${
                tab === 'excel'
                  ? 'bg-[#B45309] text-white shadow-sm'
                  : 'text-slate-600 hover:text-[#92400E]'
              }`}
            >
              <FileSpreadsheet className="w-4 h-4" />
              Muat Naik Excel / CSV
            </button>
          </div>

          {/* Shared Defaults */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3.5 bg-amber-50/55 border border-amber-200/70 rounded-2xl">
            <div>
              <label className="block text-[11px] font-semibold text-amber-950 mb-1">
                Kelas Lalai
              </label>
              <select
                value={fallbackKelas}
                onChange={(e) => setFallbackKelas(e.target.value as KelasName)}
                className="w-full min-h-[38px] px-3 py-1.5 text-xs font-semibold bg-white border border-amber-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#B45309]"
              >
                {KELAS_LIST.map((k) => (
                  <option key={k} value={k}>
                    {k}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-amber-950 mb-1">
                Jantina Lalai (jika tiada)
              </label>
              <select
                value={fallbackJantina}
                onChange={(e) => setFallbackJantina(e.target.value as 'L' | 'P')}
                className="w-full min-h-[38px] px-3 py-1.5 text-xs font-semibold bg-white border border-amber-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#B45309]"
              >
                <option value="L">Lelaki (L)</option>
                <option value="P">Perempuan (P)</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-amber-950 mb-1">
                Kategori OKU Lalai (jika tiada)
              </label>
              <input
                type="text"
                maxLength={MAX_LENGTHS.kategoriOku}
                value={fallbackKategori}
                onChange={(e) => setFallbackKategori(e.target.value)}
                placeholder="Cth: Masalah Pembelajaran"
                className="w-full min-h-[38px] px-3 py-1.5 text-xs bg-white border border-amber-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#B45309]"
              />
            </div>
          </div>

          {/* Tab Content */}
          {tab === 'paste' ? (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label
                  htmlFor="bulk-student-textarea"
                  className="text-xs font-semibold text-slate-700"
                >
                  Tampal satu nama murid setiap baris:
                </label>
                <span className="text-[11px] text-slate-500">
                  Format disokong: <span className="font-mono">Nama, No. KP</span> ·{' '}
                  <span className="font-mono">Nama, Saujana 2, 120514-02-5431, Autisme</span>
                </span>
              </div>
              <textarea
                id="bulk-student-textarea"
                rows={6}
                value={rawText}
                onChange={(e) => setRawText(e.target.value)}
                placeholder={
                  'Tampal senarai di sini (nombor giliran di depan akan dibuang automatik)...\nContoh format satu baris:\nNAMA MURID, Saujana 1, 120514-02-5431, Autisme'
                }
                className="w-full px-3.5 py-3 text-sm font-mono bg-white border border-slate-300 rounded-2xl focus:outline-none focus:ring-2 focus:ring-[#B45309]"
              />
              <div className="flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setRawText('');
                    setRows([]);
                    setSourceLabel('');
                  }}
                  className="text-xs font-semibold text-slate-500 hover:text-slate-800 px-2 py-1"
                >
                  Kosongkan Teks
                </button>
                <button
                  type="button"
                  disabled={!rawText.trim()}
                  onClick={handleParseText}
                  className="h-9 inline-flex items-center justify-center gap-1.5 px-3 text-xs font-semibold text-[#92400E] bg-amber-100 hover:bg-amber-200/80 border border-amber-300 rounded-xl transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
                >
                  <ListChecks className="w-3.5 h-3.5 shrink-0" />
                  Proses
                </button>
              </div>
            </div>
          ) : (
            <div className="border-2 border-dashed border-amber-300/90 bg-amber-50/30 rounded-2xl p-6 text-center space-y-3">
              <input
                ref={fileInputRef}
                type="file"
                accept=".xlsx,.xls,.csv"
                className="hidden"
                onChange={handleFileChange}
              />
              <Upload className="w-8 h-8 text-[#B45309] mx-auto" />
              <div className="space-y-1">
                <p className="text-sm font-semibold text-slate-800">
                  Pilih fail Excel (.xlsx, .xls) atau CSV
                </p>
                <p className="text-xs text-slate-500">
                  Lajur disokong: <strong>Nama Murid</strong>, <strong>Kelas</strong>,{' '}
                  <strong>Jantina</strong>, <strong>No. KP</strong>, <strong>Tarikh Lahir</strong>, dan <strong>Kategori OKU</strong>. Tarikh lahir & umur dijana automatik daripada No. KP.
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-1.5 pt-1">
                <button
                  type="button"
                  disabled={parsingFile}
                  onClick={() => fileInputRef.current?.click()}
                  className="h-9 inline-flex items-center justify-center gap-1.5 px-3 text-xs font-semibold text-white bg-[#B45309] hover:bg-amber-800 rounded-xl shadow-xs whitespace-nowrap shrink-0 disabled:opacity-60"
                >
                  <Upload className="w-3.5 h-3.5 shrink-0" />
                  {parsingFile ? 'Membaca...' : 'Pilih Fail'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    downloadStudentsTemplateExcel();
                    onToast('Templat Excel murid berjaya dimuat turun.');
                  }}
                  className="h-9 inline-flex items-center justify-center gap-1.5 px-3 text-xs font-semibold text-slate-700 bg-white hover:bg-amber-50 border border-slate-200 rounded-xl whitespace-nowrap shrink-0"
                >
                  <Download className="w-3.5 h-3.5 text-[#B45309] shrink-0" />
                  Templat Excel
                </button>
              </div>
            </div>
          )}

          {/* Preview Table */}
          {rows.length > 0 && (
            <div className="space-y-3 pt-2 border-t border-slate-200">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div>
                  <h4 className="text-sm font-bold text-slate-900">
                    Pratonton Senarai ({rows.length} baris)
                  </h4>
                  <p className="text-xs text-slate-500">
                    {sourceLabel}
                    <span className="mx-1.5 text-slate-300">·</span>
                    <span className="font-semibold text-emerald-700">
                      {stats.readyCount} sedia disimpan
                    </span>
                    {stats.dupCount > 0 && (
                      <>
                        <span className="mx-1.5 text-slate-300">·</span>
                        <span className="font-semibold text-amber-700">
                          {stats.dupCount} duplikat
                        </span>
                      </>
                    )}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={handleApplyFallbackKelasAll}
                    className="text-xs font-semibold text-[#92400E] hover:underline"
                  >
                    Tukar semua ke {fallbackKelas}
                  </button>
                  <label className="inline-flex items-center gap-1.5 text-xs text-slate-700 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={skipDuplicates}
                      onChange={(e) => setSkipDuplicates(e.target.checked)}
                      className="w-4 h-4 accent-[#B45309]"
                    />
                    Langkau duplikat
                  </label>
                </div>
              </div>

              {rows.length > 150 && (
                <div className="flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  Hanya 150 rekod pertama akan disimpan bagi setiap sesi simpan pukal.
                </div>
              )}

              <div className="overflow-x-auto border border-slate-200 rounded-2xl max-h-64 overflow-y-auto">
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 text-slate-600 border-b border-slate-200 sticky top-0 z-10">
                    <tr>
                      <th className="py-2 px-2.5 text-left font-semibold w-10">Bil</th>
                      <th className="py-2 px-2.5 text-left font-semibold min-w-[180px]">
                        Nama Murid
                      </th>
                      <th className="py-2 px-2.5 text-left font-semibold w-28">Kelas</th>
                      <th className="py-2 px-2.5 text-left font-semibold w-16">Jantina</th>
                      <th className="py-2 px-2.5 text-left font-semibold w-36">No. KP</th>
                      <th className="py-2 px-2.5 text-left font-semibold w-32">Tarikh Lahir</th>
                      <th className="py-2 px-2 text-center font-semibold w-16">Umur</th>
                      <th className="py-2 px-2.5 text-left font-semibold min-w-[120px]">
                        Kategori OKU
                      </th>
                      <th className="py-2 px-2.5 text-center font-semibold w-20">Status</th>
                      <th className="py-2 px-2 text-center font-semibold w-9"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {rows.map((r, idx) => {
                      const f = rowFlags[idx];
                      const willSkip = f.isInvalid || (skipDuplicates && f.isDuplicate);
                      const age = getEffectiveAge(r.tarikhLahir, r.noKp);
                      return (
                        <tr
                          key={r.rowKey}
                          className={
                            willSkip
                              ? 'bg-amber-50/45 text-slate-400'
                              : 'hover:bg-slate-50/80'
                          }
                        >
                          <td className="py-1.5 px-2.5 font-mono tabular-nums text-slate-500">
                            {idx + 1}
                          </td>
                          <td className="py-1.5 px-2">
                            <input
                              type="text"
                              maxLength={MAX_LENGTHS.nama}
                              value={r.nama}
                              onChange={(e) =>
                                updateRow(r.rowKey, { nama: e.target.value.toUpperCase() })
                              }
                              className="w-full px-2 py-1 text-xs border border-slate-200 rounded-lg bg-white text-slate-900 focus:outline-none focus:ring-1 focus:ring-[#B45309]"
                            />
                          </td>
                          <td className="py-1.5 px-2">
                            <select
                              value={r.kelas}
                              onChange={(e) =>
                                updateRow(r.rowKey, { kelas: e.target.value as KelasName })
                              }
                              className="w-full px-2 py-1 text-xs border border-slate-200 rounded-lg bg-white text-slate-900"
                            >
                              {KELAS_LIST.map((k) => (
                                <option key={k} value={k}>
                                  {k}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="py-1.5 px-2">
                            <select
                              value={r.jantina}
                              onChange={(e) =>
                                updateRow(r.rowKey, { jantina: e.target.value as 'L' | 'P' })
                              }
                              className="w-full px-2 py-1 text-xs border border-slate-200 rounded-lg bg-white text-slate-900"
                            >
                              <option value="L">L</option>
                              <option value="P">P</option>
                            </select>
                          </td>
                          <td className="py-1.5 px-2">
                            <input
                              type="text"
                              maxLength={MAX_LENGTHS.noKp}
                              value={r.noKp || ''}
                              onChange={(e) =>
                                updateRow(r.rowKey, { noKp: e.target.value })
                              }
                              placeholder="120514-02-5431"
                              className="w-full px-1.5 py-1 text-[11px] font-mono border border-slate-200 rounded-lg bg-white text-slate-900 focus:outline-none focus:ring-1 focus:ring-[#B45309]"
                            />
                          </td>
                          <td className="py-1.5 px-2">
                            <input
                              type="date"
                              value={r.tarikhLahir || ''}
                              onChange={(e) =>
                                updateRow(r.rowKey, { tarikhLahir: e.target.value })
                              }
                              className="w-full px-1.5 py-1 text-[11px] font-mono border border-slate-200 rounded-lg bg-white text-slate-900"
                            />
                          </td>
                          <td className="py-1.5 px-2 text-center font-mono tabular-nums text-slate-700 whitespace-nowrap">
                            {age !== null ? `${age} thn` : '-'}
                          </td>
                          <td className="py-1.5 px-2">
                            <input
                              type="text"
                              maxLength={MAX_LENGTHS.kategoriOku}
                              value={r.kategoriOku}
                              onChange={(e) =>
                                updateRow(r.rowKey, { kategoriOku: e.target.value })
                              }
                              className="w-full px-2 py-1 text-xs border border-slate-200 rounded-lg bg-white text-slate-900 focus:outline-none focus:ring-1 focus:ring-[#B45309]"
                            />
                          </td>
                          <td className="py-1.5 px-2 text-center whitespace-nowrap">
                            {f.isInvalid ? (
                              <span className="px-2 py-0.5 rounded-lg bg-red-100 text-red-800 font-semibold text-[10px]">
                                Tidak sah
                              </span>
                            ) : f.isDuplicate ? (
                              <span className="px-2 py-0.5 rounded-lg bg-amber-100 text-amber-800 font-semibold text-[10px]">
                                {f.isExistingDup ? 'Wujud' : 'Duplikat'}
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 rounded-lg bg-emerald-100 text-emerald-800 font-semibold text-[10px]">
                                Baharu
                              </span>
                            )}
                          </td>
                          <td className="py-1.5 px-2 text-center">
                            <button
                              type="button"
                              onClick={() => removeRow(r.rowKey)}
                              className="p-1 text-slate-400 hover:text-red-700 hover:bg-red-50 rounded-lg"
                              aria-label="Buang baris"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 sm:px-6 py-3.5 border-t border-slate-200 bg-slate-50/80 flex flex-wrap items-center justify-between gap-2.5 shrink-0">
          <div className="text-xs text-slate-500">
            {rows.length > 0
              ? `${Math.min(stats.readyCount, 150)} murid akan ditambah ke Pangkalan Data.`
              : tab === 'paste' && rawText.trim()
              ? 'Klik "Proses ke Pratonton" untuk semak, atau terus klik simpan.'
              : 'Belum ada senarai dimuatkan.'}
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {onGoHome && <BackToHomeButton onClick={onGoHome} />}
            <button
              type="button"
              onClick={onClose}
              className="h-9 inline-flex items-center justify-center px-3 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-xl whitespace-nowrap shrink-0"
            >
              Batal
            </button>
            <button
              type="button"
              disabled={
                saving ||
                (rows.length > 0 ? stats.readyCount === 0 : tab !== 'paste' || !rawText.trim())
              }
              onClick={handleSaveBulk}
              className="h-9 inline-flex items-center justify-center px-3 text-xs font-semibold text-white bg-[#B45309] hover:bg-amber-800 rounded-xl shadow-sm whitespace-nowrap shrink-0 disabled:opacity-50"
            >
              {saving
                ? '...'
                : rows.length > 0
                ? `Simpan (${Math.min(stats.readyCount, 150)})`
                : 'Simpan'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
