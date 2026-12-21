import React from 'react';
import { ArrowLeft, Plus, Save, Trash2 } from 'lucide-react';
import type { MbpkFeeRecord, YuranInfoRecord, YuranInfoTableRow } from '../../types';
import { saveYuranInfo } from '../../lib/dataService';
import { BackToHomeButton } from '../BackToHomeButton';

interface MaklumatYuranFolderProps {
  fees: MbpkFeeRecord[];
  yuranInfo: YuranInfoRecord | null;
  isAdmin: boolean;
  onRefresh: () => Promise<void>;
  onBackToFolders: () => void;
  onGoHome: () => void;
  onToast: (msg: string, tone?: 'success' | 'error') => void;
}

function makeRowId(): string {
  return `row_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

function normalizeRows(rows?: YuranInfoTableRow[]): YuranInfoTableRow[] {
  if (!Array.isArray(rows) || rows.length === 0) return [];
  return rows.map((r, idx) => ({
    id: r.id || `row_${idx + 1}`,
    perkara: String(r.perkara ?? ''),
    muridBaharu: String(r.muridBaharu ?? ''),
    muridLama: String(r.muridLama ?? ''),
    catatan: String(r.catatan ?? ''),
  }));
}

export const MaklumatYuranFolder: React.FC<MaklumatYuranFolderProps> = ({
  yuranInfo,
  isAdmin,
  onRefresh,
  onBackToFolders,
  onGoHome,
  onToast,
}) => {
  const [rows, setRows] = React.useState<YuranInfoTableRow[]>(() =>
    normalizeRows(yuranInfo?.rows)
  );
  const [saving, setSaving] = React.useState(false);
  const [dirty, setDirty] = React.useState(false);

  React.useEffect(() => {
    setRows(normalizeRows(yuranInfo?.rows));
    setDirty(false);
  }, [yuranInfo]);

  const handleAddRow = () => {
    if (!isAdmin) return;
    if (rows.length >= 50) {
      onToast('Had maksimum ialah 50 baris maklumat yuran.', 'error');
      return;
    }
    setRows((prev) => [
      ...prev,
      { id: makeRowId(), perkara: '', muridBaharu: '', muridLama: '', catatan: '' },
    ]);
    setDirty(true);
  };

  const handleChangeField = (
    id: string,
    field: keyof Omit<YuranInfoTableRow, 'id'>,
    value: string
  ) => {
    setRows((prev) => prev.map((r) => (r.id === id ? { ...r, [field]: value } : r)));
    setDirty(true);
  };

  const handleRemoveRow = (id: string) => {
    if (!isAdmin) return;
    setRows((prev) => prev.filter((r) => r.id !== id));
    setDirty(true);
  };

  const handleSave = async () => {
    if (!isAdmin || saving) return;
    setSaving(true);
    try {
      const cleaned = rows.map((r) => ({
        id: r.id,
        perkara: r.perkara.trim(),
        muridBaharu: r.muridBaharu.trim(),
        muridLama: r.muridLama.trim(),
        catatan: r.catatan.trim(),
      }));
      await saveYuranInfo({
        sesi: '',
        kadarKecemerlangan: 0,
        kadarModul: 0,
        kadarPibg: 0,
        kadarBajuPengakap: 0,
        rows: cleaned,
      });
      setDirty(false);
      onToast('Maklumat yuran berjaya disimpan.');
      await onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal menyimpan maklumat yuran.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="apple-card rounded-3xl p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-start gap-2">
          <BackToHomeButton onClick={onGoHome} />
          <button
            type="button"
            onClick={onBackToFolders}
            className="inline-flex items-center justify-center gap-1.5 h-9 px-3 text-xs font-bold text-white bg-slate-700 hover:bg-slate-600 border border-slate-700 rounded-xl shadow-xs transition-colors whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
            Semua Folder
          </button>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h2 className="text-lg sm:text-xl font-bold text-slate-900">
            Maklumat Yuran
          </h2>

          <div className="flex flex-wrap items-center gap-2">
            {isAdmin && (
              <>
              <button
                type="button"
                onClick={handleAddRow}
                className="inline-flex items-center justify-center gap-1.5 h-9 px-3 text-xs font-semibold text-amber-900 bg-amber-50 hover:bg-amber-100 border border-amber-200 rounded-xl transition-colors whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5 shrink-0" />
                Tambah Baris
              </button>
              <button
                type="button"
                onClick={handleSave}
                disabled={saving}
                className="inline-flex items-center justify-center gap-1.5 h-9 px-3.5 text-xs font-semibold text-white bg-[#0E5A36] hover:bg-[#0B4429] rounded-xl transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
              >
                <Save className="w-3.5 h-3.5 shrink-0" />
                {saving ? 'Menyimpan...' : dirty ? 'Simpan*' : 'Simpan'}
              </button>
            </>
          )}
          </div>
        </div>
      </div>

      <div className="apple-card rounded-3xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full table-fixed min-w-[680px] text-xs sm:text-sm border-collapse">
            <thead className="bg-[#0B4F32] text-white">
              <tr>
                <th className="py-3 px-2.5 text-center font-semibold w-[7%] border-r border-white/15">
                  Bil
                </th>
                <th className="py-3 px-3 text-left font-semibold w-[31%] border-r border-white/15">
                  Perkara
                </th>
                <th className="py-3 px-3 text-center font-semibold w-[17%] border-r border-white/15">
                  Murid Baharu
                </th>
                <th className="py-3 px-3 text-center font-semibold w-[17%] border-r border-white/15">
                  Murid Lama
                </th>
                <th className="py-3 px-3 text-left font-semibold w-[22%]">
                  Catatan
                </th>
                {isAdmin && (
                  <th className="py-3 px-2 text-center font-semibold w-[6%] border-l border-white/15">
                    <span className="sr-only">Padam</span>
                  </th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 bg-white">
              {rows.length === 0 ? (
                <tr>
                  <td
                    colSpan={isAdmin ? 6 : 5}
                    className="py-12 px-4 text-center text-xs sm:text-sm text-slate-500"
                  >
                    Tiada maklumat yuran direkodkan buat masa ini.
                    {isAdmin && (
                      <div className="mt-3">
                        <button
                          type="button"
                          onClick={handleAddRow}
                          className="inline-flex items-center justify-center gap-1.5 h-9 px-3.5 text-xs font-semibold text-white bg-amber-600 hover:bg-amber-700 rounded-xl transition-colors"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          Tambah Baris Pertama
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              ) : (
                rows.map((row, idx) => (
                  <tr key={row.id} className="hover:bg-amber-50/30 align-top">
                    <td className="py-2.5 px-2.5 text-center font-mono tabular-nums text-slate-600 border-r border-slate-200">
                      {idx + 1}
                    </td>
                    <td className="p-1.5 border-r border-slate-200">
                      {isAdmin ? (
                        <input
                          type="text"
                          maxLength={160}
                          value={row.perkara}
                          onChange={(e) => handleChangeField(row.id, 'perkara', e.target.value)}
                          placeholder="cth: Yuran PIBG"
                          className="w-full h-9 px-2.5 text-xs sm:text-[13px] rounded-lg border border-transparent hover:border-slate-200 focus:border-amber-400 focus:bg-white focus:outline-none bg-transparent"
                        />
                      ) : (
                        <div className="px-2 py-1.5 text-slate-900 font-medium break-words">
                          {row.perkara || '-'}
                        </div>
                      )}
                    </td>
                    <td className="p-1.5 border-r border-slate-200">
                      {isAdmin ? (
                        <input
                          type="text"
                          maxLength={80}
                          value={row.muridBaharu}
                          onChange={(e) =>
                            handleChangeField(row.id, 'muridBaharu', e.target.value)
                          }
                          placeholder="cth: RM 0.00"
                          className="w-full h-9 px-2.5 text-xs sm:text-[13px] text-center font-mono rounded-lg border border-transparent hover:border-slate-200 focus:border-amber-400 focus:bg-white focus:outline-none bg-transparent"
                        />
                      ) : (
                        <div className="px-2 py-1.5 text-center font-mono text-slate-800 break-words">
                          {row.muridBaharu || '-'}
                        </div>
                      )}
                    </td>
                    <td className="p-1.5 border-r border-slate-200">
                      {isAdmin ? (
                        <input
                          type="text"
                          maxLength={80}
                          value={row.muridLama}
                          onChange={(e) =>
                            handleChangeField(row.id, 'muridLama', e.target.value)
                          }
                          placeholder="cth: RM 0.00"
                          className="w-full h-9 px-2.5 text-xs sm:text-[13px] text-center font-mono rounded-lg border border-transparent hover:border-slate-200 focus:border-amber-400 focus:bg-white focus:outline-none bg-transparent"
                        />
                      ) : (
                        <div className="px-2 py-1.5 text-center font-mono text-slate-800 break-words">
                          {row.muridLama || '-'}
                        </div>
                      )}
                    </td>
                    <td className="p-1.5">
                      {isAdmin ? (
                        <input
                          type="text"
                          maxLength={240}
                          value={row.catatan}
                          onChange={(e) => handleChangeField(row.id, 'catatan', e.target.value)}
                          placeholder="Catatan (pilihan)"
                          className="w-full h-9 px-2.5 text-xs sm:text-[13px] rounded-lg border border-transparent hover:border-slate-200 focus:border-amber-400 focus:bg-white focus:outline-none bg-transparent"
                        />
                      ) : (
                        <div className="px-2 py-1.5 text-slate-600 break-words">
                          {row.catatan || '-'}
                        </div>
                      )}
                    </td>
                    {isAdmin && (
                      <td className="p-1.5 text-center border-l border-slate-200 align-middle">
                        <button
                          type="button"
                          onClick={() => handleRemoveRow(row.id)}
                          title="Padam baris"
                          className="h-8 w-8 inline-flex items-center justify-center rounded-lg text-rose-700 hover:bg-rose-50 transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        {isAdmin && dirty && (
          <div className="px-5 py-2.5 bg-amber-50/80 border-t border-amber-200 flex items-center justify-between gap-2 text-xs text-amber-950">
            <span>Ada perubahan yang belum disimpan.</span>
            <button
              type="button"
              onClick={handleSave}
              disabled={saving}
              className="h-8 px-3 text-xs font-semibold text-white bg-[#0E5A36] hover:bg-[#0B4429] rounded-lg disabled:opacity-60"
            >
              {saving ? 'Menyimpan...' : 'Simpan Sekarang'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
