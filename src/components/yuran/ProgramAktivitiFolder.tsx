import React from 'react';
import {
  ArrowLeft,
  ArrowUpRight,
  Banknote,
  CalendarRange,
  Pencil,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import {
  KELAS_LIST,
  PROGRAM_STATUS_OPTIONS,
  type CashbookEntryRecord,
  type KelasName,
  type MbpkFeeRecord,
  type ProgramStatus,
  type YuranProgramRecord,
} from '../../types';
import { formatRm, roundRm } from '../../lib/yuranSeedData';
import {
  createProgramCashOutEntries,
  createYuranProgram,
  deleteCashbookEntry,
  deleteYuranProgram,
  updateYuranProgram,
} from '../../lib/dataService';
import { formatTarikhPendek, toDateStr } from '../../lib/dateUtils';
import { BackToHomeButton } from '../BackToHomeButton';

interface ProgramAktivitiFolderProps {
  programs: YuranProgramRecord[];
  cashbookEntries: CashbookEntryRecord[];
  fees: MbpkFeeRecord[];
  isAdmin: boolean;
  onJumpToCashbook: (kelas: KelasName) => void;
  onRefresh: () => Promise<void>;
  onBackToFolders: () => void;
  onGoHome: () => void;
  onToast: (msg: string, tone?: 'success' | 'error') => void;
}

type TargetScope = 'keseluruhan' | 'individu' | 'pukal';
type SplitMode = 'single' | 'equal' | 'custom';

function ProgramStatusBadge({ status }: { status: ProgramStatus }) {
  if (status === 'Selesai') {
    return (
      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200">
        Selesai
      </span>
    );
  }
  if (status === 'Berjalan') {
    return (
      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-800 border border-amber-200">
        Berjalan
      </span>
    );
  }
  return (
    <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-700 border border-slate-200">
      Dirancang
    </span>
  );
}

const EMPTY_PROGRAM_FORM = {
  nama: '',
  tarikhMula: toDateStr(new Date()),
  tarikhTamat: '',
  kelasTerlibat: [...KELAS_LIST] as KelasName[],
  bajet: '0',
  status: 'Dirancang' as ProgramStatus,
  penyelaras: '',
  catatan: '',
};

export const ProgramAktivitiFolder: React.FC<ProgramAktivitiFolderProps> = ({
  programs,
  cashbookEntries,
  fees,
  isAdmin,
  onJumpToCashbook,
  onRefresh,
  onBackToFolders,
  onGoHome,
  onToast,
}) => {
  // Add / Edit Program Modal
  const [showProgramModal, setShowProgramModal] = React.useState(false);
  const [editingProgramId, setEditingProgramId] = React.useState<string | null>(null);
  const [progForm, setProgForm] = React.useState(EMPTY_PROGRAM_FORM);
  const [savingProg, setSavingProg] = React.useState(false);

  // Cash-out modal (linked directly to Buku Tunai Murid!)
  const [cashOutProgram, setCashOutProgram] = React.useState<YuranProgramRecord | null>(null);
  const [targetScope, setTargetScope] = React.useState<TargetScope>('keseluruhan');
  const [splitMode, setSplitMode] = React.useState<SplitMode>('single');
  const [singleKelas, setSingleKelas] = React.useState<KelasName>('Saujana 1');
  const [totalAmount, setTotalAmount] = React.useState('');
  const [equalKelas, setEqualKelas] = React.useState<KelasName[]>([...KELAS_LIST]);
  const [customAmounts, setCustomAmounts] = React.useState<Record<KelasName, string>>({
    'Saujana 1': '',
    'Saujana 2': '',
    'Saujana 3': '',
    'Saujana 4': '',
    'Saujana 5': '',
    'Saujana 6': '',
  });
  const [individuFeeId, setIndividuFeeId] = React.useState('');
  const [pukalKelasFilter, setPukalKelasFilter] = React.useState<'Semua' | KelasName>('Semua');
  const [pukalFeeIds, setPukalFeeIds] = React.useState<string[]>([]);
  const [outDate, setOutDate] = React.useState(() => toDateStr(new Date()));
  const [outButiran, setOutButiran] = React.useState('');
  const [outRef, setOutRef] = React.useState('');
  const [outNote, setOutNote] = React.useState('');
  const [savingOut, setSavingOut] = React.useState(false);

  const [confirmDeleteProgId, setConfirmDeleteProgId] = React.useState<string | null>(null);
  const [deletingTxId, setDeletingTxId] = React.useState<string | null>(null);

  const sortedFees = React.useMemo(
    () =>
      [...fees].sort((a, b) => {
        const c = a.kelas.localeCompare(b.kelas, 'ms');
        return c !== 0 ? c : a.nama.localeCompare(b.nama, 'ms');
      }),
    [fees]
  );

  const pukalVisibleFees = React.useMemo(() => {
    if (pukalKelasFilter === 'Semua') return sortedFees;
    return sortedFees.filter((f) => f.kelas === pukalKelasFilter);
  }, [sortedFees, pukalKelasFilter]);

  const txByProgram = React.useMemo(() => {
    const map = new Map<string, CashbookEntryRecord[]>();
    for (const entry of cashbookEntries) {
      if (entry.jenis === 'keluar' && entry.programId) {
        const list = map.get(entry.programId) || [];
        list.push(entry);
        map.set(entry.programId, list);
      }
    }
    return map;
  }, [cashbookEntries]);

  const kpis = React.useMemo(() => {
    const totalBajet = roundRm(programs.reduce((a, p) => a + roundRm(p.bajet), 0));
    const totalSpent = roundRm(
      cashbookEntries
        .filter((e) => e.jenis === 'keluar' && Boolean(e.programId))
        .reduce((a, e) => a + roundRm(e.amaun), 0)
    );
    return {
      count: programs.length,
      totalBajet,
      totalSpent,
      bakiBajet: roundRm(totalBajet - totalSpent),
    };
  }, [programs, cashbookEntries]);

  const openNewProgram = () => {
    setEditingProgramId(null);
    setProgForm({
      ...EMPTY_PROGRAM_FORM,
      tarikhMula: toDateStr(new Date()),
      kelasTerlibat: [...KELAS_LIST],
    });
    setShowProgramModal(true);
  };

  const openEditProgram = (p: YuranProgramRecord) => {
    setEditingProgramId(p.id);
    setProgForm({
      nama: p.nama,
      tarikhMula: p.tarikhMula,
      tarikhTamat: p.tarikhTamat || '',
      kelasTerlibat: p.kelasTerlibat.length > 0 ? [...p.kelasTerlibat] : [...KELAS_LIST],
      bajet: String(p.bajet),
      status: p.status,
      penyelaras: p.penyelaras || '',
      catatan: p.catatan || '',
    });
    setShowProgramModal(true);
  };

  const toggleProgKelas = (kelas: KelasName) => {
    setProgForm((f) => {
      const exists = f.kelasTerlibat.includes(kelas);
      if (exists && f.kelasTerlibat.length === 1) return f; // Keep at least 1 class
      return {
        ...f,
        kelasTerlibat: exists
          ? f.kelasTerlibat.filter((k) => k !== kelas)
          : [...f.kelasTerlibat, kelas],
      };
    });
  };

  const handleSaveProgram = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin || savingProg) return;
    if (progForm.nama.trim().length < 2) {
      onToast('Sila masukkan nama program yang sah.', 'error');
      return;
    }

    setSavingProg(true);
    try {
      const payload = {
        nama: progForm.nama.trim(),
        tarikhMula: progForm.tarikhMula,
        tarikhTamat: progForm.tarikhTamat,
        kelasTerlibat: progForm.kelasTerlibat,
        bajet: parseFloat(progForm.bajet) || 0,
        status: progForm.status,
        penyelaras: progForm.penyelaras,
        catatan: progForm.catatan,
      };
      if (editingProgramId) {
        await updateYuranProgram(editingProgramId, payload);
        onToast('Maklumat program berjaya dikemaskini.');
      } else {
        const newId = await createYuranProgram(payload);
        setEditingProgramId(newId);
        onToast(`Program "${payload.nama}" berjaya ditambah.`);
      }
      await onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal menyimpan program.', 'error');
    } finally {
      setSavingProg(false);
    }
  };

  const handleDeleteProgram = async (id: string) => {
    if (!isAdmin) return;
    try {
      await deleteYuranProgram(id);
      onToast('Program telah dipadam. Rekod sejarah Buku Tunai yang lama masih dikekalkan.');
      setConfirmDeleteProgId(null);
      await onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal memadam program.', 'error');
    }
  };

  const openCashOutModal = (prog: YuranProgramRecord) => {
    setCashOutProgram(prog);
    const involved = prog.kelasTerlibat.length > 0 ? prog.kelasTerlibat : [...KELAS_LIST];
    setTargetScope('keseluruhan');
    setSplitMode(involved.length === 1 ? 'single' : 'equal');
    setSingleKelas(involved[0]);
    setEqualKelas([...involved]);
    setIndividuFeeId(sortedFees[0]?.id || '');
    setPukalKelasFilter(involved.length === 1 ? involved[0] : 'Semua');
    setPukalFeeIds([]);
    setTotalAmount('');
    setCustomAmounts({
      'Saujana 1': '',
      'Saujana 2': '',
      'Saujana 3': '',
      'Saujana 4': '',
      'Saujana 5': '',
      'Saujana 6': '',
    });
    setOutDate(toDateStr(new Date()));
    setOutButiran(`Program: ${prog.nama}`);
    setOutRef('');
    setOutNote('');
  };

  const togglePukalStudent = (feeId: string) => {
    setPukalFeeIds((prev) =>
      prev.includes(feeId) ? prev.filter((id) => id !== feeId) : [...prev, feeId]
    );
  };

  const toggleEqualKelas = (k: KelasName) => {
    setEqualKelas((prev) => {
      if (prev.includes(k)) {
        if (prev.length === 1) return prev;
        return prev.filter((x) => x !== k);
      }
      return [...prev, k];
    });
  };

  const computeAllocations = (): {
    kelas: KelasName;
    amaun: number;
    feeId?: string;
    studentName?: string;
  }[] => {
    if (targetScope === 'individu') {
      const stu = sortedFees.find((f) => f.id === individuFeeId);
      const val = roundRm(parseFloat(totalAmount) || 0);
      if (!stu || val <= 0) return [];
      return [{ kelas: stu.kelas, amaun: val, feeId: stu.id, studentName: stu.nama }];
    }
    if (targetScope === 'pukal') {
      const perStu = roundRm(parseFloat(totalAmount) || 0);
      if (perStu <= 0 || pukalFeeIds.length === 0) return [];
      return pukalFeeIds
        .map((id) => sortedFees.find((f) => f.id === id))
        .filter((f): f is MbpkFeeRecord => Boolean(f))
        .map((f) => ({ kelas: f.kelas, amaun: perStu, feeId: f.id, studentName: f.nama }));
    }
    if (splitMode === 'single') {
      const val = roundRm(parseFloat(totalAmount) || 0);
      return val > 0 ? [{ kelas: singleKelas, amaun: val }] : [];
    }
    if (splitMode === 'equal') {
      const val = roundRm(parseFloat(totalAmount) || 0);
      if (val <= 0 || equalKelas.length === 0) return [];
      const totalSen = Math.round(val * 100);
      const baseSen = Math.floor(totalSen / equalKelas.length);
      let remSen = totalSen - baseSen * equalKelas.length;
      return equalKelas.map((kelas) => {
        const sen = baseSen + (remSen > 0 ? 1 : 0);
        if (remSen > 0) remSen--;
        return { kelas, amaun: sen / 100 };
      });
    }
    return KELAS_LIST.map((kelas) => ({
      kelas,
      amaun: roundRm(parseFloat(customAmounts[kelas]) || 0),
    })).filter((a) => a.amaun > 0);
  };

  const previewAllocations = computeAllocations();
  const previewTotal = roundRm(
    previewAllocations.reduce((acc, a) => acc + a.amaun, 0)
  );

  const handleSaveCashOut = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cashOutProgram || !isAdmin || savingOut) return;
    if (previewAllocations.length === 0 || previewTotal <= 0) {
      onToast(
        targetScope === 'pukal'
          ? 'Sila pilih sekurang-kurangnya seorang murid dan masukkan amaun yang sah.'
          : 'Sila masukkan amaun pengeluaran yang sah.',
        'error'
      );
      return;
    }

    setSavingOut(true);
    try {
      const written = await createProgramCashOutEntries({
        programId: cashOutProgram.id,
        programNama: cashOutProgram.nama,
        tarikh: outDate,
        butiran: outButiran.trim() || `Program: ${cashOutProgram.nama}`,
        noRujukan: outRef,
        catatan: outNote,
        allocations: previewAllocations,
      });
      onToast(
        targetScope === 'individu'
          ? `Bayaran RM ${formatRm(previewTotal)} berjaya dipautkan ke Buku Tunai murid.`
          : targetScope === 'pukal'
          ? `Bayaran pukal RM ${formatRm(previewTotal)} berjaya direkodkan bagi ${written} murid.`
          : `Pengeluaran RM ${formatRm(previewTotal)} berjaya dipautkan ke ${written} Buku Tunai kelas.`
      );
      setCashOutProgram(null);
      await onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal merekod pengeluaran tunai.', 'error');
    } finally {
      setSavingOut(false);
    }
  };

  const handleDeleteLinkedTx = async (tx: CashbookEntryRecord) => {
    if (!isAdmin || deletingTxId) return;
    setDeletingTxId(tx.id);
    try {
      await deleteCashbookEntry(tx.id);
      onToast(`Pengeluaran RM ${formatRm(tx.amaun)} (${tx.kelas}) telah dipadam daripada Buku Tunai.`);
      await onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal memadam rekod pengeluaran.', 'error');
    } finally {
      setDeletingTxId(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* Toolbar */}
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
            Program &amp; Aktiviti
          </h2>

          <div className="flex flex-wrap items-center gap-2">
            {isAdmin && (
              <button
                type="button"
                onClick={openNewProgram}
                className="inline-flex items-center justify-center gap-1.5 h-9 px-3 text-xs font-semibold text-white bg-violet-700 hover:bg-violet-800 rounded-xl transition-colors whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5 shrink-0" />
                Program Baharu
              </button>
            )}
          </div>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="apple-card rounded-3xl p-4 sm:p-5">
          <div className="text-xs font-semibold text-violet-800">Jumlah Program</div>
          <div className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-slate-900">
            {kpis.count}
          </div>
        </div>
        <div className="apple-card rounded-3xl p-4 sm:p-5">
          <div className="text-xs font-semibold text-slate-600">Anggaran Bajet</div>
          <div className="mt-1.5 text-xl sm:text-2xl font-bold font-mono tabular-nums text-slate-900">
            RM {formatRm(kpis.totalBajet)}
          </div>
        </div>
        <div className="apple-card rounded-3xl p-4 sm:p-5">
          <div className="text-xs font-semibold text-rose-800">Pengeluaran Tunai</div>
          <div className="mt-1.5 text-xl sm:text-2xl font-bold font-mono tabular-nums text-rose-700">
            RM {formatRm(kpis.totalSpent)}
          </div>
        </div>
        <div className="apple-card rounded-3xl p-4 sm:p-5">
          <div className="text-xs font-semibold text-emerald-800">Baki Bajet</div>
          <div className="mt-1.5 text-xl sm:text-2xl font-bold font-mono tabular-nums text-emerald-700">
            RM {formatRm(kpis.bakiBajet)}
          </div>
        </div>
      </div>

      {/* Programs List */}
      {programs.length === 0 ? (
        <div className="apple-card rounded-3xl p-10 text-center space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-violet-50 text-violet-700 flex items-center justify-center mx-auto">
            <CalendarRange className="w-6 h-6" />
          </div>
          <h3 className="text-base font-bold text-slate-900">
            Belum ada program atau aktiviti direkodkan
          </h3>
          <p className="text-xs sm:text-sm text-slate-500 max-w-md mx-auto">
            {isAdmin
              ? 'Tambah program PPKI seperti Lawatan Sambil Belajar, Sukaneka atau Majlis Hari Lahir untuk memautkan terus pengeluaran wang tunai ke Buku Tunai Murid.'
              : 'Program & aktiviti PPKI akan dipaparkan di sini apabila ditambah oleh Pentadbir (Owner).'}
          </p>
          {isAdmin && (
            <button
              type="button"
              onClick={openNewProgram}
              className="inline-flex items-center gap-1.5 h-9 px-4 text-xs font-semibold text-white bg-violet-700 hover:bg-violet-800 rounded-xl"
            >
              <Plus className="w-3.5 h-3.5" />
              Tambah Program Pertama
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {programs.map((prog) => {
            const linkedTx = txByProgram.get(prog.id) || [];
            const spent = roundRm(linkedTx.reduce((a, t) => a + roundRm(t.amaun), 0));
            const pct =
              prog.bajet > 0 ? Math.min(100, Math.round((spent / prog.bajet) * 100)) : 0;

            return (
              <div
                key={prog.id}
                className="apple-card rounded-3xl p-5 space-y-4 border border-slate-200/80"
              >
                <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-3">
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-base font-bold text-slate-900">{prog.nama}</h3>
                      <ProgramStatusBadge status={prog.status} />
                    </div>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
                      <span>
                        Tarikh: <span className="font-medium text-slate-800">{formatTarikhPendek(prog.tarikhMula)}</span>
                        {prog.tarikhTamat ? ` – ${formatTarikhPendek(prog.tarikhTamat)}` : ''}
                      </span>
                      {prog.penyelaras && (
                        <span>
                          Penyelaras: <span className="font-medium text-slate-800">{prog.penyelaras}</span>
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-1 pt-0.5">
                      {prog.kelasTerlibat.map((k) => (
                        <span
                          key={k}
                          className="px-2 py-0.5 rounded-lg bg-violet-50 text-violet-800 border border-violet-100 text-[10.5px] font-semibold"
                        >
                          {k}
                        </span>
                      ))}
                    </div>
                    {prog.catatan && (
                      <p className="text-xs text-slate-500 pt-0.5">{prog.catatan}</p>
                    )}
                  </div>

                  {isAdmin && (
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => openCashOutModal(prog)}
                        className="inline-flex items-center gap-1.5 h-8 px-3 text-xs font-semibold text-white bg-rose-700 hover:bg-rose-800 rounded-xl transition-colors whitespace-nowrap"
                      >
                        <Banknote className="w-3.5 h-3.5" />
                        Pengeluaran Tunai
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditProgram(prog)}
                        className="inline-flex items-center gap-1 h-8 px-2.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                        Sunting
                      </button>
                      {confirmDeleteProgId === prog.id ? (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleDeleteProgram(prog.id)}
                            className="h-8 px-2.5 text-xs font-semibold text-white bg-rose-700 rounded-xl"
                          >
                            Pasti
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteProgId(null)}
                            className="h-8 px-2 text-xs font-semibold text-slate-600 bg-slate-100 rounded-xl"
                          >
                            Batal
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteProgId(prog.id)}
                          aria-label="Padam program"
                          className="h-8 w-8 inline-flex items-center justify-center rounded-xl text-rose-700 hover:bg-rose-50 transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  )}
                </div>

                {/* Budget Progress Bar */}
                <div className="rounded-2xl bg-slate-50 border border-slate-200/80 p-3.5 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="text-slate-600">
                      Bajet: <span className="font-mono font-bold text-slate-900">RM {formatRm(prog.bajet)}</span>
                    </span>
                    <span className="text-rose-700">
                      Dibelanjakan (Buku Tunai):{' '}
                      <span className="font-mono font-bold">RM {formatRm(spent)}</span>
                    </span>
                    <span className="text-emerald-700">
                      Baki:{' '}
                      <span className="font-mono font-bold">
                        RM {formatRm(roundRm(prog.bajet - spent))}
                      </span>
                    </span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-slate-200 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all ${
                        spent > prog.bajet && prog.bajet > 0 ? 'bg-rose-600' : 'bg-violet-600'
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>

                {/* Linked Cashbook Outflows */}
                <div className="space-y-2">
                  <div className="text-xs font-bold text-slate-700">
                    Pautan Transaksi Buku Tunai Murid ({linkedTx.length})
                  </div>
                  {linkedTx.length === 0 ? (
                    <div className="text-xs text-slate-500 italic">
                      Tiada pengeluaran wang tunai dipautkan kepada program ini lagi.
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-100 rounded-2xl border border-slate-200 overflow-hidden">
                      {linkedTx.map((tx) => (
                        <div
                          key={tx.id}
                          className="px-3.5 py-2.5 bg-white flex flex-wrap items-center justify-between gap-2 text-xs"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <button
                                type="button"
                                onClick={() => onJumpToCashbook(tx.kelas)}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-teal-50 text-teal-800 border border-teal-200 font-semibold hover:bg-teal-100 transition-colors"
                              >
                                {tx.kelas}
                                <ArrowUpRight className="w-3 h-3" />
                              </button>
                              <span className="text-slate-500">{formatTarikhPendek(tx.tarikh)}</span>
                              <span className="font-medium text-slate-900 truncate">
                                {tx.butiran}
                              </span>
                            </div>
                            {tx.noRujukan && (
                              <div className="text-[11px] text-slate-500 mt-0.5 font-mono">
                                Rujukan: {tx.noRujukan}
                              </div>
                            )}
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <span className="font-mono font-bold text-rose-700 tabular-nums">
                              - RM {formatRm(tx.amaun)}
                            </span>
                            {isAdmin && (
                              <button
                                type="button"
                                onClick={() => handleDeleteLinkedTx(tx)}
                                disabled={deletingTxId === tx.id}
                                className="h-7 w-7 inline-flex items-center justify-center rounded-lg text-rose-700 hover:bg-rose-50 disabled:opacity-40"
                                title="Padam pengeluaran daripada Buku Tunai"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Modal: Tambah / Sunting Program */}
      {showProgramModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
          <div className="bg-white rounded-3xl shadow-2xl w-full max-w-xl max-h-[92vh] overflow-hidden flex flex-col">
            <div className="px-5 py-4 bg-violet-800 text-white flex items-center justify-between">
              <h3 className="text-base font-bold">
                {editingProgramId ? 'Sunting Program / Aktiviti' : 'Tambah Program / Aktiviti Baharu'}
              </h3>
              <button
                type="button"
                onClick={() => setShowProgramModal(false)}
                className="w-8 h-8 rounded-xl bg-white/15 hover:bg-white/25 flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              onSubmit={handleSaveProgram}
              className="flex-1 overflow-y-auto p-5 space-y-3.5"
            >
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  Nama Program / Aktiviti
                </label>
                <input
                  type="text"
                  required
                  maxLength={140}
                  value={progForm.nama}
                  onChange={(e) => setProgForm((f) => ({ ...f, nama: e.target.value }))}
                  placeholder="cth: Lawatan Sambil Belajar 2027"
                  className="w-full h-9 px-3 text-xs rounded-xl border border-slate-200 bg-white"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Tarikh Mula
                  </label>
                  <input
                    type="date"
                    required
                    value={progForm.tarikhMula}
                    onChange={(e) => setProgForm((f) => ({ ...f, tarikhMula: e.target.value }))}
                    className="w-full h-9 px-2.5 text-xs rounded-xl border border-slate-200 bg-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Tarikh Tamat (pilihan)
                  </label>
                  <input
                    type="date"
                    value={progForm.tarikhTamat}
                    onChange={(e) => setProgForm((f) => ({ ...f, tarikhTamat: e.target.value }))}
                    className="w-full h-9 px-2.5 text-xs rounded-xl border border-slate-200 bg-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Status
                  </label>
                  <select
                    value={progForm.status}
                    onChange={(e) =>
                      setProgForm((f) => ({
                        ...f,
                        status: e.target.value as ProgramStatus,
                      }))
                    }
                    className="w-full h-9 px-2.5 text-xs rounded-xl border border-slate-200 bg-white"
                  >
                    {PROGRAM_STATUS_OPTIONS.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Anggaran Bajet (RM)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    max="50000"
                    value={progForm.bajet}
                    onChange={(e) => setProgForm((f) => ({ ...f, bajet: e.target.value }))}
                    className="w-full h-9 px-3 text-xs font-mono rounded-xl border border-slate-200 bg-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Penyelaras (pilihan)
                  </label>
                  <input
                    type="text"
                    maxLength={120}
                    value={progForm.penyelaras}
                    onChange={(e) =>
                      setProgForm((f) => ({ ...f, penyelaras: e.target.value }))
                    }
                    placeholder="Nama guru penyelaras"
                    className="w-full h-9 px-3 text-xs rounded-xl border border-slate-200 bg-white"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-[11px] font-medium text-slate-600">
                    Kelas Terlibat
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      setProgForm((f) => ({ ...f, kelasTerlibat: [...KELAS_LIST] }))
                    }
                    className="text-[11px] font-semibold text-violet-700 hover:underline"
                  >
                    Pilih Semua
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {KELAS_LIST.map((k) => {
                    const active = progForm.kelasTerlibat.includes(k);
                    return (
                      <button
                        key={k}
                        type="button"
                        onClick={() => toggleProgKelas(k)}
                        className={`h-8 px-3 text-xs font-semibold rounded-xl border transition-colors ${
                          active
                            ? 'bg-violet-700 text-white border-violet-700'
                            : 'bg-white text-slate-700 border-slate-200 hover:bg-violet-50'
                        }`}
                      >
                        {k}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  Catatan (pilihan)
                </label>
                <textarea
                  rows={2}
                  maxLength={400}
                  value={progForm.catatan}
                  onChange={(e) => setProgForm((f) => ({ ...f, catatan: e.target.value }))}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 bg-white"
                />
              </div>

              <div className="flex items-center justify-between gap-2 pt-3 border-t border-slate-100">
                <BackToHomeButton
                  onClick={() => {
                    setShowProgramModal(false);
                    onGoHome();
                  }}
                />
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowProgramModal(false)}
                    className="h-9 px-3 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={savingProg}
                    className="h-9 px-4 text-xs font-semibold text-white bg-violet-700 hover:bg-violet-800 rounded-xl disabled:opacity-60"
                  >
                    {savingProg ? 'Menyimpan...' : editingProgramId ? 'Simpan' : 'Tambah Program'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Rekod Pengeluaran Tunai (Paut Automatik ke Buku Tunai Murid) */}
      {cashOutProgram && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
          <div className="bg-white rounded-3xl shadow-2xl w-full max-w-xl max-h-[92vh] overflow-hidden flex flex-col">
            <div className="px-5 py-4 bg-rose-700 text-white flex items-start justify-between gap-3">
              <div>
                <div className="text-[11px] font-semibold text-rose-100 uppercase tracking-wide">
                  Paut ke Buku Tunai Murid
                </div>
                <h3 className="text-base font-bold leading-snug">
                  Pengeluaran Tunai: {cashOutProgram.nama}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setCashOutProgram(null)}
                className="w-8 h-8 rounded-xl bg-white/15 hover:bg-white/25 flex items-center justify-center shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              onSubmit={handleSaveCashOut}
              className="flex-1 overflow-y-auto p-5 space-y-4"
            >
              {/* Target Scope: Keseluruhan / Individu / Pukal */}
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1.5">
                  Sasaran Caj Program & Aktiviti
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { id: 'keseluruhan', label: 'Keseluruhan (Kelas)' },
                    { id: 'individu', label: 'Individu' },
                    { id: 'pukal', label: 'Pukal (Pilih Murid)' },
                  ].map((sc) => (
                    <button
                      key={sc.id}
                      type="button"
                      onClick={() => setTargetScope(sc.id as TargetScope)}
                      className={`h-9 px-2 text-xs font-semibold rounded-xl border transition-colors ${
                        targetScope === sc.id
                          ? 'bg-violet-700 text-white border-violet-700'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-violet-50'
                      }`}
                    >
                      {sc.label}
                    </button>
                  ))}
                </div>
              </div>

              {targetScope === 'individu' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">
                      Pilih Murid
                    </label>
                    <select
                      value={individuFeeId}
                      onChange={(e) => setIndividuFeeId(e.target.value)}
                      className="w-full h-9 px-3 text-xs rounded-xl border border-slate-200 bg-white"
                    >
                      {sortedFees.length === 0 && (
                        <option value="">Tiada rekod murid</option>
                      )}
                      {sortedFees.map((f) => (
                        <option key={f.id} value={f.id}>
                          {f.kelas} — {f.nama}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">
                      Amaun Caj (RM)
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="0.01"
                      max="50000"
                      required
                      value={totalAmount}
                      onChange={(e) => setTotalAmount(e.target.value)}
                      placeholder="0.00"
                      className="w-full h-9 px-3 text-xs font-mono rounded-xl border border-slate-200 bg-white"
                    />
                  </div>
                </div>
              )}

              {targetScope === 'pukal' && (
                <div className="space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">
                        Tapis Kelas
                      </label>
                      <select
                        value={pukalKelasFilter}
                        onChange={(e) =>
                          setPukalKelasFilter(e.target.value as 'Semua' | KelasName)
                        }
                        className="w-full h-9 px-3 text-xs rounded-xl border border-slate-200 bg-white"
                      >
                        <option value="Semua">Semua Kelas ({sortedFees.length})</option>
                        {KELAS_LIST.map((k) => (
                          <option key={k} value={k}>
                            {k} ({sortedFees.filter((f) => f.kelas === k).length})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">
                        Amaun Setiap Murid (RM)
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        min="0.01"
                        max="50000"
                        required
                        value={totalAmount}
                        onChange={(e) => setTotalAmount(e.target.value)}
                        placeholder="cth: 20.00"
                        className="w-full h-9 px-3 text-xs font-mono rounded-xl border border-slate-200 bg-white"
                      />
                    </div>
                  </div>

                  <div className="rounded-2xl border border-slate-200 overflow-hidden">
                    <div className="px-3 py-2 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2 text-[11px]">
                      <span className="font-semibold text-slate-700">
                        Dipilih: {pukalFeeIds.length} murid
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            setPukalFeeIds((prev) =>
                              Array.from(
                                new Set([...prev, ...pukalVisibleFees.map((f) => f.id)])
                              )
                            )
                          }
                          className="font-semibold text-violet-700 hover:underline"
                        >
                          Pilih Semua
                        </button>
                        <span className="text-slate-300">|</span>
                        <button
                          type="button"
                          onClick={() => setPukalFeeIds([])}
                          className="font-semibold text-slate-600 hover:underline"
                        >
                          Kosongkan
                        </button>
                      </div>
                    </div>
                    <div className="max-h-44 overflow-y-auto divide-y divide-slate-100 bg-white">
                      {pukalVisibleFees.map((f) => {
                        const checked = pukalFeeIds.includes(f.id);
                        return (
                          <label
                            key={f.id}
                            className={`px-3 py-2 flex items-center gap-2.5 text-xs cursor-pointer hover:bg-violet-50/40 ${
                              checked ? 'bg-violet-50/60' : ''
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => togglePukalStudent(f.id)}
                              className="w-4 h-4 rounded accent-violet-700 cursor-pointer shrink-0"
                            />
                            <span className="text-[10.5px] font-semibold text-slate-500 w-20 shrink-0">
                              {f.kelas}
                            </span>
                            <span className="text-slate-800 truncate">{f.nama}</span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {targetScope === 'keseluruhan' && (
                <>
                  {/* Split Mode */}
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 mb-1.5">
                      Kaedah Tolakan Buku Tunai Kelas
                    </label>
                    <div className="grid grid-cols-3 gap-2">
                      {[
                        { id: 'single', label: 'Satu Kelas' },
                        { id: 'equal', label: 'Agih Sama Rata' },
                        { id: 'custom', label: 'Tersuai' },
                      ].map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => setSplitMode(m.id as SplitMode)}
                          className={`h-9 text-xs font-semibold rounded-xl border transition-colors ${
                            splitMode === m.id
                              ? 'bg-rose-700 text-white border-rose-700'
                              : 'bg-white text-slate-700 border-slate-200 hover:bg-rose-50'
                          }`}
                        >
                          {m.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {splitMode === 'single' && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 mb-1">
                          Kelas Sumber
                        </label>
                        <select
                          value={singleKelas}
                          onChange={(e) => setSingleKelas(e.target.value as KelasName)}
                          className="w-full h-9 px-3 text-xs rounded-xl border border-slate-200 bg-white"
                        >
                          {KELAS_LIST.map((k) => (
                            <option key={k} value={k}>
                              {k}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 mb-1">
                          Amaun Pengeluaran (RM)
                        </label>
                        <input
                          type="number"
                          step="0.01"
                          min="0.01"
                          max="50000"
                          required
                          value={totalAmount}
                          onChange={(e) => setTotalAmount(e.target.value)}
                          placeholder="0.00"
                          className="w-full h-9 px-3 text-xs font-mono rounded-xl border border-slate-200 bg-white"
                        />
                      </div>
                    </div>
                  )}

                  {splitMode === 'equal' && (
                    <div className="space-y-3">
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 mb-1">
                          Jumlah Keseluruhan Pengeluaran (RM)
                        </label>
                        <input
                          type="number"
                          step="0.01"
                          min="0.01"
                          max="50000"
                          required
                          value={totalAmount}
                          onChange={(e) => setTotalAmount(e.target.value)}
                          placeholder="cth: 300.00"
                          className="w-full h-9 px-3 text-xs font-mono rounded-xl border border-slate-200 bg-white"
                        />
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {KELAS_LIST.map((k) => {
                          const active = equalKelas.includes(k);
                          return (
                            <button
                              key={k}
                              type="button"
                              onClick={() => toggleEqualKelas(k)}
                              className={`h-8 px-3 text-xs font-semibold rounded-xl border ${
                                active
                                  ? 'bg-teal-700 text-white border-teal-700'
                                  : 'bg-white text-slate-700 border-slate-200'
                              }`}
                            >
                              {k}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {splitMode === 'custom' && (
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                      {KELAS_LIST.map((k) => (
                        <div key={k}>
                          <label className="block text-[11px] font-medium text-slate-600 mb-1">
                            {k} (RM)
                          </label>
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            max="50000"
                            value={customAmounts[k]}
                            onChange={(e) =>
                              setCustomAmounts((prev) => ({ ...prev, [k]: e.target.value }))
                            }
                            placeholder="0.00"
                            className="w-full h-9 px-2.5 text-xs font-mono rounded-xl border border-slate-200 bg-white"
                          />
                        </div>
                      ))}
                    </div>
                  )}
                </>
              )}

              {/* Allocation Preview */}
              {previewAllocations.length > 0 && (
                <div className="rounded-2xl bg-rose-50/70 border border-rose-200 p-3 text-xs space-y-1.5">
                  <div className="font-bold text-rose-900">
                    Pratonton Tolakan Buku Tunai (Jumlah: RM {formatRm(previewTotal)} · {previewAllocations.length}{' '}
                    {targetScope === 'keseluruhan' ? 'kelas' : 'murid'})
                  </div>
                  <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto">
                    {previewAllocations.slice(0, 12).map((a, idx) => (
                      <span
                        key={`${a.kelas}_${a.feeId || idx}`}
                        className="px-2 py-0.5 rounded-lg bg-white border border-rose-200 text-rose-800 font-mono font-semibold text-[11px]"
                      >
                        {a.studentName ? `${a.studentName} (${a.kelas})` : a.kelas}: RM{' '}
                        {formatRm(a.amaun)}
                      </span>
                    ))}
                    {previewAllocations.length > 12 && (
                      <span className="px-2 py-0.5 text-[11px] text-rose-700 font-medium">
                        +{previewAllocations.length - 12} lagi...
                      </span>
                    )}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Tarikh Pengeluaran
                  </label>
                  <input
                    type="date"
                    required
                    value={outDate}
                    onChange={(e) => setOutDate(e.target.value)}
                    className="w-full h-9 px-2.5 text-xs rounded-xl border border-slate-200 bg-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    No. Baucar / Resit (pilihan)
                  </label>
                  <input
                    type="text"
                    maxLength={60}
                    value={outRef}
                    onChange={(e) => setOutRef(e.target.value)}
                    placeholder="cth: BV-2027-02"
                    className="w-full h-9 px-3 text-xs rounded-xl border border-slate-200 bg-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  Butiran Perbelanjaan
                </label>
                <input
                  type="text"
                  required
                  maxLength={200}
                  value={outButiran}
                  onChange={(e) => setOutButiran(e.target.value)}
                  className="w-full h-9 px-3 text-xs rounded-xl border border-slate-200 bg-white"
                />
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  Catatan (pilihan)
                </label>
                <input
                  type="text"
                  maxLength={300}
                  value={outNote}
                  onChange={(e) => setOutNote(e.target.value)}
                  className="w-full h-9 px-3 text-xs rounded-xl border border-slate-200 bg-white"
                />
              </div>

              <div className="flex items-center justify-between gap-2 pt-3 border-t border-slate-100">
                <BackToHomeButton
                  onClick={() => {
                    setCashOutProgram(null);
                    onGoHome();
                  }}
                />
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setCashOutProgram(null)}
                    className="h-9 px-3 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={savingOut || previewTotal <= 0}
                    className="h-9 px-4 text-xs font-semibold text-white bg-rose-700 hover:bg-rose-800 rounded-xl disabled:opacity-60"
                  >
                    {savingOut ? 'Menyimpan...' : 'Rekod & Paut ke Buku Tunai'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
