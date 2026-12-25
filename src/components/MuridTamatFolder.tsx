import React from 'react';
import {
  ArrowLeft,
  CheckSquare,
  GraduationCap,
  Pencil,
  Plus,
  Printer,
  Search,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import {
  DEFAULT_GRADUATION_RETURN_ITEMS,
  KELAS_LIST,
  SCHOOL_INFO,
  type GraduatedStudentRecord,
  type KelasName,
  type ReturnedItemCheck,
  type StudentRecord,
} from '../types';
import {
  createGraduatedStudent,
  deleteGraduatedStudent,
  updateGraduatedStudent,
} from '../lib/dataService';
import { SignaturePad } from './SignaturePad';

interface MuridTamatFolderProps {
  records: GraduatedStudentRecord[];
  activeStudents: StudentRecord[];
  isAdmin: boolean;
  canEdit: boolean;
  lang?: 'bm' | 'en';
  onBack: () => void;
  onRefresh: () => Promise<void>;
  onToast: (msg: string, tone?: 'success' | 'error') => void;
}

interface GraduatedFormState {
  id?: string;
  nama: string;
  kelasTerakhir: KelasName;
  tahunTamat: number;
  returnedItems: ReturnedItemCheck[];
  signatureDataUrl: string;
  namaWaris: string;
  tarikhPengesahan: string;
  catatan: string;
}

function makeDefaultItems(): ReturnedItemCheck[] {
  return DEFAULT_GRADUATION_RETURN_ITEMS.map((label, idx) => ({
    id: `def_${idx + 1}`,
    label,
    returned: false,
  }));
}

function makeEmptyForm(): GraduatedFormState {
  return {
    nama: '',
    kelasTerakhir: 'Saujana 6',
    tahunTamat: 2027,
    returnedItems: makeDefaultItems(),
    signatureDataUrl: '',
    namaWaris: '',
    tarikhPengesahan: new Date().toISOString().slice(0, 10),
    catatan: '',
  };
}

function formatDisplayDate(iso: string): string {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return '-';
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
}

export const MuridTamatFolder: React.FC<MuridTamatFolderProps> = ({
  records,
  activeStudents,
  isAdmin,
  canEdit,
  lang = 'bm',
  onBack,
  onRefresh,
  onToast,
}) => {
  const isEn = lang === 'en';
  const [searchTerm, setSearchTerm] = React.useState('');
  const [filterYear, setFilterYear] = React.useState<string>('Semua');
  const [modalOpen, setModalOpen] = React.useState(false);
  const [form, setForm] = React.useState<GraduatedFormState>(makeEmptyForm);
  const [newItemLabel, setNewItemLabel] = React.useState('');
  const [saving, setSaving] = React.useState(false);
  const [togglingKey, setTogglingKey] = React.useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = React.useState<string | null>(null);
  const [deletingId, setDeletingId] = React.useState<string | null>(null);

  const availableYears = React.useMemo(() => {
    const years = new Set<number>(records.map((r) => r.tahunTamat));
    return Array.from(years).sort((a, b) => b - a);
  }, [records]);

  const filtered = React.useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return records.filter((r) => {
      if (filterYear !== 'Semua' && String(r.tahunTamat) !== filterYear) return false;
      if (!q) return true;
      return (
        r.nama.toLowerCase().includes(q) ||
        r.kelasTerakhir.toLowerCase().includes(q) ||
        r.namaWaris.toLowerCase().includes(q) ||
        r.catatan.toLowerCase().includes(q) ||
        r.returnedItems.some((item) => item.label.toLowerCase().includes(q))
      );
    });
  }, [records, searchTerm, filterYear]);

  const totalReturnedStats = React.useMemo(() => {
    let checked = 0;
    let total = 0;
    let signed = 0;
    for (const r of filtered) {
      total += r.returnedItems.length;
      checked += r.returnedItems.filter((i) => i.returned).length;
      if (r.signatureDataUrl) signed += 1;
    }
    return { checked, total, signed };
  }, [filtered]);

  const openAddModal = () => {
    setForm(makeEmptyForm());
    setNewItemLabel('');
    setModalOpen(true);
  };

  const openEditModal = (rec: GraduatedStudentRecord) => {
    setForm({
      id: rec.id,
      nama: rec.nama,
      kelasTerakhir: rec.kelasTerakhir,
      tahunTamat: rec.tahunTamat,
      returnedItems: rec.returnedItems.length
        ? rec.returnedItems.map((it) => ({ ...it }))
        : makeDefaultItems(),
      signatureDataUrl: rec.signatureDataUrl || '',
      namaWaris: rec.namaWaris || '',
      tarikhPengesahan: rec.tarikhPengesahan || '',
      catatan: rec.catatan || '',
    });
    setNewItemLabel('');
    setModalOpen(true);
  };

  const handleQuickPickStudent = (studentId: string) => {
    const found = activeStudents.find((s) => s.id === studentId);
    if (!found) return;
    setForm((prev) => ({
      ...prev,
      nama: found.nama,
      kelasTerakhir: found.kelas,
    }));
  };

  const handleAddChecklistItem = () => {
    const label = newItemLabel.trim();
    if (!label) return;
    if (form.returnedItems.length >= 20) {
      onToast('Maksimum 20 senarai dokumen/barangan dibenarkan.', 'error');
      return;
    }
    setForm((prev) => ({
      ...prev,
      returnedItems: [
        ...prev.returnedItems,
        {
          id: `custom_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
          label: label.slice(0, 160),
          returned: true,
        },
      ],
    }));
    setNewItemLabel('');
  };

  const handleToggleFormItem = (itemId: string) => {
    setForm((prev) => ({
      ...prev,
      returnedItems: prev.returnedItems.map((it) =>
        it.id === itemId ? { ...it, returned: !it.returned } : it
      ),
    }));
  };

  const handleRemoveFormItem = (itemId: string) => {
    setForm((prev) => ({
      ...prev,
      returnedItems: prev.returnedItems.filter((it) => it.id !== itemId),
    }));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit) return;
    const cleanName = form.nama.trim();
    if (cleanName.length < 2) {
      onToast('Sila masukkan nama murid sekurang-kurangnya 2 aksara.', 'error');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        nama: cleanName.toUpperCase(),
        kelasTerakhir: form.kelasTerakhir,
        tahunTamat: Number(form.tahunTamat) || 2027,
        returnedItems: form.returnedItems,
        signatureDataUrl: form.signatureDataUrl,
        namaWaris: form.namaWaris.trim(),
        tarikhPengesahan: form.tarikhPengesahan,
        catatan: form.catatan.trim(),
      };

      if (form.id) {
        await updateGraduatedStudent(form.id, payload);
        onToast('Rekod murid tamat persekolahan berjaya dikemas kini.');
      } else {
        const newId = await createGraduatedStudent(payload);
        setForm((prev) => ({ ...prev, id: newId, nama: payload.nama }));
        onToast('Rekod murid tamat persekolahan berjaya ditambah.');
      }
      await onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal menyimpan rekod.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleInlineToggleItem = async (
    rec: GraduatedStudentRecord,
    itemId: string
  ) => {
    if (!canEdit) return;
    const key = `${rec.id}_${itemId}`;
    setTogglingKey(key);
    try {
      const nextItems = rec.returnedItems.map((it) =>
        it.id === itemId ? { ...it, returned: !it.returned } : it
      );
      await updateGraduatedStudent(rec.id, {
        nama: rec.nama,
        kelasTerakhir: rec.kelasTerakhir,
        tahunTamat: rec.tahunTamat,
        returnedItems: nextItems,
        signatureDataUrl: rec.signatureDataUrl,
        namaWaris: rec.namaWaris,
        tarikhPengesahan: rec.tarikhPengesahan,
        catatan: rec.catatan,
      });
      await onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal mengemas kini semakan.', 'error');
    } finally {
      setTogglingKey(null);
    }
  };

  const handleDelete = async (id: string) => {
    if (!isAdmin) return;
    setDeletingId(id);
    try {
      await deleteGraduatedStudent(id);
      setConfirmDeleteId(null);
      onToast('Rekod murid tamat persekolahan telah dibuang.');
      await onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal memadam rekod.', 'error');
    } finally {
      setDeletingId(null);
    }
  };

  const targetDelete = confirmDeleteId
    ? records.find((r) => r.id === confirmDeleteId)
    : undefined;

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 print:hidden">
        <button
          type="button"
          onClick={onBack}
          className="h-9 self-start inline-flex items-center gap-1.5 px-3 text-xs font-semibold text-teal-900 bg-teal-50 border border-teal-200 hover:bg-teal-100 rounded-xl transition-colors whitespace-nowrap shrink-0"
        >
          <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
          {isEn ? 'All Folders' : 'Semua Folder'}
        </button>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => window.print()}
            className="h-9 inline-flex items-center justify-center gap-1.5 px-3 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-xl shadow-xs transition-colors whitespace-nowrap shrink-0"
          >
            <Printer className="w-3.5 h-3.5 text-slate-600 shrink-0" />
            {isEn ? 'Print A4' : 'Cetak A4'}
          </button>
          {canEdit && (
            <button
              type="button"
              onClick={openAddModal}
              className="h-9 inline-flex items-center justify-center gap-1.5 px-3.5 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-xl shadow-sm transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5 shrink-0" />
              {isEn ? 'Add Data' : 'Tambah Data'}
            </button>
          )}
        </div>
      </div>

      {/* Print-only Official Letterhead */}
      <div className="hidden print:block text-center border-b-2 border-slate-800 pb-3 mb-3">
        <p className="text-[11px] font-bold uppercase tracking-wide text-slate-800">
          {SCHOOL_INFO.program} · {SCHOOL_INFO.nama}
        </p>
        <p className="text-[10px] text-slate-600">{SCHOOL_INFO.alamat}</p>
        <h3 className="text-sm font-bold uppercase mt-2 text-slate-900">
          REKOD MURID TAMAT PERSEKOLAHAN &amp; PEMULANGAN DOKUMEN / BARANGAN MURID
          {filterYear !== 'Semua' ? ` (TAHUN ${filterYear})` : ''}
        </h3>
      </div>

      {/* Filter & Summary Card */}
      <div className="apple-card rounded-3xl overflow-hidden print:border-0 print:shadow-none print:rounded-none">
        <div className="h-1.5 bg-gradient-to-r from-teal-700 via-emerald-500 to-teal-400 print:hidden" />

        <div className="p-4 sm:p-5 space-y-4 print:hidden">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-teal-100 text-teal-800 flex items-center justify-center shrink-0">
                <GraduationCap className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900 leading-tight">
                  {isEn ? 'Graduated Students' : 'Folder Murid Tamat Persekolahan'}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                  {filtered.length} murid · {totalReturnedStats.checked}/{totalReturnedStats.total}{' '}
                  dokumen/barangan ditanda · {totalReturnedStats.signed} disahkan waris
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative flex-1 min-w-[190px] sm:flex-initial sm:w-64">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Cari nama murid, waris, barang..."
                  className="w-full h-9 pl-9 pr-3 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-500"
                />
              </div>
              <select
                value={filterYear}
                onChange={(e) => setFilterYear(e.target.value)}
                aria-label="Tapis tahun tamat"
                className="h-9 px-3 text-xs font-semibold text-slate-700 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-500"
              >
                <option value="Semua">Semua Tahun</option>
                {availableYears.map((yr) => (
                  <option key={yr} value={String(yr)}>
                    Tahun {yr}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {!canEdit && (
            <div className="px-3.5 py-2 rounded-xl bg-teal-50/80 border border-teal-200 text-xs text-teal-900">
              <strong>Mod Lihat Sahaja:</strong> Hanya Guru/Editor atau Pentadbir (Owner) boleh menambah, menanda pemulangan atau mengemas kini pengesahan waris.
            </div>
          )}
        </div>

        {/* Table */}
        <div className="overflow-x-auto border-t border-slate-200/80 print:border-t-0">
          <table className="w-full min-w-[820px] border-collapse text-left text-xs print:min-w-0">
            <thead>
              <tr className="bg-slate-50/90 text-slate-700 border-b border-slate-200 print:bg-slate-100">
                <th className="py-2.5 px-2.5 text-center font-bold w-[5%] border-r border-slate-200/70">
                  Bil
                </th>
                <th className="py-2.5 px-3 font-bold w-[22%] border-r border-slate-200/70">
                  Senarai Nama Murid
                </th>
                <th className="py-2.5 px-3 font-bold w-[28%] border-r border-slate-200/70">
                  Pemulangan Dokumen / Barangan Murid
                </th>
                <th className="py-2.5 px-3 font-bold w-[22%] border-r border-slate-200/70">
                  Pengesahan Waris
                </th>
                <th className="py-2.5 px-3 font-bold w-[14%] border-r border-slate-200/70 print:border-r-0">
                  Catatan
                </th>
                <th className="py-2.5 px-2.5 text-center font-bold w-[9%] print:hidden">
                  Tindakan
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/80 bg-white">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-12 px-4 text-center text-slate-500">
                    <GraduationCap className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                    <p className="font-semibold text-slate-700">
                      Tiada rekod murid tamat persekolahan lagi.
                    </p>
                    {canEdit && (
                      <p className="text-xs text-slate-500 mt-1">
                        Tekan butang <strong>Tambah Data</strong> untuk mula merekod senarai nama, pemulangan dokumen/barangan dan pengesahan waris.
                      </p>
                    )}
                  </td>
                </tr>
              ) : (
                filtered.map((rec, index) => {
                  const returnedCount = rec.returnedItems.filter((i) => i.returned).length;
                  const totalCount = rec.returnedItems.length;
                  return (
                    <tr
                      key={rec.id}
                      className="align-top hover:bg-teal-50/25 transition-colors break-inside-avoid"
                    >
                      <td className="py-3 px-2.5 text-center font-mono font-semibold text-slate-600 border-r border-slate-200/70 tabular-nums">
                        {index + 1}
                      </td>

                      <td className="py-3 px-3 border-r border-slate-200/70">
                        <p className="font-bold text-slate-900 leading-snug">{rec.nama}</p>
                        <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-600">
                          <span className="font-medium text-teal-800">{rec.kelasTerakhir}</span>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">Tamat {rec.tahunTamat}</span>
                        </div>
                      </td>

                      <td className="py-3 px-3 border-r border-slate-200/70">
                        {totalCount === 0 ? (
                          <span className="text-slate-400 italic">Tiada senarai barang</span>
                        ) : (
                          <div className="space-y-1.5">
                            <div className="space-y-1">
                              {rec.returnedItems.map((item) => {
                                const busy = togglingKey === `${rec.id}_${item.id}`;
                                return (
                                  <button
                                    key={item.id}
                                    type="button"
                                    disabled={!canEdit || busy}
                                    onClick={() => handleInlineToggleItem(rec, item.id)}
                                    className={`w-full flex items-start gap-2 text-left rounded-lg px-1.5 py-0.5 transition-colors ${
                                      canEdit
                                        ? 'hover:bg-teal-50 cursor-pointer'
                                        : 'cursor-default'
                                    } ${busy ? 'opacity-50' : ''}`}
                                  >
                                    {item.returned ? (
                                      <CheckSquare className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                                    ) : (
                                      <Square className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                                    )}
                                    <span
                                      className={`leading-snug ${
                                        item.returned
                                          ? 'text-slate-900 font-medium'
                                          : 'text-slate-500'
                                      }`}
                                    >
                                      {item.label}
                                    </span>
                                  </button>
                                );
                              })}
                            </div>
                            <p className="text-[10px] font-semibold text-teal-800 pt-0.5 pl-1.5 tabular-nums">
                              Diterima: {returnedCount} / {totalCount}
                            </p>
                          </div>
                        )}
                      </td>

                      <td className="py-3 px-3 border-r border-slate-200/70">
                        <div className="space-y-1.5">
                          <div className="h-[58px] w-full max-w-[170px] rounded-lg border border-slate-200 bg-slate-50/70 flex items-center justify-center overflow-hidden">
                            {rec.signatureDataUrl ? (
                              <img
                                src={rec.signatureDataUrl}
                                alt={`Tandatangan waris ${rec.namaWaris || rec.nama}`}
                                className="max-h-full max-w-full object-contain p-1"
                              />
                            ) : (
                              <span className="text-[10px] text-slate-400 italic">
                                Belum bertandatangan
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] leading-snug">
                            <p className="font-semibold text-slate-800">
                              <span className="font-normal text-slate-500">Waris: </span>
                              {rec.namaWaris || '-'}
                            </p>
                            <p className="text-slate-600 tabular-nums">
                              <span className="text-slate-500">Tarikh: </span>
                              {formatDisplayDate(rec.tarikhPengesahan)}
                            </p>
                          </div>
                        </div>
                      </td>

                      <td className="py-3 px-3 text-slate-700 whitespace-pre-wrap leading-snug border-r border-slate-200/70 print:border-r-0">
                        {rec.catatan || <span className="text-slate-400">-</span>}
                      </td>

                      <td className="py-3 px-2 text-center print:hidden">
                        <div className="flex items-center justify-center gap-1">
                          {canEdit && (
                            <button
                              type="button"
                              onClick={() => openEditModal(rec)}
                              title="Sunting rekod"
                              className="h-8 w-8 inline-flex items-center justify-center rounded-lg text-teal-700 bg-teal-50 hover:bg-teal-100 border border-teal-200/70 transition-colors"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                          )}
                          {isAdmin && (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(rec.id)}
                              title="Buang rekod"
                              className="h-8 w-8 inline-flex items-center justify-center rounded-lg text-red-700 bg-red-50 hover:bg-red-100 border border-red-200/70 transition-colors"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add / Edit Modal — stays OPEN after Simpan / Kemaskini */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 print:hidden">
          <div className="bg-white rounded-3xl border border-slate-200 shadow-2xl w-full max-w-2xl max-h-[92vh] flex flex-col overflow-hidden">
            <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-slate-200 bg-gradient-to-r from-teal-50 to-emerald-50/60">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-teal-700 text-white flex items-center justify-center shrink-0">
                  <GraduationCap className="w-4.5 h-4.5" />
                </div>
                <div>
                  <h3 className="text-sm sm:text-base font-bold text-slate-900">
                    {form.id
                      ? 'Kemaskini Rekod Murid Tamat'
                      : 'Tambah Murid Tamat Persekolahan'}
                  </h3>
                  <p className="text-[11px] text-slate-600">
                    Rekod pemulangan dokumen/barangan &amp; pengesahan tandatangan waris
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="w-8 h-8 inline-flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-200/70 hover:text-slate-800 transition-colors"
                aria-label="Tutup"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSave} className="overflow-y-auto p-5 space-y-5 flex-1">
              {/* Quick pick from active students (only when adding new) */}
              {!form.id && activeStudents.length > 0 && (
                <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200">
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1.5">
                    Pilih pantas daripada Data Murid aktif (pilihan)
                  </label>
                  <select
                    defaultValue=""
                    onChange={(e) => {
                      if (e.target.value) handleQuickPickStudent(e.target.value);
                    }}
                    className="w-full h-9 px-3 text-xs bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-500"
                  >
                    <option value="">-- Pilih nama murid atau taip sendiri di bawah --</option>
                    {activeStudents.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.nama} ({s.kelas})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* Student Details */}
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                <div className="sm:col-span-6">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Nama Murid <span className="text-red-600">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={140}
                    value={form.nama}
                    onChange={(e) => setForm((prev) => ({ ...prev, nama: e.target.value }))}
                    placeholder="Contoh: AHMAD BIN ALI"
                    className="w-full h-10 px-3 text-xs uppercase bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-600"
                  />
                </div>
                <div className="sm:col-span-3">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Kelas Terakhir
                  </label>
                  <select
                    value={form.kelasTerakhir}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        kelasTerakhir: e.target.value as KelasName,
                      }))
                    }
                    className="w-full h-10 px-2.5 text-xs bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-600"
                  >
                    {KELAS_LIST.map((k) => (
                      <option key={k} value={k}>
                        {k}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="sm:col-span-3">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Tahun Tamat
                  </label>
                  <input
                    type="number"
                    min={2020}
                    max={2040}
                    value={form.tahunTamat}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        tahunTamat: Number(e.target.value) || 2027,
                      }))
                    }
                    className="w-full h-10 px-3 text-xs font-mono bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-600"
                  />
                </div>
              </div>

              {/* Returned Documents / Items Checklist */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-slate-800">
                    Pemulangan Dokumen / Barangan Murid
                  </label>
                  <span className="text-[11px] font-semibold text-teal-800 tabular-nums">
                    {form.returnedItems.filter((i) => i.returned).length} /{' '}
                    {form.returnedItems.length} diterima
                  </span>
                </div>

                <div className="space-y-1.5 rounded-2xl border border-slate-200 bg-slate-50/60 p-3">
                  {form.returnedItems.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between gap-2 bg-white border border-slate-200/80 rounded-xl px-2.5 py-1.5"
                    >
                      <button
                        type="button"
                        onClick={() => handleToggleFormItem(item.id)}
                        className="flex items-center gap-2 text-left flex-1 min-w-0"
                      >
                        {item.returned ? (
                          <CheckSquare className="w-4 h-4 text-emerald-600 shrink-0" />
                        ) : (
                          <Square className="w-4 h-4 text-slate-400 shrink-0" />
                        )}
                        <span
                          className={`text-xs truncate ${
                            item.returned ? 'font-semibold text-slate-900' : 'text-slate-600'
                          }`}
                        >
                          {item.label}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRemoveFormItem(item.id)}
                        className="p-1 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors shrink-0"
                        title="Buang item"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}

                  <div className="flex items-center gap-1.5 pt-1.5">
                    <input
                      type="text"
                      maxLength={160}
                      value={newItemLabel}
                      onChange={(e) => setNewItemLabel(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddChecklistItem();
                        }
                      }}
                      placeholder="Tambah dokumen / barangan lain..."
                      className="flex-1 h-9 px-3 text-xs bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-600"
                    />
                    <button
                      type="button"
                      onClick={handleAddChecklistItem}
                      className="h-9 px-3 inline-flex items-center gap-1 text-xs font-semibold text-teal-800 bg-teal-100 hover:bg-teal-200 rounded-xl transition-colors whitespace-nowrap shrink-0"
                    >
                      <Plus className="w-3.5 h-3.5 shrink-0" />
                      Tambah
                    </button>
                  </div>
                </div>
              </div>

              {/* Pengesahan Waris */}
              <div className="space-y-3 rounded-2xl border border-teal-200/80 bg-teal-50/40 p-3.5">
                <p className="text-xs font-bold text-teal-950">Pengesahan Waris</p>

                <SignaturePad
                  value={form.signatureDataUrl}
                  onChange={(url) =>
                    setForm((prev) => ({ ...prev, signatureDataUrl: url }))
                  }
                />

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Nama Waris
                    </label>
                    <input
                      type="text"
                      maxLength={140}
                      value={form.namaWaris}
                      onChange={(e) =>
                        setForm((prev) => ({ ...prev, namaWaris: e.target.value }))
                      }
                      placeholder="Nama penuh ibu / bapa / penjaga"
                      className="w-full h-10 px-3 text-xs bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-600"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Tarikh
                    </label>
                    <input
                      type="date"
                      value={form.tarikhPengesahan}
                      onChange={(e) =>
                        setForm((prev) => ({
                          ...prev,
                          tarikhPengesahan: e.target.value,
                        }))
                      }
                      className="w-full h-10 px-3 text-xs bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-600"
                    />
                  </div>
                </div>
              </div>

              {/* Catatan */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Catatan
                </label>
                <textarea
                  rows={2}
                  maxLength={600}
                  value={form.catatan}
                  onChange={(e) => setForm((prev) => ({ ...prev, catatan: e.target.value }))}
                  placeholder="Sebarang nota tambahan (contoh: dokumen diambil wakil, baki barang belum dipulangkan...)"
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-600 resize-y"
                />
              </div>

              {/* Actions */}
              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="h-9 px-3.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-xl transition-colors"
                >
                  Tutup
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="h-9 px-4 inline-flex items-center justify-center gap-1.5 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-xl shadow-sm transition-colors disabled:opacity-60"
                >
                  {saving
                    ? 'Menyimpan...'
                    : form.id
                    ? 'Kemaskini'
                    : 'Simpan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {targetDelete && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4 print:hidden">
          <div className="bg-white rounded-3xl border border-slate-200 shadow-2xl max-w-md w-full p-6">
            <h3 className="text-base font-bold text-slate-900">
              Buang rekod murid tamat ini?
            </h3>
            <div className="mt-2.5 px-3 py-2 rounded-xl bg-red-50 border border-red-100 text-sm font-bold text-red-900">
              {targetDelete.nama}{' '}
              <span className="font-normal text-red-700">
                ({targetDelete.kelasTerakhir} · {targetDelete.tahunTamat})
              </span>
            </div>
            <p className="text-xs text-slate-600 mt-2.5 leading-relaxed">
              Rekod pemulangan dokumen/barangan dan pengesahan waris bagi murid ini akan dipadamkan secara kekal.
            </p>
            <div className="flex items-center justify-end gap-1.5 mt-5">
              <button
                type="button"
                disabled={Boolean(deletingId)}
                onClick={() => setConfirmDeleteId(null)}
                className="h-9 px-3 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-xl disabled:opacity-60"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={Boolean(deletingId)}
                onClick={() => handleDelete(targetDelete.id)}
                className="h-9 inline-flex items-center gap-1.5 px-3 text-xs font-semibold text-white bg-red-700 hover:bg-red-800 rounded-xl disabled:opacity-60"
              >
                <Trash2 className="w-3.5 h-3.5 shrink-0" />
                {deletingId ? 'Membuang...' : 'Buang Rekod'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
