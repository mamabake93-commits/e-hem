import React from 'react';
import {
  FileSpreadsheet,
  Pencil,
  Plus,
  Search,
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
import {
  bulkImportStudents,
  createStudent,
  deleteStudent,
  fetchStudentPrivateInfo,
  saveStudentPrivateInfo,
  updateStudent,
} from '../lib/dataService';
import { exportStudentsExcel, parseStudentsExcelFile } from '../lib/exportExcel';
import { DieCutIconSticker } from './DieCutSticker';

interface StudentsViewProps {
  students: StudentRecord[];
  isAdmin: boolean;
  canEdit: boolean;
  onRefresh: () => Promise<void>;
  onToast: (msg: string, tone?: 'success' | 'error') => void;
}

interface StudentFormState {
  id?: string;
  nama: string;
  kelas: KelasName;
  jantina: 'L' | 'P';
  kategoriOku: string;
  statusAktif: boolean;
  noKp: string;
  noOku: string;
  namaWaris: string;
  noTelWaris: string;
  catatanKesihatan: string;
}

const EMPTY_FORM: StudentFormState = {
  nama: '',
  kelas: 'Saujana 1',
  jantina: 'L',
  kategoriOku: 'Masalah Pembelajaran',
  statusAktif: true,
  noKp: '',
  noOku: '',
  namaWaris: '',
  noTelWaris: '',
  catatanKesihatan: '',
};

export const StudentsView: React.FC<StudentsViewProps> = ({
  students,
  isAdmin,
  canEdit,
  onRefresh,
  onToast,
}) => {
  const [filterKelas, setFilterKelas] = React.useState<'Semua' | KelasName>('Semua');
  const [searchTerm, setSearchTerm] = React.useState('');
  const [modalOpen, setModalOpen] = React.useState(false);
  const [form, setForm] = React.useState<StudentFormState>(EMPTY_FORM);
  const [loadingPrivate, setLoadingPrivate] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [importing, setImporting] = React.useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = React.useState<string | null>(null);
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);

  const filtered = React.useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return students.filter((s) => {
      if (filterKelas !== 'Semua' && s.kelas !== filterKelas) return false;
      if (!q) return true;
      return (
        s.nama.toLowerCase().includes(q) ||
        s.kelas.toLowerCase().includes(q) ||
        (s.kategoriOku || '').toLowerCase().includes(q)
      );
    });
  }, [students, filterKelas, searchTerm]);

  const classCounts = React.useMemo(() => {
    const counts: Record<string, number> = { Semua: students.length };
    for (const k of KELAS_LIST) {
      counts[k] = students.filter((s) => s.kelas === k).length;
    }
    return counts;
  }, [students]);

  const openAddModal = () => {
    if (!isAdmin) return;
    setForm({
      ...EMPTY_FORM,
      kelas: filterKelas === 'Semua' ? 'Saujana 1' : filterKelas,
    });
    setModalOpen(true);
  };

  const openEditModal = async (stu: StudentRecord) => {
    if (!isAdmin) return;
    setForm({
      id: stu.id,
      nama: stu.nama,
      kelas: stu.kelas,
      jantina: stu.jantina,
      kategoriOku: stu.kategoriOku || '',
      statusAktif: stu.statusAktif,
      noKp: '',
      noOku: '',
      namaWaris: '',
      noTelWaris: '',
      catatanKesihatan: '',
    });
    setModalOpen(true);
    setLoadingPrivate(true);
    try {
      const priv = await fetchStudentPrivateInfo(stu.id);
      if (priv) {
        setForm((prev) => ({
          ...prev,
          noKp: priv.noKp || '',
          noOku: priv.noOku || '',
          namaWaris: priv.namaWaris || '',
          noTelWaris: priv.noTelWaris || '',
          catatanKesihatan: priv.catatanKesihatan || '',
        }));
      }
    } catch {
      // Ignore if private info inaccessible/missing
    } finally {
      setLoadingPrivate(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin) {
      onToast('Hanya pemilik (Owner) yang boleh meminda atau menyunting pangkalan data murid.', 'error');
      return;
    }
    if (form.nama.trim().length < 2) {
      onToast('Sila masukkan nama murid sekurang-kurangnya 2 aksara.', 'error');
      return;
    }
    setSaving(true);
    try {
      const hasPrivate =
        form.noKp || form.noOku || form.namaWaris || form.noTelWaris || form.catatanKesihatan;
      if (form.id) {
        await updateStudent(form.id, {
          nama: form.nama.toUpperCase(),
          kelas: form.kelas,
          jantina: form.jantina,
          kategoriOku: form.kategoriOku,
          statusAktif: form.statusAktif,
        });
        if (hasPrivate) {
          await saveStudentPrivateInfo(form.id, {
            noKp: form.noKp,
            noOku: form.noOku,
            namaWaris: form.namaWaris,
            noTelWaris: form.noTelWaris,
            catatanKesihatan: form.catatanKesihatan,
          });
        }
        onToast('Maklumat murid berjaya dikemaskini.');
      } else {
        await createStudent({
          nama: form.nama.toUpperCase(),
          kelas: form.kelas,
          jantina: form.jantina,
          kategoriOku: form.kategoriOku,
          statusAktif: form.statusAktif,
          privateInfo: hasPrivate
            ? {
                noKp: form.noKp,
                noOku: form.noOku,
                namaWaris: form.namaWaris,
                noTelWaris: form.noTelWaris,
                catatanKesihatan: form.catatanKesihatan,
              }
            : undefined,
        });
        onToast('Murid baharu berjaya ditambah.');
      }
      setModalOpen(false);
      await onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal menyimpan maklumat murid.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!isAdmin) {
      onToast('Hanya pemilik (Owner) yang boleh memadam rekod murid.', 'error');
      return;
    }
    try {
      await deleteStudent(id);
      setConfirmDeleteId(null);
      onToast('Rekod murid telah dipadam.');
      await onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal memadam rekod murid.', 'error');
    }
  };

  const handleFileImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImporting(true);
    try {
      const parsed = await parseStudentsExcelFile(file);
      if (parsed.length === 0) {
        onToast(
          'Tiada rekod sah ditemui. Pastikan fail mempunyai lajur "Nama Murid", "Kelas", dan "Jantina".',
          'error'
        );
        return;
      }
      const added = await bulkImportStudents(
        parsed.map((r) => ({ ...r, nama: r.nama.toUpperCase() }))
      );
      onToast(`${added} rekod murid berjaya diimport daripada Excel.`);
      await onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal mengimport fail Excel.', 'error');
    } finally {
      setImporting(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <DieCutIconSticker variant="gold" icon="students" size="sm" tilt={-2} />
          <div>
            <h2 className="text-xl sm:text-2xl font-bold text-[#92400E] tracking-tight">
              Pangkalan Data Murid
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
              Senarai murid PPKI bagi kelas Saujana 1 hingga Saujana 6
              <span className="mx-2 text-slate-300" aria-hidden="true">·</span>
              <span className="tabular-nums font-semibold text-[#92400E]">{students.length} murid berdaftar</span>
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isAdmin && (
            <>
              <input
                ref={fileInputRef}
                type="file"
                accept=".xlsx,.xls,.csv"
                className="hidden"
                onChange={handleFileImport}
              />
              <button
                type="button"
                disabled={importing}
                onClick={() => fileInputRef.current?.click()}
                className="min-h-[42px] inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium text-slate-700 bg-white/90 border border-slate-200 hover:bg-amber-50/70 hover:border-amber-200 rounded-xl shadow-xs transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
              >
                <Upload className="w-4 h-4 text-[#B45309]" />
                {importing ? 'Mengimport...' : 'Import Excel'}
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() => exportStudentsExcel(students)}
            className="min-h-[42px] inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium text-slate-700 bg-white/90 border border-slate-200 hover:bg-amber-50/70 hover:border-amber-200 rounded-xl shadow-xs transition-colors whitespace-nowrap shrink-0"
          >
            <FileSpreadsheet className="w-4 h-4 text-emerald-700" />
            Eksport Excel
          </button>
          {isAdmin && (
            <button
              type="button"
              onClick={openAddModal}
              className="min-h-[42px] inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-[#B45309] hover:bg-amber-800 rounded-xl shadow-sm transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              Tambah Murid
            </button>
          )}
        </div>
      </div>

      {!isAdmin && (
        <div className="px-4 py-2.5 rounded-2xl bg-amber-50/90 border border-amber-200/80 text-xs text-amber-900">
          <strong>Mod Lihat Sahaja:</strong> Hanya pemilik (Owner) yang mempunyai hak untuk menambah, meminda, menyunting, mengimport atau memadam rekod Pangkalan Data Murid.
        </div>
      )}

      {/* Filters & Search */}
      <div className="apple-card rounded-3xl overflow-hidden">
        <div className="h-1.5 bg-gradient-to-r from-[#B45309] via-amber-500 to-yellow-400" />
        <div className="p-4 sm:p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1 p-1 bg-amber-950/6 rounded-2xl">
            {(['Semua', ...KELAS_LIST] as const).map((k) => {
              const active = filterKelas === k;
              return (
                <button
                  key={k}
                  type="button"
                  onClick={() => setFilterKelas(k)}
                  className={`min-h-[38px] px-3.5 py-1.5 text-xs font-semibold rounded-xl transition-all whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-[#B45309] text-white shadow-sm'
                      : 'text-slate-600 hover:text-[#92400E] hover:bg-white/70'
                  }`}
                >
                  {k} ({classCounts[k] ?? 0})
                </button>
              );
            })}
          </div>

          <div className="relative w-full lg:w-72">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Cari nama atau kategori OKU..."
              className="w-full min-h-[42px] pl-10 pr-3.5 py-2 text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#B45309]"
            />
          </div>
        </div>

        {/* Table */}
        <div className="overflow-x-auto border border-slate-200/80 rounded-2xl bg-white/80">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-xs text-slate-600 border-b border-slate-200">
              <tr>
                <th className="py-2.5 px-3 text-left font-semibold w-12">Bil</th>
                <th className="py-2.5 px-3 text-left font-semibold">Nama Murid</th>
                <th className="py-2.5 px-3 text-left font-semibold w-32">Kelas</th>
                <th className="py-2.5 px-3 text-center font-semibold w-24">Jantina</th>
                <th className="py-2.5 px-3 text-left font-semibold w-48">Kategori OKU</th>
                <th className="py-2.5 px-3 text-left font-semibold w-28">Status</th>
                {isAdmin && <th className="py-2.5 px-3 text-right font-semibold w-28">Tindakan</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={isAdmin ? 7 : 6} className="py-10 text-center text-slate-500 text-sm">
                    Tiada rekod murid sepadan dengan carian semasa.
                  </td>
                </tr>
              ) : (
                filtered.map((stu, idx) => (
                  <tr key={stu.id} className="hover:bg-slate-50">
                    <td className="py-2.5 px-3 font-mono tabular-nums text-slate-500">
                      {idx + 1}
                    </td>
                    <td className="py-2.5 px-3 font-medium text-slate-900">{stu.nama}</td>
                    <td className="py-2.5 px-3 text-slate-700">{stu.kelas}</td>
                    <td className="py-2.5 px-3 text-center text-slate-700">
                      {stu.jantina === 'L' ? 'Lelaki' : 'Perempuan'}
                    </td>
                    <td className="py-2.5 px-3 text-slate-600">{stu.kategoriOku || '-'}</td>
                    <td className="py-2.5 px-3 text-slate-700">
                      {stu.statusAktif ? (
                        <span className="text-emerald-700 font-medium">Aktif</span>
                      ) : (
                        <span className="text-slate-400">Tidak Aktif</span>
                      )}
                    </td>
                    {isAdmin && (
                      <td className="py-2.5 px-3 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEditModal(stu)}
                            className="p-2 text-slate-600 hover:text-[#92400E] hover:bg-amber-50 rounded-xl transition-colors"
                            title="Sunting murid"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(stu.id)}
                            className="p-2 text-slate-600 hover:text-red-700 hover:bg-red-50 rounded-xl transition-colors"
                            title="Padam murid"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        </div>
      </div>

      {/* Add/Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl border border-slate-200 shadow-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between sticky top-0 bg-white/95 backdrop-blur-xs z-10">
              <h3 className="text-lg font-bold text-[#92400E]">
                {form.id ? 'Sunting Rekod Murid' : 'Tambah Murid Baharu'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 text-slate-500 hover:text-slate-900 rounded-xl"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="p-6 space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Nama Penuh Murid
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={MAX_LENGTHS.nama}
                    value={form.nama}
                    onChange={(e) => setForm({ ...form, nama: e.target.value })}
                    placeholder="Contoh: MUHAMMAD AMIRUL HAKIM BIN AZMAN"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#B45309]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Kelas</label>
                  <select
                    value={form.kelas}
                    onChange={(e) => setForm({ ...form, kelas: e.target.value as KelasName })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#B45309]"
                  >
                    {KELAS_LIST.map((k) => (
                      <option key={k} value={k}>
                        {k}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Jantina</label>
                  <select
                    value={form.jantina}
                    onChange={(e) => setForm({ ...form, jantina: e.target.value as 'L' | 'P' })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#B45309]"
                  >
                    <option value="L">Lelaki (L)</option>
                    <option value="P">Perempuan (P)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Kategori OKU
                  </label>
                  <input
                    type="text"
                    maxLength={MAX_LENGTHS.kategoriOku}
                    value={form.kategoriOku}
                    onChange={(e) => setForm({ ...form, kategoriOku: e.target.value })}
                    placeholder="Masalah Pembelajaran / Autisme / Disleksia"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#B45309]"
                  />
                </div>

                <div className="flex items-center gap-2 pt-5">
                  <input
                    id="stu-active"
                    type="checkbox"
                    checked={form.statusAktif}
                    onChange={(e) => setForm({ ...form, statusAktif: e.target.checked })}
                    className="w-4 h-4 accent-[#B45309]"
                  />
                  <label htmlFor="stu-active" className="text-sm text-slate-700 font-medium">
                    Murid Aktif dalam Kelas
                  </label>
                </div>
              </div>

              {/* Separated PII Section */}
              <div className="pt-4 border-t border-slate-200 space-y-4">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-semibold text-slate-700">
                    Maklumat Peribadi & Waris (Pilihan — disimpan berasingan)
                  </h4>
                  {loadingPrivate && (
                    <span className="text-xs text-slate-400">Memuatkan...</span>
                  )}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs text-slate-600 mb-1">No. Kad Pengenalan</label>
                    <input
                      type="text"
                      maxLength={MAX_LENGTHS.noKp}
                      value={form.noKp}
                      onChange={(e) => setForm({ ...form, noKp: e.target.value })}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#B45309] font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-600 mb-1">No. Kad OKU</label>
                    <input
                      type="text"
                      maxLength={MAX_LENGTHS.noOku}
                      value={form.noOku}
                      onChange={(e) => setForm({ ...form, noOku: e.target.value })}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#B45309] font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-600 mb-1">Nama Ibu Bapa / Waris</label>
                    <input
                      type="text"
                      maxLength={MAX_LENGTHS.nama}
                      value={form.namaWaris}
                      onChange={(e) => setForm({ ...form, namaWaris: e.target.value })}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#B45309]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-600 mb-1">No. Telefon Waris</label>
                    <input
                      type="text"
                      maxLength={MAX_LENGTHS.noTel}
                      value={form.noTelWaris}
                      onChange={(e) => setForm({ ...form, noTelWaris: e.target.value })}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#B45309] font-mono"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs text-slate-600 mb-1">
                      Catatan Kesihatan / Keperluan Khas
                    </label>
                    <textarea
                      rows={2}
                      maxLength={MAX_LENGTHS.catatanKesihatan}
                      value={form.catatanKesihatan}
                      onChange={(e) => setForm({ ...form, catatanKesihatan: e.target.value })}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#B45309]"
                    />
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-4 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="min-h-[42px] px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-xl"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="min-h-[42px] px-5 py-2 text-sm font-semibold text-white bg-[#B45309] hover:bg-amber-800 rounded-xl shadow-sm disabled:opacity-60"
                >
                  {saving ? 'Menyimpan...' : 'Simpan Murid'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {confirmDeleteId && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl border border-slate-200 shadow-2xl max-w-md w-full p-6">
            <h3 className="text-base font-bold text-slate-900">Padam rekod murid ini?</h3>
            <p className="text-sm text-slate-600 mt-2">
              Tindakan ini akan memadam nama murid beserta maklumat waris yang berkaitan secara kekal.
            </p>
            <div className="flex items-center justify-end gap-2.5 mt-6">
              <button
                type="button"
                onClick={() => setConfirmDeleteId(null)}
                className="min-h-[42px] px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-xl"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => handleDelete(confirmDeleteId)}
                className="min-h-[42px] px-4 py-2 text-sm font-semibold text-white bg-red-700 hover:bg-red-800 rounded-xl"
              >
                Padam Kekal
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
