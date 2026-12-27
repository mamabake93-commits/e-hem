import React from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  ArrowUpDown,
  Eye,
  EyeOff,
  FileDown,
  FileSpreadsheet,
  FolderOpen,
  GraduationCap,
  KeyRound,
  Lock,
  LogIn,
  Plus,
  Printer,
  RefreshCw,
  Search,
  Trash2,
  Unlock,
  Upload,
  X,
} from 'lucide-react';
import {
  KELAS_LIST,
  MAX_LENGTHS,
  SCHOOL_INFO,
  type GraduatedStudentRecord,
  type KelasName,
  type StudentRecord,
} from '../types';
import {
  createStudent,
  deleteStudent,
  fetchStudentPrivateInfo,
  saveStudentPrivateInfo,
  syncStudentsFromPdfEnrichment,
  updateStudent,
  updateStudentKelas,
} from '../lib/dataService';
import {
  calculateAgeFromDob,
  formatNoKp,
  formatTarikhLahir,
  getEffectiveAge,
  getEffectiveDob,
  normalizeNoKp,
  parseMalaysianIc,
} from '../lib/dateUtils';
import { exportStudentsExcel } from '../lib/exportExcel';
import { exportStudentsPdf } from '../lib/exportPdf';
import { BulkStudentModal } from './BulkStudentModal';
import { DieCutIconSticker } from './DieCutSticker';
import { BackToHomeButton } from './BackToHomeButton';
import { MuridTamatFolder } from './MuridTamatFolder';

interface StudentsViewProps {
  students: StudentRecord[];
  graduatedStudents: GraduatedStudentRecord[];
  isAdmin: boolean;
  canEdit: boolean;
  isSignedIn?: boolean;
  onRequestLogin?: () => void;
  onRefresh: () => Promise<void>;
  lang?: 'bm' | 'en';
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
  | 'ic_asc'
  | 'ic_desc'
  | 'umur_asc'
  | 'umur_desc'
  | 'dob_asc'
  | 'dob_desc'
  | 'jantina_l'
  | 'jantina_p'
  | 'kategori_asc';

type SortColumn = 'nama' | 'kelas' | 'jantina' | 'noKp' | 'tarikhLahir' | 'umur' | 'kategoriOku';

const SORT_LABELS: { value: SortOption; label: string }[] = [
  { value: 'kelas_nama', label: 'Kelas & Nama (A–Z)' },
  { value: 'nama_asc', label: 'Nama (A–Z)' },
  { value: 'nama_desc', label: 'Nama (Z–A)' },
  { value: 'ic_asc', label: 'No. KP (Menaik)' },
  { value: 'ic_desc', label: 'No. KP (Menurun)' },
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
  graduatedStudents,
  isAdmin,
  canEdit,
  isSignedIn = true,
  onRequestLogin,
  onRefresh,
  lang = 'bm',
  onGoHome,
  onToast,
}) => {
  const isEn = lang === 'en';
  const [activeFolder, setActiveFolder] = React.useState<'hub' | 'aktif' | 'tamat'>('hub');
  const [filterKelas, setFilterKelas] = React.useState<'Semua' | KelasName>('Semua');
  const [searchTerm, setSearchTerm] = React.useState('');
  const [sortBy, setSortBy] = React.useState<SortOption>('kelas_nama');
  const [modalOpen, setModalOpen] = React.useState(false);
  const [form, setForm] = React.useState<StudentFormState>(EMPTY_FORM);
  const [loadingPrivate, setLoadingPrivate] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [movingId, setMovingId] = React.useState<string | null>(null);
  const [bulkOpen, setBulkOpen] = React.useState(false);
  const [exportingPdf, setExportingPdf] = React.useState(false);
  const [syncingPdfData, setSyncingPdfData] = React.useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = React.useState<string | null>(null);
  const autoPdfSyncRef = React.useRef(false);

  // Server-verified teacher access token held strictly in React memory (never localStorage)
  const [accessToken, setAccessToken] = React.useState<string | null>(null);
  const [passcodeConfigured, setPasscodeConfigured] = React.useState<boolean | null>(null);
  const [passcodeSource, setPasscodeSource] = React.useState<'env' | 'claimed' | 'unconfigured'>('unconfigured');
  const [passcodeClue, setPasscodeClue] = React.useState('APDM');
  const [passcodeModalOpen, setPasscodeModalOpen] = React.useState(false);
  const [passcodeInput, setPasscodeInput] = React.useState('');
  const [passcodeConfirm, setPasscodeConfirm] = React.useState('');
  const [showPasscodeChars, setShowPasscodeChars] = React.useState(false);
  const [passcodeError, setPasscodeError] = React.useState('');
  const [verifyingPasscode, setVerifyingPasscode] = React.useState(false);
  const [pendingAction, setPendingAction] = React.useState<'view' | 'pdf' | 'excel' | 'print'>('view');

  const isUnlocked = isAdmin || Boolean(accessToken);
  const maskNoKp = !isUnlocked;

  const loadPasscodeStatus = React.useCallback(async () => {
    try {
      const res = await fetch('/api/student-access/status');
      if (!res.ok) return;
      const data = (await res.json()) as {
        configured?: boolean;
        source?: 'env' | 'claimed' | 'unconfigured';
        clue?: string;
      };
      setPasscodeConfigured(Boolean(data.configured));
      if (data.source) setPasscodeSource(data.source);
      if (typeof data.clue === 'string' && data.clue.trim()) setPasscodeClue(data.clue.trim());
    } catch {
      // Ignore transient status fetch failures
    }
  }, []);

  React.useEffect(() => {
    if (activeFolder === 'aktif') {
      void loadPasscodeStatus();
    }
  }, [activeFolder, loadPasscodeStatus]);

  const handleSyncFromPdf = React.useCallback(
    async (isAuto = false) => {
      if (!isAdmin || students.length === 0) return;
      const STORAGE_KEY = 'ehem_student_pdf_enrichment_v3';
      let alreadyPrivateSynced = false;
      try {
        alreadyPrivateSynced = window.localStorage.getItem(STORAGE_KEY) === 'done';
      } catch {
        alreadyPrivateSynced = false;
      }

      setSyncingPdfData(true);
      try {
        const res = await syncStudentsFromPdfEnrichment(students, {
          forcePrivateSync: !isAuto || !alreadyPrivateSynced,
        });
        try {
          window.localStorage.setItem(STORAGE_KEY, 'done');
        } catch {
          // Ignore storage errors
        }
        if (res.updated > 0) {
          await onRefresh();
        }
        if (!isAuto) {
          onToast(
            res.updated > 0 || res.privateUpdated > 0
              ? `Diselaraskan: ${res.updated} rekod IC/Tarikh Lahir & ${res.privateUpdated} rekod No. OKU (${res.matched} padanan nama, kelas dikekalkan).`
              : `Semua ${res.matched} murid padan sudah mempunyai IC, Tarikh Lahir & No. OKU terkini.`
          );
        } else if (res.updated > 0 || res.privateUpdated > 0) {
          onToast(
            `Data IC, Tarikh Lahir & No. OKU daripada PDF telah dikembalikan bagi ${res.matched} murid (kelas dikekalkan).`
          );
        }
      } catch (err) {
        if (!isAuto) {
          onToast(
            err instanceof Error
              ? err.message
              : 'Gagal menyelaraskan maklumat murid daripada PDF.',
            'error'
          );
        }
      } finally {
        setSyncingPdfData(false);
      }
    },
    [isAdmin, students, onRefresh, onToast]
  );

  // Auto-run once per Owner session when students are loaded (updates missing/outdated IC/DOB/OKU only)
  React.useEffect(() => {
    if (!isAdmin || students.length === 0 || autoPdfSyncRef.current) return;
    autoPdfSyncRef.current = true;
    void handleSyncFromPdf(true);
  }, [isAdmin, students.length, handleSyncFromPdf]);

  React.useEffect(() => {
    if (
      maskNoKp &&
      (sortBy === 'ic_asc' ||
        sortBy === 'ic_desc' ||
        sortBy === 'dob_asc' ||
        sortBy === 'dob_desc' ||
        sortBy === 'umur_asc' ||
        sortBy === 'umur_desc' ||
        sortBy === 'kategori_asc')
    ) {
      setSortBy('kelas_nama');
    }
  }, [maskNoKp, sortBy]);

  const filtered = React.useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    const qDigits = normalizeNoKp(q);
    const list = students.filter((s) => {
      if (filterKelas !== 'Semua' && s.kelas !== filterKelas) return false;
      if (!q) return true;
      if (maskNoKp) {
        return (
          s.nama.toLowerCase().includes(q) || s.kelas.toLowerCase().includes(q)
        );
      }
      const effectiveDob = getEffectiveDob(s.tarikhLahir, s.noKp);
      const dobDisplay = formatTarikhLahir(effectiveDob).toLowerCase();
      const age = getEffectiveAge(s.tarikhLahir, s.noKp);
      const formattedIc = formatNoKp(s.noKp).toLowerCase();
      const icDigits = normalizeNoKp(s.noKp);
      return (
        s.nama.toLowerCase().includes(q) ||
        s.kelas.toLowerCase().includes(q) ||
        (s.kategoriOku || '').toLowerCase().includes(q) ||
        (formattedIc && formattedIc.includes(q)) ||
        (qDigits.length >= 2 && icDigits.includes(qDigits)) ||
        (dobDisplay !== '-' && dobDisplay.includes(q)) ||
        (age !== null && `${age}`.includes(q))
      );
    });

    const compareDob = (a: StudentRecord, b: StudentRecord, dir: 1 | -1) => {
      const da = getEffectiveDob(a.tarikhLahir, a.noKp);
      const db = getEffectiveDob(b.tarikhLahir, b.noKp);
      if (!da && !db) return a.nama.localeCompare(b.nama, 'ms');
      if (!da) return 1;
      if (!db) return -1;
      const cmp = da.localeCompare(db) * dir;
      return cmp !== 0 ? cmp : a.nama.localeCompare(b.nama, 'ms');
    };

    const compareAge = (a: StudentRecord, b: StudentRecord, dir: 1 | -1) => {
      const aa = getEffectiveAge(a.tarikhLahir, a.noKp);
      const ab = getEffectiveAge(b.tarikhLahir, b.noKp);
      if (aa === null && ab === null) return a.nama.localeCompare(b.nama, 'ms');
      if (aa === null) return 1;
      if (ab === null) return -1;
      if (aa !== ab) return (aa - ab) * dir;
      return compareDob(a, b, dir === 1 ? -1 : 1);
    };

    const compareIc = (a: StudentRecord, b: StudentRecord, dir: 1 | -1) => {
      const ia = normalizeNoKp(a.noKp) || (a.noKp || '').trim();
      const ib = normalizeNoKp(b.noKp) || (b.noKp || '').trim();
      if (!ia && !ib) return a.nama.localeCompare(b.nama, 'ms');
      if (!ia) return 1;
      if (!ib) return -1;
      const cmp = ia.localeCompare(ib) * dir;
      return cmp !== 0 ? cmp : a.nama.localeCompare(b.nama, 'ms');
    };

    return [...list].sort((a, b) => {
      switch (sortBy) {
        case 'nama_asc':
          return a.nama.localeCompare(b.nama, 'ms');
        case 'nama_desc':
          return b.nama.localeCompare(a.nama, 'ms');
        case 'ic_asc':
          if (!maskNoKp) return compareIc(a, b, 1);
          return a.kelas.localeCompare(b.kelas, 'ms') || a.nama.localeCompare(b.nama, 'ms');
        case 'ic_desc':
          if (!maskNoKp) return compareIc(a, b, -1);
          return a.kelas.localeCompare(b.kelas, 'ms') || a.nama.localeCompare(b.nama, 'ms');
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
  }, [students, filterKelas, searchTerm, sortBy, maskNoKp]);

  const handleHeaderSort = (col: SortColumn) => {
    setSortBy((prev) => {
      switch (col) {
        case 'nama':
          return prev === 'nama_asc' ? 'nama_desc' : 'nama_asc';
        case 'kelas':
          return 'kelas_nama';
        case 'jantina':
          return prev === 'jantina_l' ? 'jantina_p' : 'jantina_l';
        case 'noKp':
          return prev === 'ic_asc' ? 'ic_desc' : 'ic_asc';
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
      (col === 'noKp' && sortBy === 'ic_asc') ||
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
      (col === 'noKp' && sortBy === 'ic_desc') ||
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
    const initialNoKp = formatNoKp(stu.noKp || '');
    setForm({
      id: stu.id,
      nama: stu.nama,
      kelas: stu.kelas,
      jantina: stu.jantina,
      tarikhLahir: getEffectiveDob(stu.tarikhLahir, initialNoKp),
      kategoriOku: stu.kategoriOku || '',
      statusAktif: stu.statusAktif,
      noKp: initialNoKp,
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
        setForm((prev) => {
          const mergedNoKp = prev.noKp || formatNoKp(priv.noKp || '');
          return {
            ...prev,
            noKp: mergedNoKp,
            tarikhLahir: getEffectiveDob(prev.tarikhLahir, mergedNoKp),
            noOku: priv.noOku || '',
            namaWaris: priv.namaWaris || '',
            noTelWaris: priv.noTelWaris || '',
            catatanKesihatan: priv.catatanKesihatan || '',
          };
        });
      }
    } catch {
      // Ignore if private info inaccessible/missing
    } finally {
      setLoadingPrivate(false);
    }
  };

  const handleNoKpChange = (rawVal: string) => {
    const parsed = parseMalaysianIc(rawVal);
    setForm((prev) => ({
      ...prev,
      noKp: rawVal,
      tarikhLahir: parsed?.dob ?? prev.tarikhLahir,
      jantina: !prev.id && parsed?.jantina ? parsed.jantina : prev.jantina,
    }));
  };

  const handleMoveKelas = async (stu: StudentRecord, nextKelas: KelasName) => {
    if (!isAdmin || nextKelas === stu.kelas) return;
    setMovingId(stu.id);
    try {
      await updateStudentKelas(stu.id, nextKelas);
      onToast(`${stu.nama} dipindahkan ke ${nextKelas}.`);
      await onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal menukar kelas murid.', 'error');
    } finally {
      setMovingId(null);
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
      const formattedNoKp = formatNoKp(form.noKp);
      const effectiveDob = getEffectiveDob(form.tarikhLahir, formattedNoKp);
      const hasPrivate =
        formattedNoKp || form.noOku || form.namaWaris || form.noTelWaris || form.catatanKesihatan;
      if (form.id) {
        await updateStudent(form.id, {
          nama: form.nama.toUpperCase(),
          kelas: form.kelas,
          jantina: form.jantina,
          noKp: formattedNoKp,
          tarikhLahir: effectiveDob,
          kategoriOku: form.kategoriOku,
          statusAktif: form.statusAktif,
        });
        if (hasPrivate) {
          await saveStudentPrivateInfo(form.id, {
            noKp: formattedNoKp,
            noOku: form.noOku,
            namaWaris: form.namaWaris,
            noTelWaris: form.noTelWaris,
            catatanKesihatan: form.catatanKesihatan,
          });
        }
        onToast('Maklumat murid berjaya dikemaskini.');
      } else {
        const newId = await createStudent({
          nama: form.nama.toUpperCase(),
          kelas: form.kelas,
          jantina: form.jantina,
          noKp: formattedNoKp,
          tarikhLahir: effectiveDob,
          kategoriOku: form.kategoriOku,
          statusAktif: form.statusAktif,
          privateInfo: hasPrivate
            ? {
                noKp: formattedNoKp,
                noOku: form.noOku,
                namaWaris: form.namaWaris,
                noTelWaris: form.noTelWaris,
                catatanKesihatan: form.catatanKesihatan,
              }
            : undefined,
        });
        setForm((prev) => ({ ...prev, id: newId }));
        onToast('Murid baharu berjaya ditambah.');
      }
      await onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal menyimpan maklumat murid.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const [deletingId, setDeletingId] = React.useState<string | null>(null);

  const handleDelete = async (id: string) => {
    if (!isAdmin) {
      onToast('Hanya pemilik (Owner) yang boleh memadam rekod murid.', 'error');
      return;
    }
    setDeletingId(id);
    try {
      const res = await deleteStudent(id);
      setConfirmDeleteId(null);
      const extras: string[] = [];
      const attTotal = res.attendanceUpdated + res.attendanceDeleted;
      if (attTotal > 0) extras.push(`${attTotal} rekod kehadiran`);
      if (res.feesDeleted > 0) extras.push(`${res.feesDeleted} rekod yuran`);
      if (res.cashbookDeleted > 0) extras.push(`${res.cashbookDeleted} buku tunai`);
      if (res.bajuOrdersDeleted > 0) extras.push(`${res.bajuOrdersDeleted} tempahan baju`);
      if (res.registrationsDeleted > 0) extras.push(`${res.registrationsDeleted} pendaftaran`);
      onToast(
        extras.length > 0
          ? `Murid & semua data berkaitan (${extras.join(', ')}) telah dibuang sepenuhnya.`
          : 'Rekod murid telah dibuang sepenuhnya daripada papan pemuka.'
      );
      await onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal memadam rekod murid.', 'error');
    } finally {
      setDeletingId(null);
    }
  };

  const executePdfExport = React.useCallback(async () => {
    setExportingPdf(true);
    try {
      await exportStudentsPdf(filtered, filterKelas, true, false);
      onToast(`Fail PDF Pangkalan Data Murid (${filterKelas}) berjaya dijana.`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal menjana fail PDF.', 'error');
    } finally {
      setExportingPdf(false);
    }
  }, [filtered, filterKelas, onToast]);

  const executeExcelExport = React.useCallback(() => {
    exportStudentsExcel(filtered, true, false);
    onToast('Fail Excel Pangkalan Data Murid berjaya dijana.');
  }, [filtered, onToast]);

  const executePrint = React.useCallback(() => {
    window.setTimeout(() => {
      window.print();
    }, 150);
  }, []);

  const openPasscodeModal = (action: 'view' | 'pdf' | 'excel' | 'print') => {
    setPendingAction(action);
    setPasscodeInput('');
    setPasscodeConfirm('');
    setPasscodeError('');
    setShowPasscodeChars(false);
    setPasscodeModalOpen(true);
    void loadPasscodeStatus();
  };

  const verifyServerToken = React.useCallback(async (token: string | null): Promise<boolean> => {
    if (!token) return false;
    try {
      const res = await fetch('/api/student-access/check', {
        headers: { Authorization: `Bearer ${token}` },
      });
      return res.ok;
    } catch {
      return false;
    }
  }, []);

  const handleProtectedAction = async (action: 'view' | 'pdf' | 'excel' | 'print') => {
    if (isAdmin) {
      if (action === 'pdf') void executePdfExport();
      else if (action === 'excel') executeExcelExport();
      else if (action === 'print') executePrint();
      return;
    }
    if (accessToken) {
      const valid = await verifyServerToken(accessToken);
      if (valid) {
        if (action === 'pdf') void executePdfExport();
        else if (action === 'excel') executeExcelExport();
        else if (action === 'print') executePrint();
        return;
      }
      setAccessToken(null);
    }
    openPasscodeModal(action);
  };

  const handleLockAgain = () => {
    setAccessToken(null);
    onToast('Paparan data peribadi murid telah dikunci semula.');
  };

  const handlePasscodeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasscodeError('');
    const trimmed = passcodeInput.trim();
    if (!trimmed) {
      setPasscodeError('Sila masukkan kata laluan.');
      return;
    }

    const isSetupMode = isAdmin && passcodeSource === 'unconfigured';
    if (isSetupMode) {
      if (trimmed.length < 4) {
        setPasscodeError('Kata laluan mestilah sekurang-kurangnya 4 aksara.');
        return;
      }
      if (trimmed !== passcodeConfirm.trim()) {
        setPasscodeError('Pengesahan kata laluan tidak sepadan.');
        return;
      }
    }

    setVerifyingPasscode(true);
    try {
      const endpoint = isSetupMode ? '/api/student-access/setup' : '/api/student-access/verify';
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ passcode: trimmed }),
      });
      const data = (await res.json()) as {
        unlocked?: boolean;
        configured?: boolean;
        token?: string;
        error?: string;
        needsSetup?: boolean;
      };
      if (!res.ok || !data.unlocked) {
        if (data.needsSetup) {
          setPasscodeConfigured(false);
          setPasscodeSource('unconfigured');
        }
        setPasscodeError(data.error || 'Kata laluan tidak tepat. Sila cuba semula.');
        return;
      }

      if (data.token) {
        setAccessToken(data.token);
      }
      if (isSetupMode) {
        setPasscodeConfigured(true);
        setPasscodeSource('claimed');
      }
      setPasscodeModalOpen(false);
      setPasscodeInput('');
      setPasscodeConfirm('');
      onToast(
        isSetupMode
          ? 'Kata laluan paparan guru berjaya ditetapkan.'
          : 'Akses dibuka — semua paparan data murid & muat turun kini tersedia.'
      );

      if (pendingAction === 'pdf') {
        void executePdfExport();
      } else if (pendingAction === 'excel') {
        executeExcelExport();
      } else if (pendingAction === 'print') {
        executePrint();
      }
    } catch {
      setPasscodeError('Gagal menghubungi pelayan pengesahan. Sila cuba semula.');
    } finally {
      setVerifyingPasscode(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 print:hidden">
        <div className="flex items-center justify-start gap-2">
          <BackToHomeButton
            label={isEn ? 'Back to Home' : 'Kembali ke Utama'}
            onClick={onGoHome}
          />
          {activeFolder === 'aktif' && (
            <button
              type="button"
              onClick={() => setActiveFolder('hub')}
              className="h-9 inline-flex items-center gap-1.5 px-3 text-xs font-semibold text-[#92400E] bg-amber-50 border border-amber-200 hover:bg-amber-100 rounded-xl transition-colors whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
              {isEn ? 'All Folders' : 'Semua Folder'}
            </button>
          )}
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3.5">
            <DieCutIconSticker variant="gold" icon="students" size="sm" tilt={-2} />
            <div>
              <h2 className="text-xl sm:text-2xl font-bold text-[#92400E] tracking-tight">
                {isEn ? 'Student Database' : 'Pangkalan Data Murid'}
              </h2>
              {activeFolder === 'aktif' && (
                <p className="text-xs font-medium text-amber-800/80">
                  Data Murid Saujana 1 hingga Saujana 6
                </p>
              )}
              {activeFolder === 'tamat' && (
                <p className="text-xs font-medium text-teal-800/80">
                  Folder Murid Tamat Persekolahan
                </p>
              )}
            </div>
          </div>

          {activeFolder === 'aktif' && (
            <div className="flex flex-wrap items-center gap-1.5">
              {!isAdmin && !isUnlocked && (
                <button
                  type="button"
                  onClick={() => openPasscodeModal('view')}
                  className="h-9 inline-flex items-center justify-center gap-1.5 px-3 text-xs font-semibold text-white bg-[#0E5A36] hover:bg-emerald-900 rounded-xl shadow-sm transition-colors whitespace-nowrap shrink-0"
                >
                  <Lock className="w-3.5 h-3.5 shrink-0" />
                  Buka Paparan
                </button>
              )}
              {!isAdmin && isUnlocked && (
                <button
                  type="button"
                  onClick={handleLockAgain}
                  title="Kunci semula paparan data peribadi murid"
                  className="h-9 inline-flex items-center justify-center gap-1.5 px-3 text-xs font-semibold text-amber-900 bg-amber-100 border border-amber-300 hover:bg-amber-200 rounded-xl shadow-xs transition-colors whitespace-nowrap shrink-0"
                >
                  <Unlock className="w-3.5 h-3.5 text-[#92400E] shrink-0" />
                  Kunci Semula
                </button>
              )}
              {isAdmin && (
                <>
                  {passcodeSource === 'unconfigured' && (
                    <button
                      type="button"
                      onClick={() => openPasscodeModal('view')}
                      title="Tetapkan kata laluan paparan untuk guru-guru"
                      className="h-9 inline-flex items-center justify-center gap-1.5 px-3 text-xs font-semibold text-emerald-900 bg-emerald-50/90 border border-emerald-200 hover:bg-emerald-100/80 rounded-xl shadow-xs transition-colors whitespace-nowrap shrink-0"
                    >
                      <KeyRound className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                      Tetap Kata Laluan
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={syncingPdfData}
                    onClick={() => void handleSyncFromPdf(false)}
                    title="Padankan No. KP, Tarikh Lahir, Umur & No. OKU mengikut nama murid daripada PDF (kelas tidak diubah)"
                    className="h-9 inline-flex items-center justify-center gap-1.5 px-3 text-xs font-semibold text-teal-900 bg-teal-50/90 border border-teal-200 hover:bg-teal-100/80 rounded-xl shadow-xs transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
                  >
                    <RefreshCw
                      className={`w-3.5 h-3.5 text-teal-700 shrink-0 ${
                        syncingPdfData ? 'animate-spin' : ''
                      }`}
                    />
                    {syncingPdfData ? 'Menyelaras...' : 'Selaras IC/PDF'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setBulkOpen(true)}
                    className="h-9 inline-flex items-center justify-center gap-1.5 px-3 text-xs font-semibold text-[#92400E] bg-amber-50/90 border border-amber-200 hover:bg-amber-100/80 rounded-xl shadow-xs transition-colors whitespace-nowrap shrink-0"
                  >
                    <Upload className="w-3.5 h-3.5 text-[#B45309] shrink-0" />
                    {isEn ? 'Bulk Import' : 'Masuk Pukal'}
                  </button>
                </>
              )}
              <button
                type="button"
                disabled={exportingPdf}
                onClick={() => void handleProtectedAction('pdf')}
                className="h-9 inline-flex items-center justify-center gap-1.5 px-3 text-xs font-semibold text-slate-700 bg-white/90 border border-slate-200 hover:bg-red-50/70 hover:border-red-200 rounded-xl shadow-xs transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
              >
                <FileDown className="w-3.5 h-3.5 text-[#991B1B] shrink-0" />
                {exportingPdf ? 'Menjana...' : 'PDF'}
              </button>
              <button
                type="button"
                onClick={() => void handleProtectedAction('excel')}
                className="h-9 inline-flex items-center justify-center gap-1.5 px-3 text-xs font-semibold text-slate-700 bg-white/90 border border-slate-200 hover:bg-amber-50/70 hover:border-amber-200 rounded-xl shadow-xs transition-colors whitespace-nowrap shrink-0"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                Excel
              </button>
              <button
                type="button"
                onClick={() => void handleProtectedAction('print')}
                className="h-9 inline-flex items-center justify-center gap-1.5 px-3 text-xs font-semibold text-slate-700 bg-white/90 border border-slate-200 hover:bg-slate-100 rounded-xl shadow-xs transition-colors whitespace-nowrap shrink-0"
              >
                <Printer className="w-3.5 h-3.5 text-slate-600 shrink-0" />
                Cetak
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
          )}
        </div>
      </div>

      {/* HUB: 2 Folders */}
      {activeFolder === 'hub' && (
        <div className="apple-card rounded-3xl p-5 sm:p-7">
          <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-4 text-center sm:text-left">
            {isEn ? 'Choose a folder' : 'Pilih Folder Pangkalan Data Murid'}
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 max-w-xl">
            <button
              type="button"
              onClick={() => setActiveFolder('aktif')}
              className="group relative w-full min-h-[188px] rounded-2xl text-white bg-gradient-to-br from-[#B45309] via-amber-600 to-amber-700 shadow-sm hover:shadow-md hover:-translate-y-0.5 active:scale-[0.98] transition-all flex flex-col items-center justify-center text-center p-5 overflow-hidden"
            >
              <span
                className="absolute top-0 left-0 h-2 w-14 rounded-br-lg bg-amber-300/85"
                aria-hidden="true"
              />
              <span
                className="absolute -top-8 -right-8 w-24 h-24 rounded-full bg-white/15 pointer-events-none"
                aria-hidden="true"
              />
              <div className="relative w-12 h-12 rounded-xl bg-white/20 backdrop-blur-xs flex items-center justify-center shadow-xs group-hover:scale-105 transition-transform">
                <FolderOpen className="w-6 h-6" />
              </div>
              <span className="relative mt-3 text-[10px] font-semibold uppercase tracking-wider text-amber-100">
                Folder 1
              </span>
              <span className="relative mt-0.5 text-sm sm:text-base font-bold leading-snug tracking-tight">
                Data Murid Saujana 1 – Saujana 6
              </span>
              <span className="relative mt-2 text-xs font-mono font-semibold text-white/95 tabular-nums">
                {students.length} murid aktif
              </span>
              <span className="relative mt-0.5 text-[11px] text-amber-100/90">
                Rekod individu, kelas, PDF &amp; Excel
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveFolder('tamat')}
              className="group relative w-full min-h-[188px] rounded-2xl text-white bg-gradient-to-br from-teal-700 via-emerald-600 to-teal-800 shadow-sm hover:shadow-md hover:-translate-y-0.5 active:scale-[0.98] transition-all flex flex-col items-center justify-center text-center p-5 overflow-hidden"
            >
              <span
                className="absolute top-0 left-0 h-2 w-14 rounded-br-lg bg-emerald-300/85"
                aria-hidden="true"
              />
              <span
                className="absolute -top-8 -right-8 w-24 h-24 rounded-full bg-white/15 pointer-events-none"
                aria-hidden="true"
              />
              <div className="relative w-12 h-12 rounded-xl bg-white/20 backdrop-blur-xs flex items-center justify-center shadow-xs group-hover:scale-105 transition-transform">
                <GraduationCap className="w-6 h-6" />
              </div>
              <span className="relative mt-3 text-[10px] font-semibold uppercase tracking-wider text-emerald-100">
                Folder 2
              </span>
              <span className="relative mt-0.5 text-sm sm:text-base font-bold leading-snug tracking-tight">
                Murid Tamat Persekolahan
              </span>
              <span className="relative mt-2 text-xs font-mono font-semibold text-white/95 tabular-nums">
                {graduatedStudents.length} murid tamat
              </span>
              <span className="relative mt-0.5 text-[11px] text-emerald-100/90">
                Pemulangan dokumen &amp; pengesahan waris
              </span>
            </button>
          </div>
        </div>
      )}

      {/* FOLDER 2: MURID TAMAT PERSEKOLAHAN */}
      {activeFolder === 'tamat' && (
        <MuridTamatFolder
          records={graduatedStudents}
          activeStudents={students}
          isAdmin={isAdmin}
          canEdit={canEdit}
          lang={lang}
          onBack={() => setActiveFolder('hub')}
          onRefresh={onRefresh}
          onToast={onToast}
        />
      )}

      {/* FOLDER 1: DATA MURID SAUJANA 1 - 6 */}
      {activeFolder === 'aktif' && (
      <>
      {!isSignedIn && (
        <div className="print:hidden flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-2xl bg-sky-50 border border-sky-200 text-xs text-sky-950">
          <div className="flex items-center gap-2 min-w-0">
            <LogIn className="w-4 h-4 text-sky-700 shrink-0" />
            <span>
              Sila log masuk dengan akaun Google guru terlebih dahulu untuk memuatkan senarai murid sekolah, kemudian masukkan kata laluan paparan (<strong>Klu: {passcodeClue}</strong>) untuk membuka data penuh &amp; muat turun PDF/Excel/Cetak.
            </span>
          </div>
          {onRequestLogin && (
            <button
              type="button"
              onClick={onRequestLogin}
              className="h-8 inline-flex items-center justify-center gap-1.5 px-3 text-xs font-semibold text-white bg-sky-700 hover:bg-sky-800 rounded-xl whitespace-nowrap shrink-0"
            >
              <LogIn className="w-3.5 h-3.5 shrink-0" />
              Log Masuk Google
            </button>
          )}
        </div>
      )}

      {isSignedIn && !isAdmin && !isUnlocked && (
        <div className="print:hidden flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 rounded-2xl bg-amber-50/90 border border-amber-200/80 text-xs text-amber-900">
          <div className="flex items-center gap-2 min-w-0">
            <Lock className="w-4 h-4 text-[#B45309] shrink-0" />
            <span>
              <strong>Paparan Terkunci:</strong> No. KP, Tarikh Lahir, Umur &amp; Kategori OKU ditutup pada paparan umum. Masukkan kata laluan guru (<strong>Klu: {passcodeClue}</strong>) untuk melihat keseluruhan data, memuat turun PDF/Excel atau mencetak.
            </span>
          </div>
          <button
            type="button"
            onClick={() => openPasscodeModal('view')}
            className="h-8 inline-flex items-center justify-center gap-1.5 px-3 text-xs font-semibold text-white bg-[#0E5A36] hover:bg-emerald-900 rounded-xl whitespace-nowrap shrink-0"
          >
            <Unlock className="w-3.5 h-3.5 shrink-0" />
            Buka Kunci
          </button>
        </div>
      )}

      {isSignedIn && !isAdmin && isUnlocked && (
        <div className="print:hidden flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900">
          <div className="flex items-center gap-2 min-w-0">
            <Unlock className="w-4 h-4 text-emerald-700 shrink-0" />
            <span>
              <strong>Paparan Penuh Dibuka:</strong> Anda kini boleh melihat semua data murid, memuat turun PDF/Excel dan mencetak.
            </span>
          </div>
          <button
            type="button"
            onClick={handleLockAgain}
            className="h-8 inline-flex items-center justify-center gap-1.5 px-3 text-xs font-semibold text-emerald-900 bg-white border border-emerald-300 hover:bg-emerald-100 rounded-xl whitespace-nowrap shrink-0"
          >
            <Lock className="w-3.5 h-3.5 shrink-0" />
            Kunci Semula
          </button>
        </div>
      )}

      {/* Print-only official heading (only visible when unlocked) */}
      {isUnlocked && (
        <div className="hidden print:block text-center border-b-2 border-slate-900 pb-2 mb-3">
          <h2 className="text-sm font-bold text-slate-900 uppercase">{SCHOOL_INFO.nama}</h2>
          <p className="text-xs font-semibold text-slate-700">{SCHOOL_INFO.program}</p>
          <p className="text-xs font-bold text-slate-900 mt-1">
            SENARAI PANGKALAN DATA MURID PPKI — {filterKelas === 'Semua' ? 'SEMUA KELAS (SAUJANA 1 – SAUJANA 6)' : filterKelas.toUpperCase()} ({filtered.length} MURID)
          </p>
        </div>
      )}

      {/* Filters & Search */}
      <div className={`apple-card rounded-3xl overflow-hidden ${!isUnlocked ? 'print:hidden' : ''}`}>
        <div className="h-1.5 bg-gradient-to-r from-[#B45309] via-amber-500 to-yellow-400 print:hidden" />
        <div className="p-4 sm:p-5 space-y-4">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3 print:hidden">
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
                {SORT_LABELS.filter(
                  (opt) =>
                    !maskNoKp ||
                    opt.value === 'kelas_nama' ||
                    opt.value === 'nama_asc' ||
                    opt.value === 'nama_desc' ||
                    opt.value === 'jantina_l' ||
                    opt.value === 'jantina_p'
                ).map((opt) => (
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
                placeholder={maskNoKp ? 'Cari nama atau kelas...' : 'Cari nama, No. KP, umur, OKU...'}
                className="w-full min-h-[42px] pl-10 pr-3.5 py-2 text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#B45309]"
              />
            </div>
          </div>
        </div>

        {/* Table (fit landscape width without horizontal scroll) */}
        <div className="border border-slate-200/80 rounded-2xl bg-white/80 overflow-hidden">
          <table className="w-full table-fixed text-xs">
            <thead className="bg-slate-50 text-[11px] text-slate-600 border-b border-slate-200">
              <tr>
                <th className={`py-2 px-1.5 text-center font-semibold ${isAdmin ? 'w-[4%]' : 'w-[5%]'}`}>Bil</th>
                <th className={`py-2 px-2 text-left font-semibold ${isAdmin ? 'w-[23%]' : 'w-[26%]'}`}>
                  <button
                    type="button"
                    onClick={() => handleHeaderSort('nama')}
                    className="inline-flex items-center gap-1 hover:text-[#92400E] transition-colors truncate max-w-full"
                  >
                    <span className="truncate">Nama Murid</span>
                    {renderSortIcon('nama')}
                  </button>
                </th>
                <th className="py-2 px-1.5 text-left font-semibold w-[13%]">
                  <button
                    type="button"
                    onClick={() => handleHeaderSort('kelas')}
                    className="inline-flex items-center gap-1 hover:text-[#92400E] transition-colors truncate max-w-full"
                  >
                    <span className="truncate">Kelas</span>
                    {renderSortIcon('kelas')}
                  </button>
                </th>
                <th className={`py-2 px-1 text-center font-semibold ${isAdmin ? 'w-[8%]' : 'w-[9%]'}`}>
                  <button
                    type="button"
                    onClick={() => handleHeaderSort('jantina')}
                    className="inline-flex items-center justify-center gap-1 hover:text-[#92400E] transition-colors truncate max-w-full"
                  >
                    <span className="truncate">Jantina</span>
                    {renderSortIcon('jantina')}
                  </button>
                </th>
                <th className={`py-2 px-1.5 text-center font-semibold ${isAdmin ? 'w-[13%]' : 'w-[14%]'}`}>
                  {maskNoKp ? (
                    <span>No. KP</span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleHeaderSort('noKp')}
                      className="inline-flex items-center justify-center gap-1 hover:text-[#92400E] transition-colors truncate max-w-full"
                    >
                      <span className="truncate">No. KP</span>
                      {renderSortIcon('noKp')}
                    </button>
                  )}
                </th>
                <th className={`py-2 px-1.5 text-center font-semibold ${isAdmin ? 'w-[10%]' : 'w-[11%]'}`}>
                  {maskNoKp ? (
                    <span>T. Lahir</span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleHeaderSort('tarikhLahir')}
                      className="inline-flex items-center justify-center gap-1 hover:text-[#92400E] transition-colors truncate max-w-full"
                    >
                      <span className="truncate">T. Lahir</span>
                      {renderSortIcon('tarikhLahir')}
                    </button>
                  )}
                </th>
                <th className={`py-2 px-1 text-center font-semibold ${isAdmin ? 'w-[7%]' : 'w-[8%]'}`}>
                  {maskNoKp ? (
                    <span>Umur</span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleHeaderSort('umur')}
                      className="inline-flex items-center justify-center gap-1 hover:text-[#92400E] transition-colors truncate max-w-full"
                    >
                      <span className="truncate">Umur</span>
                      {renderSortIcon('umur')}
                    </button>
                  )}
                </th>
                <th className="py-2 px-2 text-left font-semibold w-[14%]">
                  {maskNoKp ? (
                    <span>Kategori OKU</span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleHeaderSort('kategoriOku')}
                      className="inline-flex items-center gap-1 hover:text-[#92400E] transition-colors truncate max-w-full"
                    >
                      <span className="truncate">Kategori OKU</span>
                      {renderSortIcon('kategoriOku')}
                    </button>
                  )}
                </th>
                {isAdmin && (
                  <th className="py-2 px-1 text-center font-semibold w-[8%]">
                    Tindakan
                  </th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={isAdmin ? 9 : 8} className="py-10 text-center text-slate-500 text-sm">
                    Tiada rekod murid sepadan dengan carian semasa.
                  </td>
                </tr>
              ) : (
                filtered.map((stu, idx) => {
                  const effectiveDob = getEffectiveDob(stu.tarikhLahir, stu.noKp);
                  const age = getEffectiveAge(stu.tarikhLahir, stu.noKp);
                  const icDisplay = formatNoKp(stu.noKp);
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
                      <td className="py-2 px-1.5 text-center font-mono tabular-nums text-slate-500">
                        {idx + 1}
                      </td>
                      <td className="py-2 px-2 font-medium text-slate-900 break-words leading-snug">
                        {stu.nama}
                      </td>
                      <td
                        className="py-1.5 px-1.5"
                        onClick={isAdmin ? (e) => e.stopPropagation() : undefined}
                        onKeyDown={isAdmin ? (e) => e.stopPropagation() : undefined}
                      >
                        {isAdmin ? (
                          <select
                            aria-label={`Tukar kelas bagi ${stu.nama}`}
                            value={stu.kelas}
                            disabled={movingId === stu.id}
                            onChange={(e) =>
                              void handleMoveKelas(stu, e.target.value as KelasName)
                            }
                            className="w-full h-7 px-1.5 text-[11px] font-semibold text-[#92400E] bg-amber-50/70 border border-amber-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#B45309] disabled:opacity-60 cursor-pointer"
                          >
                            {KELAS_LIST.map((k) => (
                              <option key={k} value={k}>
                                {k}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <span className="text-slate-700 break-words">{stu.kelas}</span>
                        )}
                      </td>
                      <td className="py-2 px-1 text-center text-slate-700 truncate">
                        {stu.jantina === 'L' ? 'Lelaki' : 'Perempuan'}
                      </td>
                      <td className="py-2 px-1.5 text-center font-mono tabular-nums text-[11px] text-slate-800 whitespace-nowrap overflow-hidden">
                        {maskNoKp ? (
                          <button
                            type="button"
                            onClick={() => openPasscodeModal('view')}
                            aria-label="No. Kad Pengenalan dikunci"
                            title={`Klik untuk membuka kunci (Klu: ${passcodeClue})`}
                            className="inline-flex items-center justify-center gap-1 text-slate-400 hover:text-[#0E5A36] tracking-wider select-none transition-colors"
                          >
                            <Lock className="w-3 h-3 shrink-0" aria-hidden="true" />
                            <span>••••••-••-••••</span>
                          </button>
                        ) : (
                          icDisplay || '-'
                        )}
                      </td>
                      <td className="py-2 px-1.5 text-center font-mono tabular-nums text-[11px] text-slate-700 whitespace-nowrap">
                        {maskNoKp ? (
                          <span className="text-slate-300 tracking-wider select-none">••/••/••••</span>
                        ) : (
                          formatTarikhLahir(effectiveDob)
                        )}
                      </td>
                      <td className="py-2 px-1 text-center font-mono tabular-nums text-[11px] text-slate-800 font-semibold whitespace-nowrap">
                        {maskNoKp ? (
                          <span className="text-slate-300 select-none">••</span>
                        ) : age !== null ? (
                          `${age} thn`
                        ) : (
                          '-'
                        )}
                      </td>
                      <td className="py-2 px-2 text-slate-600 text-[11px] break-words leading-snug">
                        {maskNoKp ? (
                          <span className="text-slate-300 tracking-wider select-none">••••••••</span>
                        ) : (
                          stu.kategoriOku || '-'
                        )}
                      </td>
                      {isAdmin && (
                        <td
                          className="py-1.5 px-1 text-center"
                          onClick={(e) => e.stopPropagation()}
                          onKeyDown={(e) => e.stopPropagation()}
                        >
                          <button
                            type="button"
                            aria-label={`Buang ${stu.nama}`}
                            title="Buang murid ini"
                            disabled={deletingId === stu.id}
                            onClick={() => setConfirmDeleteId(stu.id)}
                            className="inline-flex items-center justify-center gap-1 px-2 py-1 text-[11px] font-semibold text-red-700 bg-red-50 hover:bg-red-100 border border-red-200/80 rounded-lg transition-colors whitespace-nowrap disabled:opacity-60 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5 shrink-0" />
                            <span className="hidden lg:inline">Buang</span>
                          </button>
                        </td>
                      )}
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
        {isAdmin && filtered.length > 0 && (
          <p className="text-[11px] text-slate-500 px-1">
            Tip: Tukar kedudukan kelas terus melalui menu lungsur lajur <strong>Kelas</strong>, klik butang <strong>Buang</strong> untuk memadam murid, atau klik baris murid untuk menyunting No. KP dan maklumat waris.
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

                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    No. Kad Pengenalan (MyKad / MyKid)
                  </label>
                  <input
                    type="text"
                    maxLength={MAX_LENGTHS.noKp}
                    value={form.noKp}
                    onChange={(e) => handleNoKpChange(e.target.value)}
                    placeholder="Contoh: 120514-02-5431 atau 120514025431"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#B45309] font-mono"
                  />
                  <p
                    className={`text-[11px] mt-1 ${
                      parseMalaysianIc(form.noKp) ? 'text-emerald-700 font-medium' : 'text-slate-500'
                    }`}
                  >
                    {parseMalaysianIc(form.noKp)
                      ? 'Tarikh lahir & umur dijana automatik daripada No. Kad Pengenalan.'
                      : 'Masukkan 12 digit No. KP untuk menjana tarikh lahir dan umur secara automatik.'}
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Tarikh Lahir {parseMalaysianIc(form.noKp) ? '(Automatik)' : ''}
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
                    {getEffectiveAge(form.tarikhLahir, form.noKp) !== null
                      ? `${getEffectiveAge(form.tarikhLahir, form.noKp)} tahun`
                      : calculateAgeFromDob(form.tarikhLahir) !== null
                      ? `${calculateAgeFromDob(form.tarikhLahir)} tahun`
                      : 'Isi No. KP / Tarikh Lahir'}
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
                    Maklumat Waris & OKU (Pilihan — peribadi Owner sahaja)
                  </h4>
                  {loadingPrivate && (
                    <span className="text-xs text-slate-400">Memuatkan...</span>
                  )}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="sm:col-span-2">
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
      {confirmDeleteId && (() => {
        const targetStu = students.find((s) => s.id === confirmDeleteId);
        return (
          <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="bg-white rounded-3xl border border-slate-200 shadow-2xl max-w-md w-full p-6">
              <h3 className="text-base font-bold text-slate-900">Buang rekod murid ini?</h3>
              {targetStu && (
                <div className="mt-2.5 px-3 py-2 rounded-xl bg-red-50 border border-red-100 text-sm font-bold text-red-900">
                  {targetStu.nama}{' '}
                  <span className="font-normal text-red-700">({targetStu.kelas})</span>
                </div>
              )}
              <p className="text-sm text-slate-600 mt-2.5 leading-relaxed">
                Tindakan ini akan membuang <strong>semua data individu murid ini secara kekal</strong> di seluruh papan pemuka, termasuk Data Murid, maklumat waris, Rekod Kehadiran, Lejar Yuran &amp; bayaran, Buku Tunai, Tempahan Baju dan Pendaftaran Murid.
              </p>
              <div className="flex items-center justify-end gap-1.5 mt-6">
                <button
                  type="button"
                  disabled={Boolean(deletingId)}
                  onClick={() => setConfirmDeleteId(null)}
                  className="h-9 inline-flex items-center justify-center px-3 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-xl whitespace-nowrap shrink-0 disabled:opacity-60"
                >
                  Batal
                </button>
                <button
                  type="button"
                  disabled={Boolean(deletingId)}
                  onClick={() => handleDelete(confirmDeleteId)}
                  className="h-9 inline-flex items-center justify-center gap-1.5 px-3 text-xs font-semibold text-white bg-red-700 hover:bg-red-800 rounded-xl whitespace-nowrap shrink-0 disabled:opacity-60"
                >
                  <Trash2 className="w-3.5 h-3.5 shrink-0" />
                  {deletingId ? 'Membuang...' : 'Buang Murid'}
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Teacher Passcode Modal (server-verified, clue: APDM) */}
      {passcodeModalOpen && (() => {
        const isSetupMode = isAdmin && passcodeSource === 'unconfigured';
        const actionLabel =
          pendingAction === 'pdf'
            ? 'memuat turun fail PDF'
            : pendingAction === 'excel'
            ? 'memuat turun fail Excel'
            : pendingAction === 'print'
            ? 'mencetak senarai murid'
            : 'melihat keseluruhan data murid';
        return (
          <div className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-xs flex items-center justify-center p-4 print:hidden">
            <div className="bg-white rounded-3xl border border-slate-200 shadow-2xl max-w-md w-full overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-amber-50/60">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-[#0E5A36] text-white flex items-center justify-center shrink-0">
                    {isSetupMode ? <KeyRound className="w-4 h-4" /> : <Lock className="w-4 h-4" />}
                  </div>
                  <div>
                    <h3 className="text-sm sm:text-base font-bold text-slate-900">
                      {isSetupMode ? 'Tetapkan Kata Laluan Guru' : 'Kata Laluan Paparan Murid'}
                    </h3>
                    <p className="text-[11px] text-slate-600">
                      {isSetupMode
                        ? 'Tetapan awal Owner untuk akses paparan cikgu-cikgu.'
                        : `Masukkan kata laluan untuk ${actionLabel}.`}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setPasscodeModalOpen(false)}
                  className="p-1.5 text-slate-500 hover:text-slate-900 rounded-xl"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handlePasscodeSubmit} className="p-6 space-y-4">
                <div className="flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
                  <KeyRound className="w-4 h-4 text-[#B45309] shrink-0" />
                  <span>
                    Klu Kata Laluan: <strong className="tracking-wide">{passcodeClue}</strong>
                  </span>
                </div>

                {!isSetupMode && passcodeConfigured === false ? (
                  <div className="px-3.5 py-3 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-700 leading-relaxed">
                    Kata laluan paparan murid belum ditetapkan oleh <strong>Owner</strong>. Sila hubungi Owner untuk menetapkannya terlebih dahulu.
                  </div>
                ) : (
                  <>
                    <div>
                      <label
                        htmlFor="student-passcode-input"
                        className="block text-xs font-semibold text-slate-700 mb-1"
                      >
                        {isSetupMode ? 'Kata Laluan Baharu' : 'Kata Laluan'}
                      </label>
                      <div className="relative">
                        <input
                          id="student-passcode-input"
                          type={showPasscodeChars ? 'text' : 'password'}
                          autoFocus
                          autoComplete="off"
                          maxLength={64}
                          value={passcodeInput}
                          onChange={(e) => {
                            setPasscodeInput(e.target.value);
                            if (passcodeError) setPasscodeError('');
                          }}
                          placeholder="Masukkan kata laluan..."
                          className="w-full h-11 pl-3.5 pr-10 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#0E5A36]"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPasscodeChars((v) => !v)}
                          aria-label={showPasscodeChars ? 'Sembunyi aksara' : 'Tunjuk aksara'}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700"
                        >
                          {showPasscodeChars ? (
                            <EyeOff className="w-4 h-4" />
                          ) : (
                            <Eye className="w-4 h-4" />
                          )}
                        </button>
                      </div>
                    </div>

                    {isSetupMode && (
                      <div>
                        <label
                          htmlFor="student-passcode-confirm"
                          className="block text-xs font-semibold text-slate-700 mb-1"
                        >
                          Sahkan Kata Laluan
                        </label>
                        <input
                          id="student-passcode-confirm"
                          type={showPasscodeChars ? 'text' : 'password'}
                          autoComplete="off"
                          maxLength={64}
                          value={passcodeConfirm}
                          onChange={(e) => {
                            setPasscodeConfirm(e.target.value);
                            if (passcodeError) setPasscodeError('');
                          }}
                          placeholder="Ulang kata laluan..."
                          className="w-full h-11 px-3.5 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#0E5A36]"
                        />
                      </div>
                    )}
                  </>
                )}

                {passcodeError && (
                  <p className="text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-xl px-3 py-2">
                    {passcodeError}
                  </p>
                )}

                <div className="flex items-center justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setPasscodeModalOpen(false)}
                    className="h-9 inline-flex items-center justify-center px-3.5 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-xl"
                  >
                    Batal
                  </button>
                  {(isSetupMode || passcodeConfigured !== false) && (
                    <button
                      type="submit"
                      disabled={verifyingPasscode}
                      className="h-9 inline-flex items-center justify-center gap-1.5 px-4 text-xs font-semibold text-white bg-[#0E5A36] hover:bg-emerald-900 rounded-xl shadow-sm disabled:opacity-60"
                    >
                      <Unlock className="w-3.5 h-3.5 shrink-0" />
                      {verifyingPasscode
                        ? 'Mengesahkan...'
                        : isSetupMode
                        ? 'Simpan Kata Laluan'
                        : 'Buka Kunci'}
                    </button>
                  )}
                </div>
              </form>
            </div>
          </div>
        );
      })()}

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
      </>
      )}
    </div>
  );
};
