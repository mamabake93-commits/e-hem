import React from 'react';
import { CheckSquare, PencilLine, Save, X } from 'lucide-react';
import type { DutyScheduleRow } from '../types';
import {
  buildDefaultDutyTaskRows,
  fetchDutyTaskGuides,
  saveDutyTaskGuides,
} from '../lib/dataService';

interface DutyTaskColumnsProps {
  lang: 'bm' | 'en';
  canEdit: boolean;
  onToast: (msg: string, tone?: 'success' | 'error') => void;
}

const CARD_ACCENTS = [
  {
    header: 'bg-[#1E40AF]',
    border: 'border-blue-200',
    badge: 'text-blue-700',
    ring: 'focus:ring-blue-400/50 focus:border-blue-500',
  },
  {
    header: 'bg-[#5B21B6]',
    border: 'border-purple-200',
    badge: 'text-purple-700',
    ring: 'focus:ring-purple-400/50 focus:border-purple-500',
  },
  {
    header: 'bg-[#0E5A36]',
    border: 'border-emerald-200',
    badge: 'text-emerald-700',
    ring: 'focus:ring-emerald-400/50 focus:border-emerald-500',
  },
  {
    header: 'bg-[#B45309]',
    border: 'border-amber-200',
    badge: 'text-amber-700',
    ring: 'focus:ring-amber-400/50 focus:border-amber-500',
  },
] as const;

function normalizeTaskRows(source?: DutyScheduleRow[] | null): DutyScheduleRow[] {
  const defaults = buildDefaultDutyTaskRows();
  if (!source || source.length === 0) return defaults;
  return defaults.map((def) => {
    const found = source.find((r) => Number(r.minggu) === def.minggu);
    if (!found) return def;
    return {
      ...def,
      tarikh: found.tarikh || '',
      guru1: found.guru1 || '',
    };
  });
}

export const DutyTaskColumns: React.FC<DutyTaskColumnsProps> = ({
  lang,
  canEdit,
  onToast,
}) => {
  const isEn = lang === 'en';
  const [savedRows, setSavedRows] = React.useState<DutyScheduleRow[]>(() =>
    buildDefaultDutyTaskRows()
  );
  const [draftRows, setDraftRows] = React.useState<DutyScheduleRow[]>(() =>
    buildDefaultDutyTaskRows()
  );
  const [editing, setEditing] = React.useState(false);
  const [loading, setLoading] = React.useState(true);
  const [saving, setSaving] = React.useState(false);

  React.useEffect(() => {
    let active = true;
    void fetchDutyTaskGuides()
      .then((rec) => {
        if (!active) return;
        const normalized = normalizeTaskRows(rec?.rows);
        setSavedRows(normalized);
        setDraftRows(normalized);
      })
      .catch(() => {
        // Error handler surfaced internally
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleFieldChange = (
    num: number,
    field: 'tarikh' | 'guru1',
    value: string
  ) => {
    setDraftRows((prev) =>
      prev.map((row) => (row.minggu === num ? { ...row, [field]: value } : row))
    );
  };

  const handleCancel = () => {
    setDraftRows(savedRows);
    setEditing(false);
  };

  const handleSave = async () => {
    if (!canEdit) return;
    setSaving(true);
    try {
      const saved = await saveDutyTaskGuides(draftRows);
      const normalized = normalizeTaskRows(saved.rows);
      setSavedRows(normalized);
      setDraftRows(normalized);
      setEditing(false);
      onToast(
        isEn
          ? 'Duty teacher task lists (1–4) saved.'
          : 'Senarai Tugas Guru 1 hingga 4 berjaya disimpan.'
      );
    } catch (err) {
      onToast(
        err instanceof Error
          ? err.message
          : isEn
          ? 'Failed to save task lists.'
          : 'Gagal menyimpan senarai tugas guru.',
        'error'
      );
    } finally {
      setSaving(false);
    }
  };

  const activeRows = editing ? draftRows : savedRows;

  return (
    <section className="space-y-3 pt-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-lg bg-slate-900 text-white flex items-center justify-center shrink-0">
            <CheckSquare className="w-4 h-4" />
          </div>
          <div>
            <h2 className="text-base sm:text-lg font-bold text-slate-900 tracking-tight leading-tight">
              {isEn ? 'Teacher Duty Tasks (1–4)' : 'Tugas Guru Bertugas (1–4)'}
            </h2>
            <p className="text-xs text-slate-600">
              {isEn
                ? 'Editable task breakdown for Teacher 1 through Teacher 4.'
                : 'Senarai agihan tugas bagi Guru 1 hingga Guru 4 (boleh disunting).'}
            </p>
          </div>
        </div>

        {canEdit && (
          <div className="flex items-center gap-2">
            {editing ? (
              <>
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleCancel}
                  className="inline-flex items-center gap-1.5 h-8 px-3 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-300 rounded-xl transition-colors disabled:opacity-60"
                >
                  <X className="w-3.5 h-3.5 shrink-0" />
                  {isEn ? 'Cancel' : 'Batal'}
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void handleSave()}
                  className="inline-flex items-center gap-1.5 h-8 px-3.5 text-xs font-bold text-white bg-blue-700 hover:bg-blue-800 rounded-xl shadow-xs transition-colors disabled:opacity-60"
                >
                  <Save className="w-3.5 h-3.5 shrink-0" />
                  {saving
                    ? isEn
                      ? 'Saving...'
                      : 'Menyimpan...'
                    : isEn
                    ? 'Save Tasks'
                    : 'Simpan Tugas'}
                </button>
              </>
            ) : (
              <button
                type="button"
                disabled={loading}
                onClick={() => {
                  setDraftRows(savedRows);
                  setEditing(true);
                }}
                className="inline-flex items-center gap-1.5 h-8 px-3.5 text-xs font-semibold text-slate-900 bg-white hover:bg-slate-50 border border-slate-300 rounded-xl shadow-xs transition-colors disabled:opacity-60"
              >
                <PencilLine className="w-3.5 h-3.5 text-blue-700 shrink-0" />
                {isEn ? 'Edit Tasks' : 'Sunting'}
              </button>
            )}
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        {activeRows.map((row, idx) => {
          const accent = CARD_ACCENTS[idx] || CARD_ACCENTS[0];
          const lines = (row.guru1 || '')
            .split('\n')
            .map((l) => l.trim())
            .filter(Boolean);

          return (
            <div
              key={row.minggu}
              className={`bg-white rounded-2xl border-2 ${accent.border} shadow-xs overflow-hidden flex flex-col`}
            >
              <div className={`${accent.header} text-white px-3.5 py-2.5`}>
                <div className="text-xs font-bold tracking-wide uppercase">
                  {isEn ? `Teacher ${row.minggu} Tasks` : `Tugas Guru ${row.minggu}`}
                </div>
                {!editing && row.tarikh.trim() && (
                  <div className="text-[11px] text-white/90 font-medium mt-0.5 leading-snug">
                    {row.tarikh}
                  </div>
                )}
              </div>

              <div className="p-3.5 flex-1 flex flex-col">
                {editing ? (
                  <div className="space-y-2.5 flex-1 flex flex-col">
                    <input
                      type="text"
                      value={row.tarikh}
                      onChange={(e) => handleFieldChange(row.minggu, 'tarikh', e.target.value)}
                      maxLength={120}
                      placeholder={
                        isEn
                          ? 'Subtitle / Area (optional)'
                          : 'Tajuk / Kawasan (pilihan)'
                      }
                      className={`w-full h-8 px-2.5 text-xs bg-slate-50 border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 ${accent.ring}`}
                    />
                    <textarea
                      value={row.guru1}
                      onChange={(e) => handleFieldChange(row.minggu, 'guru1', e.target.value)}
                      maxLength={4000}
                      rows={8}
                      placeholder={
                        isEn
                          ? 'Enter one task per line...'
                          : 'Masukkan satu tugas bagi setiap baris...'
                      }
                      className={`w-full flex-1 min-h-[168px] p-2.5 text-xs leading-relaxed bg-slate-50 border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 resize-y focus:outline-none focus:ring-2 ${accent.ring}`}
                    />
                  </div>
                ) : loading ? (
                  <div className="py-6 text-center text-xs text-slate-400">
                    {isEn ? 'Loading...' : 'Memuatkan...'}
                  </div>
                ) : lines.length === 0 ? (
                  <div className="py-6 text-center text-xs text-slate-400 leading-relaxed">
                    {canEdit
                      ? isEn
                        ? 'No tasks listed yet. Click "Edit Tasks" to add.'
                        : 'Belum ada senarai tugas. Klik "Sunting" untuk menambah.'
                      : isEn
                      ? 'No tasks listed yet.'
                      : 'Belum ada senarai tugas.'}
                  </div>
                ) : (
                  <ol className="space-y-1.5 text-xs text-slate-800 leading-relaxed">
                    {lines.map((line, i) => (
                      <li key={i} className="flex items-start gap-2">
                        <span
                          className={`font-mono font-bold text-[11px] shrink-0 mt-0.5 tabular-nums ${accent.badge}`}
                        >
                          {i + 1}.
                        </span>
                        <span className="break-words">{line}</span>
                      </li>
                    ))}
                  </ol>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
};
