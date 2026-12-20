import React from 'react';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  FileDown,
  FileSpreadsheet,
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
  createStudent,
  deleteStudent,
  fetchStudentPrivateInfo,
  saveStudentPrivateInfo,
  updateStudent,
} from '../lib/dataService';
import {
  calculateAgeFromDob,
  formatTarikhLahir,
  normalizeDobInput,
} from '../lib/dateUtils';
import { exportStudentsExcel } from '../lib/exportExcel';
import { exportStudentsPdf } from '../lib/exportPdf';
import { BulkStudentModal } from './BulkStudentModal';
import { DieCutIconSticker } from './DieCutSticker';
import { BackToHomeButton } from './BackToHomeButton';

interface StudentsViewProps {
  students: StudentRecord[];
  isAdmin: boolean;
  canEdit: boolean;
  onRefresh: () => Promise<void>;
  onGoHome: () => void;
  onToast: (msg: string, tone?: 'success' | 'error') => void;
}

interface StudentFormState {
  id?: string;
  nama: string;
  kelas: KelasName;
  jantina: 'L' | 'P';
  tarikhLahir: string;
  kategoriOku: string;
  statusAktif: boolean;
  noKp: string;
  noOku: string;
  namaWaris: string;
  noTelWaris: string;
  catatanKesihatan: string;
}

type SortOption =
  | 'kelas_nama'
  | 'nama_asc'
  | 'nama_desc'
  | 'umur_asc'
  | 'umur_desc'
  | 'dob_asc'
  | 'dob_desc'
  | 'jantina_l'
  | 'jantina_p'
  | 'kategori_asc';

type SortColumn = 'nama' | 'kelas' | 'jantina' | 'tarikhLahir' | 'umur' | 'kategoriOku';

const SORT_LABELS: { value: SortOption; label: string }[] = [
  { value: 'kelas_nama', label: 'Kelas & Nama (A–Z)' },
  { value: 'nama_asc', label: 'Nama (A–Z)' },
  { value: 'nama_desc', label: 'Nama (Z–A)' },
  { value: 'umur_asc', label: 'Umur (Muda ke Tua)' },
  { value: 'umur_desc', label: 'Umur (Tua ke Muda)' },
  { value: 'dob_asc', label: 'Tarikh Lahir (Terawal)' },
  { value: 'dob_desc', label: 'Tarikh Lahir (Terkini)' },
  { value: 'jantina_l', label: 'Jantina (L dahulu)' },
  { value: 'jantina_p', label: 'Jantina (P dahulu)' },
  { value: 'kategori_asc', label: 'Kategori OKU (A–Z)' },
];

const EMPTY_FORM: StudentFormState = {
  nama: '',
  kelas: 'Saujana 1',
  jantina: 'L',
  tarikhLahir: '',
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
  onGoHome,
  onToast,
}) => {
  const [filterKelas, setFilterKelas] = React.useState<'Semua' | KelasName>('Semua');
  const [searchTerm, setSearchTerm] = React.useState('');
  const [sortBy, setSortBy] = React.useState<SortOption>('kelas_nama');
  const [modalOpen, setModalOpen] = React.useState(false);
  const [form, setForm] = React.useState<StudentFormState>(EMPTY_FORM);
  const [loadingPrivate, setLoadingPrivate] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [bulkOpen, setBulkOpen] = React.useState(false);
  const [exportingPdf, setExportingPdf] = React.useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = React.useState<string | null>(null);

  const filtered = React.useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    const list = students.filter((s) => {
      if (filterKelas !== 'Semua' && s.kelas !== filterKelas) return false;
      if (!q) return true;
      const dobDisplay = formatTarikhLahir(s.tarikhLahir).toLowerCase();
      const age = calculateAgeFromDob(s.tarikhLahir);
      return (
        s.nama.toLowerCase().includes(q) ||
        s.kelas.toLowerCase().includes(q) ||
        (s.kategoriOku || '').toLowerCase().includes(q) ||
        (dobDisplay !== '-' && dobDisplay.includes(q)) ||
        (age !== null && `${age}`.includes(q))
      );
    });

    const compareDob = (a: StudentRecord, b: StudentRecord, dir: 1 | -1) => {
      const da = normalizeDobInput(a.tarikhLahir);
      const db = normalizeDobInput(b.tarikhLahir);
      if (!da && !db) return a.nama.localeCompare(b.nama, 'ms');
      if (!da) return 1;
      if (!db) return -1;
      const cmp = da.localeCompare(db) * dir;
      return cmp !== 0 ? cmp : a.nama.localeCompare(b.nama, 'ms');
    };

    const compareAge = (a: StudentRecord, b: StudentRecord, dir: 1 | -1) => {
      const aa = calculateAgeFromDob(a.tarikhLahir);
      const ab = calculateAgeFromDob(b.tarikhLahir);
      if (aa === null && ab === null) return a.nama.localeCompare(b.nama, 'ms');
      if (aa === null) return 1;
      if (ab === null) return -1;
      if (aa !== ab) return (aa - ab) * dir;
      return compareDob(a, b, dir === 1 ? -1 : 1);
    };

    return [...list].sort((a, b) => {
      switch (sortBy) {
        case 'nama_asc':
          return a.nama.localeCompare(b.nama, 'ms');
        case 'nama_desc':
          return b.nama.localeCompare(a.nama, 'ms');
        case 'umur_asc':
          return compareAge(a, b, 1);
        case 'umur_desc':
          return compareAge(a, b, -1);
        case 'dob_asc':
          return compareDob(a, b, 1);
        case 'dob_desc':
          return compareDob(a, b, -1);
        case 'jantina_l':
          if (a.jantina !== b.jantina) return a.jantina === 'L' ? -1 : 1;
          return a.nama.localeCompare(b.nama, 'ms');
        case 'jantina_p':
          if (a.jantina !== b.jantina) return a.jantina === 'P' ? -1 : 1;
          return a.nama.localeCompare(b.nama, 'ms');
        case 'kategori_asc': {
          const ka = (a.kategoriOku || '').trim();
          const kb = (b.kategoriOku || '').trim();
          if (!ka && !kb) return a.nama.localeCompare(b.nama, 'ms');
          if (!ka) return 1;
          if (!kb) return -1;
          const cmp = ka.localeCompare(kb, 'ms');
          return cmp !== 0 ? cmp : a.nama.localeCompare(b.nama, 'ms');
        }
        case 'kelas_nama':
        default: {
          const cmp = a.kelas.localeCompare(b.kelas, 'ms');
          return cmp !== 0 ? cmp : a.nama.localeCompare(b.nama, 'ms');
        }
      }
    });
  }, [students, filterKelas, searchTerm, sortBy]);

  const handleHeaderSort = (col: SortColumn) => {
    setSortBy((prev) => {
      switch (col) {
        case 'nama':
          return prev === 'nama_asc' ? 'nama_desc' : 'nama_asc';
        case 'kelas':
          return 'kelas_nama';
        case 'jantina':
          return prev === 'jantina_l' ? 'jantina_p' : 'jantina_l';
        case 'tarikhLahir':
          return prev === 'dob_asc' ? 'dob_desc' : 'dob_asc';
        case 'umur':
          return prev === 'umur_asc' ? 'umur_desc' : 'umur_asc';
        case 'kategoriOku':
          return 'kategori_asc';
      }
    });
  };

  const renderSortIcon = (col: SortColumn) => {
    if (
      (col === 'nama' && sortBy === 'nama_asc') ||
      (col === 'tarikhLahir' && sortBy === 'dob_asc') ||
      (col === 'umur' && sortBy === 'umur_asc') ||
      (col === 'jantina' && sortBy === 'jantina_l') ||
      (col === 'kelas' && sortBy === 'kelas_nama') ||
      (col === 'kategoriOku' && sortBy === 'kategori_asc')
    ) {
      return <ArrowUp className="w-3.5 h-3.5 text-[#B45309] shrink-0" />;
    }
    if (
      (col === 'nama' && sortBy === 'nama_desc') ||
      (col === 'tarikhLahir' && sortBy === 'dob_desc') ||
      (col === 'umur' && sortBy === 'umur_desc') ||
      (col === 'jantina' && sortBy === 'jantina_p')
    ) {
      return <ArrowDown className="w-3.5 h-3.5 text-[#B45309] shrink-0" />;
    }
    return <ArrowUpDown className="w-3 h-3 text-slate-400 shrink-0" />;
  };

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
      tarikhLahir: normalizeDobInput(stu.tarikhLahir),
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
          tarikhLahir: form.tarikhLahir,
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
          tarikhLahir: form.tarikhLahir,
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

        <div className="flex flex-wrap items-center gap-1.5">
          <BackToHomeButton onClick={onGoHome} />

          {isAdmin && (
            <button
              type="button"
              onClick={() => setBulkOpen(true)}
              className="h-9 inline-flex items-center justify-center gap-1.5 px-3 text-xs font-semibold text-[#92400E] bg-amber-50/90 border border-amber-200 hover:bg-amber-100/80 rounded-xl shadow-xs transition-colors whitespace-nowrap shrink-0"
            >
              <Upload className="w-3.5 h-3.5 text-[#B45309] shrink-0" />
              Masuk Pukal
            </button>
          )}
          <button
            type="button"
            disabled={exportingPdf}
            onClick={async () => {
              setExportingPdf(true);
              try {
                await exportStudentsPdf(filtered, filterKelas, true);
                onToast(
                  `Fail PDF Pangkalan Data Murid (${filterKelas}) berjaya dijana.`
                );
              } catch (err) {
                onToast(err instanceof Error ? err.message : 'Gagal menjana fail PDF.', 'error');
              } finally {
                setExportingPdf(false);
              }
            }}
            className="h-9 inline-flex items-center justify-center gap-1.5 px-3 text-xs font-semibold text-slate-700 bg-white/90 border border-slate-200 hover:bg-red-50/70 hover:border-red-200 rounded-xl shadow-xs transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
          >
            <FileDown className="w-3.5 h-3.5 text-[#991B1B] shrink-0" />
            {exportingPdf ? 'Menjana...' : 'PDF'}
          </button>
          <button
            type="button"
            onClick={() => exportStudentsExcel(filtered, true)}
            className="h-9 inline-flex items-center justify-center gap-1.5 px-3 text-xs font-semibold text-slate-700 bg-white/90 border border-slate-200 hover:bg-amber-50/70 hover:border-amber-200 rounded-xl shadow-xs transition-colors whitespace-nowrap shrink-0"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
            Excel
          </button>
          {isAdmin && (
            <button
              type="button"
              onClick={openAddModal}
              className="h-9 inline-flex items-center justify-center gap-1.5 px-3 text-xs font-semibold text-white bg-[#B45309] hover:bg-amber-800 rounded-xl shadow-sm transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5 shrink-0" />
              Tambah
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
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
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

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
            <div className="relative flex items-center gap-2">
              <label
                htmlFor="student-sort-select"
                className="text-xs font-semibold text-slate-600 whitespace-nowrap shrink-0"
              >
                Susun:
              </label>
              <select
                id="student-sort-select"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as SortOption)}
                className="w-full sm:w-52 min-h-[42px] px-3 py-2 text-xs sm:text-sm font-medium bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#B45309]"
              >
                {SORT_LABELS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="relative w-full sm:w-64">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Cari nama, umur, OKU..."
                className="w-full min-h-[42px] pl-10 pr-3.5 py-2 text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#B45309]"
              />
            </div>
          </div>
        </div>

        {/* Table (Status & Tindakan columns removed; Owner clicks a row to edit/delete) */}
        <div className="overflow-x-auto border border-slate-200/80 rounded-2xl bg-white/80">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-xs text-slate-600 border-b border-slate-200">
              <tr>
                <th className="py-2.5 px-3 text-left font-semibold w-12">Bil</th>
                <th className="py-2.5 px-3 text-left font-semibold">
                  <button
                    type="button"
                    onClick={() => handleHeaderSort('nama')}
                    className="inline-flex items-center gap-1.5 hover:text-[#92400E] transition-colors"
                  >
                    Nama Murid
                    {renderSortIcon('nama')}
                  </button>
                </th>
                <th className="py-2.5 px-3 text-left font-semibold w-32">
                  <button
                    type="button"
                    onClick={() => handleHeaderSort('kelas')}
                    className="inline-flex items-center gap-1.5 hover:text-[#92400E] transition-colors"
                  >
                    Kelas
                    {renderSortIcon('kelas')}
                  </button>
                </th>
                <th className="py-2.5 px-3 text-center font-semibold w-28">
                  <button
                    type="button"
                    onClick={() => handleHeaderSort('jantina')}
                    className="inline-flex items-center gap-1.5 hover:text-[#92400E] transition-colors"
                  >
                    Jantina
                    {renderSortIcon('jantina')}
                  </button>
                </th>
                <th className="py-2.5 px-3 text-center font-semibold w-36 whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => handleHeaderSort('tarikhLahir')}
                    className="inline-flex items-center gap-1.5 hover:text-[#92400E] transition-colors"
                  >
                    Tarikh Lahir
                    {renderSortIcon('tarikhLahir')}
                  </button>
                </th>
                <th className="py-2.5 px-3 text-center font-semibold w-28 whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => handleHeaderSort('umur')}
                    className="inline-flex items-center gap-1.5 hover:text-[#92400E] transition-colors"
                  >
                    Umur
                    {renderSortIcon('umur')}
                  </button>
                </th>
                <th className="py-2.5 px-3 text-left font-semibold w-48">
                  <button
                    type="button"
                    onClick={() => handleHeaderSort('kategoriOku')}
                    className="inline-flex items-center gap-1.5 hover:text-[#92400E] transition-colors"
                  >
                    Kategori OKU
                    {renderSortIcon('kategoriOku')}
                  </button>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-slate-500 text-sm">
                    Tiada rekod murid sepadan dengan carian semasa.
                  </td>
                </tr>
              ) : (
                filtered.map((stu, idx) => {
                  const age = calculateAgeFromDob(stu.tarikhLahir);
                  return (
                    <tr
                      key={stu.id}
                      onClick={isAdmin ? () => void openEditModal(stu) : undefined}
                      onKeyDown={
                        isAdmin
                          ? (e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                void openEditModal(stu);
                              }
                            }
                          : undefined
                      }
                      tabIndex={isAdmin ? 0 : undefined}
                      title={isAdmin ? 'Klik untuk menyunting atau memadam rekod murid' : undefined}
                      className={
                        isAdmin
                          ? 'hover:bg-amber-50/60 cursor-pointer focus:outline-none focus:bg-amber-50/80 transition-colors'
                          : 'hover:bg-slate-50'
                      }
                    >
                      <td className="py-2.5 px-3 font-mono tabular-nums text-slate-500">
                        {idx + 1}
                      </td>
                      <td className="py-2.5 px-3 font-medium text-slate-900">{stu.nama}</td>
                      <td className="py-2.5 px-3 text-slate-700 whitespace-nowrap">{stu.kelas}</td>
                      <td className="py-2.5 px-3 text-center text-slate-700">
                        {stu.jantina === 'L' ? 'Lelaki' : 'Perempuan'}
                      </td>
                      <td className="py-2.5 px-3 text-center font-mono tabular-nums text-slate-700 whitespace-nowrap">
                        {formatTarikhLahir(stu.tarikhLahir)}
                      </td>
                      <td className="py-2.5 px-3 text-center font-mono tabular-nums text-slate-800 font-semibold whitespace-nowrap">
                        {age !== null ? `${age} tahun` : '-'}
                      </td>
                      <td className="py-2.5 px-3 text-slate-600">{stu.kategoriOku || '-'}</td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
        {isAdmin && filtered.length > 0 && (
          <p className="text-[11px] text-slate-500 px-1">
            Tip: Klik mana-mana baris murid untuk menyunting tarikh lahir, maklumat waris, atau memadam rekod.
          </p>
        )}
        <div className="pt-2 border-t border-slate-200/80 flex justify-start">
          <BackToHomeButton onClick={onGoHome} />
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
                    Tarikh Lahir
                  </label>
                  <input
                    type="date"
                    value={form.tarikhLahir}
                    onChange={(e) => setForm({ ...form, tarikhLahir: e.target.value })}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#B45309]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Umur (Automatik)
                  </label>
                  <div className="w-full px-3 py-2 text-sm font-semibold font-mono bg-amber-50/60 text-[#92400E] border border-amber-200 rounded-lg tabular-nums">
                    {calculateAgeFromDob(form.tarikhLahir) !== null
                      ? `${calculateAgeFromDob(form.tarikhLahir)} tahun`
                      : 'Pilih tarikh lahir'}
                  </div>
                </div>

                <div className="sm:col-span-2">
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

              <div className="flex flex-wrap items-center justify-between gap-2 pt-4 border-t border-slate-200">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <BackToHomeButton
                    onClick={() => {
                      setModalOpen(false);
                      onGoHome();
                    }}
                  />
                  {form.id && isAdmin && (
                    <button
                      type="button"
                      onClick={() => {
                        const targetId = form.id!;
                        setModalOpen(false);
                        setConfirmDeleteId(targetId);
                      }}
                      className="h-9 inline-flex items-center justify-center gap-1.5 px-3 text-xs font-semibold text-red-700 bg-red-50 hover:bg-red-100 border border-red-200 rounded-xl transition-colors whitespace-nowrap shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5 shrink-0" />
                      Padam
                    </button>
                  )}
                </div>
                <div className="flex items-center gap-1.5 ml-auto">
                  <button
                    type="button"
                    onClick={() => setModalOpen(false)}
                    className="h-9 inline-flex items-center justify-center px-3 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-xl whitespace-nowrap shrink-0"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="h-9 inline-flex items-center justify-center px-3 text-xs font-semibold text-white bg-[#B45309] hover:bg-amber-800 rounded-xl shadow-sm whitespace-nowrap shrink-0 disabled:opacity-60"
                  >
                    {saving ? '...' : 'Simpan'}
                  </button>
                </div>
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
            <div className="flex items-center justify-end gap-1.5 mt-6">
              <button
                type="button"
                onClick={() => setConfirmDeleteId(null)}
                className="h-9 inline-flex items-center justify-center px-3 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-xl whitespace-nowrap shrink-0"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => handleDelete(confirmDeleteId)}
                className="h-9 inline-flex items-center justify-center px-3 text-xs font-semibold text-white bg-red-700 hover:bg-red-800 rounded-xl whitespace-nowrap shrink-0"
              >
                Padam Kekal
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Owner-only Bulk Entry Modal */}
      {isAdmin && (
        <BulkStudentModal
          open={bulkOpen}
          existingStudents={students}
          defaultKelas={filterKelas === 'Semua' ? 'Saujana 1' : filterKelas}
          onClose={() => setBulkOpen(false)}
          onImported={onRefresh}
          onGoHome={() => {
            setBulkOpen(false);
            onGoHome();
          }}
          onToast={onToast}
        />
      )}
    </div>
  );
};
