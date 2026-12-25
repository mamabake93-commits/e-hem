import React from 'react';
import {
  ArrowLeft,
  ArrowUpRight,
  BookOpenText,
  CalendarRange,
  CheckCircle2,
  CloudUpload,
  FileSpreadsheet,
  FileText,
  History,
  Info,
  Pencil,
  Plus,
  Receipt,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  KELAS_LIST,
  PAYMENT_METHODS,
  SCHOOL_CODE,
  type CashbookEntryRecord,
  type FeeItemKey,
  type FeePaymentRecord,
  type KelasName,
  type MbpkFeeRecord,
  type PaymentItemAllocation,
  type PaymentMethod,
  type StudentRecord,
  type YuranFolderId,
  type YuranInfoRecord,
  type YuranProgramRecord,
} from '../types';
import {
  computeYuranJumlah,
  formatRm,
  getCashbookEligibleEntryAmount,
  makeYuranSeedDocId,
  roundRm,
  YURAN_MBPK_PDF_DATA,
} from '../lib/yuranSeedData';
import {
  createMbpkFee,
  deleteFeePayment,
  deleteMbpkFee,
  fetchFeePayments,
  recordFeePayment,
  seedMbpkFeesFromPdf,
  updateMbpkFee,
} from '../lib/dataService';
import { exportYuranMbpkExcel } from '../lib/exportExcel';
import { exportYuranMbpkPdf } from '../lib/exportPdf';
import { formatTarikhPendek, toDateStr } from '../lib/dateUtils';
import { DieCutIconSticker } from './DieCutSticker';
import { BackToHomeButton } from './BackToHomeButton';
import { MaklumatYuranFolder } from './yuran/MaklumatYuranFolder';
import { BukuTunaiFolder } from './yuran/BukuTunaiFolder';
import { ProgramAktivitiFolder } from './yuran/ProgramAktivitiFolder';

interface YuranViewProps {
  fees: MbpkFeeRecord[];
  cashbookEntries: CashbookEntryRecord[];
  programs: YuranProgramRecord[];
  yuranInfo: YuranInfoRecord | null;
  students: StudentRecord[];
  isAdmin: boolean;
  onRefresh: () => Promise<void>;
  lang?: 'bm' | 'en';
  onGoHome: () => void;
  onToast: (msg: string, tone?: 'success' | 'error') => void;
}

type SortOption =
  | 'kelas_nama'
  | 'nama_asc'
  | 'baki_desc'
  | 'baki_asc'
  | 'jumlah_desc';

const FEE_ITEM_DEFS: { key: FeeItemKey; label: string }[] = [
  { key: 'kecemerlangan2027', label: 'Kecemerlangan 2027' },
  { key: 'modul', label: 'Modul (25)' },
  { key: 'yuranPibg', label: 'Yuran PIBG' },
  { key: 'bajuPengakap', label: 'Baju Pengakap' },
];

type ItemDraftState = Record<
  FeeItemKey,
  { checked: boolean; amaun: string; tarikh: string }
>;

function makeEmptyItemDrafts(defaultDate: string): ItemDraftState {
  return {
    kecemerlangan2027: { checked: false, amaun: '', tarikh: defaultDate },
    modul: { checked: false, amaun: '', tarikh: defaultDate },
    yuranPibg: { checked: false, amaun: '', tarikh: defaultDate },
    bajuPengakap: { checked: false, amaun: '', tarikh: defaultDate },
  };
}

function computePaidByItem(
  fee: MbpkFeeRecord,
  payments: FeePaymentRecord[]
): Record<FeeItemKey, number> {
  const paid: Record<FeeItemKey, number> = {
    kecemerlangan2027: 0,
    modul: 0,
    yuranPibg: 0,
    bajuPengakap: 0,
  };
  let legacyTotal = 0;

  for (const p of payments) {
    if (Array.isArray(p.items) && p.items.length > 0) {
      for (const item of p.items) {
        if (item.key in paid) {
          paid[item.key] = roundRm(paid[item.key] + (Number(item.amaun) || 0));
        }
      }
    } else {
      legacyTotal = roundRm(legacyTotal + (Number(p.amaun) || 0));
    }
  }

  // Distribute legacy lump-sum payments cleanly across items so remaining balances stay accurate
  if (legacyTotal > 0) {
    for (const def of FEE_ITEM_DEFS) {
      if (legacyTotal <= 0) break;
      const cap = Math.max(0, roundRm((Number(fee[def.key]) || 0) - paid[def.key]));
      const alloc = Math.min(cap, legacyTotal);
      if (alloc > 0) {
        paid[def.key] = roundRm(paid[def.key] + alloc);
        legacyTotal = roundRm(legacyTotal - alloc);
      }
    }
  }

  return paid;
}

function buildFallbackFeeRecords(): MbpkFeeRecord[] {
  return YURAN_MBPK_PDF_DATA.map((row) => {
    const jumlah = computeYuranJumlah(row);
    return {
      id: makeYuranSeedDocId(row.bil),
      nama: row.nama,
      kelas: row.kelas,
      baki2026: row.baki2026,
      kecemerlangan2027: row.kecemerlangan2027,
      modul: row.modul,
      yuranPibg: row.yuranPibg,
      bajuPengakap: row.bajuPengakap,
      jumlah,
      dibayar: 0,
      baki: jumlah,
      catatan: '',
      tarikhBayarTerakhir: '',
      schoolCode: SCHOOL_CODE,
      ownerId: 'pdf_baseline',
    };
  });
}

const EMPTY_FORM = {
  nama: '',
  kelas: 'Saujana 1' as KelasName,
  baki2026: '0',
  kecemerlangan2027: '250',
  modul: '25',
  yuranPibg: '100',
  bajuPengakap: '0',
  catatan: '',
};

export const YuranView: React.FC<YuranViewProps> = ({
  fees,
  cashbookEntries,
  programs,
  yuranInfo,
  students,
  isAdmin,
  onRefresh,
  lang = 'bm',
  onGoHome,
  onToast,
}) => {
  const isEn = lang === 'en';
  const [activeFolder, setActiveFolder] = React.useState<YuranFolderId>('hub');
  const [selectedCashbookKelas, setSelectedCashbookKelas] = React.useState<KelasName | null>(null);

  const isUsingFallback = fees.length === 0;
  const activeLedger = React.useMemo(
    () => (isUsingFallback ? buildFallbackFeeRecords() : fees),
    [fees, isUsingFallback]
  );

  const cashbookTotals = React.useMemo(() => {
    const baki2026Total = roundRm(
      activeLedger.reduce((a, f) => a + roundRm(f.baki2026), 0)
    );
    const eligible = cashbookEntries
      .map((e) => ({ entry: e, amt: getCashbookEligibleEntryAmount(e) }))
      .filter((x) => x.amt > 0);
    const masukTransaksi = roundRm(
      eligible
        .filter((x) => x.entry.jenis === 'masuk')
        .reduce((a, x) => a + x.amt, 0)
    );
    const masuk = roundRm(baki2026Total + masukTransaksi);
    const keluar = roundRm(
      eligible
        .filter((x) => x.entry.jenis === 'keluar')
        .reduce((a, x) => a + x.amt, 0)
    );
    return {
      masuk,
      keluar,
      baki: roundRm(masuk - keluar),
      count: eligible.length,
    };
  }, [cashbookEntries, activeLedger]);

  const programTotals = React.useMemo(() => {
    const bajet = roundRm(programs.reduce((a, p) => a + roundRm(p.bajet), 0));
    const dibelanjakan = roundRm(
      cashbookEntries
        .filter((e) => e.jenis === 'keluar' && Boolean(e.programId))
        .reduce((a, e) => a + roundRm(e.amaun), 0)
    );
    return { count: programs.length, bajet, dibelanjakan };
  }, [programs, cashbookEntries]);

  const [filterKelas, setFilterKelas] = React.useState<'Semua' | KelasName>('Semua');
  const [sortBy, setSortBy] = React.useState<SortOption>('kelas_nama');
  const [searchTerm, setSearchTerm] = React.useState('');

  const [seeding, setSeeding] = React.useState(false);
  const [exportingPdf, setExportingPdf] = React.useState(false);

  // Detail & payment modal
  const [selectedFeeId, setSelectedFeeId] = React.useState<string | null>(null);
  const selectedFee = React.useMemo(
    () => activeLedger.find((f) => f.id === selectedFeeId) || null,
    [activeLedger, selectedFeeId]
  );
  const [modalTab, setModalTab] = React.useState<'bayaran' | 'sunting'>('bayaran');
  const [payments, setPayments] = React.useState<FeePaymentRecord[]>([]);
  const [loadingPayments, setLoadingPayments] = React.useState(false);

  // New payment form (Bayaran Penuh & Ansuran mengikut item)
  const [payDate, setPayDate] = React.useState(() => toDateStr(new Date()));
  const [isBayaranPenuh, setIsBayaranPenuh] = React.useState(false);
  const [itemDrafts, setItemDrafts] = React.useState<ItemDraftState>(() =>
    makeEmptyItemDrafts(toDateStr(new Date()))
  );
  const [payMethod, setPayMethod] = React.useState<PaymentMethod>('Tunai');
  const [payReceipt, setPayReceipt] = React.useState('');
  const [payNote, setPayNote] = React.useState('');
  const [savingPayment, setSavingPayment] = React.useState(false);
  const [deletingPayId, setDeletingPayId] = React.useState<string | null>(null);

  // Edit fee form
  const [editForm, setEditForm] = React.useState(EMPTY_FORM);
  const [savingEdit, setSavingEdit] = React.useState(false);
  const [confirmDelete, setConfirmDelete] = React.useState(false);
  const [rowDeleteTarget, setRowDeleteTarget] = React.useState<MbpkFeeRecord | null>(null);
  const [deletingRowId, setDeletingRowId] = React.useState<string | null>(null);

  // Add new student fee modal
  const [showAddModal, setShowAddModal] = React.useState(false);
  const [addForm, setAddForm] = React.useState(EMPTY_FORM);
  const [savingAdd, setSavingAdd] = React.useState(false);

  const classCounts = React.useMemo(() => {
    const map: Record<string, number> = { Semua: activeLedger.length };
    for (const k of KELAS_LIST) {
      map[k] = activeLedger.filter((f) => f.kelas === k).length;
    }
    return map;
  }, [activeLedger]);

  const filteredRows = React.useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    const list = activeLedger.filter((r) => {
      if (filterKelas !== 'Semua' && r.kelas !== filterKelas) return false;
      if (q && !r.nama.toLowerCase().includes(q) && !r.kelas.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      const ja = computeYuranJumlah(a);
      const jb = computeYuranJumlah(b);
      const ba = roundRm(ja - a.dibayar);
      const bb = roundRm(jb - b.dibayar);
      switch (sortBy) {
        case 'nama_asc':
          return a.nama.localeCompare(b.nama, 'ms');
        case 'baki_desc':
          return bb !== ba ? bb - ba : a.nama.localeCompare(b.nama, 'ms');
        case 'baki_asc':
          return ba !== bb ? ba - bb : a.nama.localeCompare(b.nama, 'ms');
        case 'jumlah_desc':
          return jb !== ja ? jb - ja : a.nama.localeCompare(b.nama, 'ms');
        case 'kelas_nama':
        default: {
          const c = a.kelas.localeCompare(b.kelas, 'ms');
          return c !== 0 ? c : a.nama.localeCompare(b.nama, 'ms');
        }
      }
    });
  }, [activeLedger, filterKelas, searchTerm, sortBy]);

  const grandTotals = React.useMemo(() => {
    return activeLedger.reduce(
      (acc, r) => {
        const jumlah = computeYuranJumlah(r);
        const dibayar = roundRm(r.dibayar);
        const baki = roundRm(jumlah - dibayar);
        return {
          baki2026: roundRm(acc.baki2026 + r.baki2026),
          kecemerlangan2027: roundRm(acc.kecemerlangan2027 + r.kecemerlangan2027),
          modul: roundRm(acc.modul + r.modul),
          yuranPibg: roundRm(acc.yuranPibg + r.yuranPibg),
          bajuPengakap: roundRm(acc.bajuPengakap + r.bajuPengakap),
          jumlah: roundRm(acc.jumlah + jumlah),
          dibayar: roundRm(acc.dibayar + dibayar),
          baki: roundRm(acc.baki + baki),
        };
      },
      {
        baki2026: 0,
        kecemerlangan2027: 0,
        modul: 0,
        yuranPibg: 0,
        bajuPengakap: 0,
        jumlah: 0,
        dibayar: 0,
        baki: 0,
      }
    );
  }, [activeLedger]);

  const filteredTotals = React.useMemo(() => {
    return filteredRows.reduce(
      (acc, r) => {
        const jumlah = computeYuranJumlah(r);
        const dibayar = roundRm(r.dibayar);
        const baki = roundRm(jumlah - dibayar);
        return {
          baki2026: roundRm(acc.baki2026 + r.baki2026),
          kecemerlangan2027: roundRm(acc.kecemerlangan2027 + r.kecemerlangan2027),
          modul: roundRm(acc.modul + r.modul),
          yuranPibg: roundRm(acc.yuranPibg + r.yuranPibg),
          bajuPengakap: roundRm(acc.bajuPengakap + r.bajuPengakap),
          jumlah: roundRm(acc.jumlah + jumlah),
          dibayar: roundRm(acc.dibayar + dibayar),
          baki: roundRm(acc.baki + baki),
        };
      },
      {
        baki2026: 0,
        kecemerlangan2027: 0,
        modul: 0,
        yuranPibg: 0,
        bajuPengakap: 0,
        jumlah: 0,
        dibayar: 0,
        baki: 0,
      }
    );
  }, [filteredRows]);

  const collectionPercent =
    grandTotals.jumlah > 0
      ? Number(((grandTotals.dibayar / grandTotals.jumlah) * 100).toFixed(1))
      : 0;

  // Ensure baseline records exist in Firestore before Owner performs first mutation
  const ensureSeededBeforeWrite = async (): Promise<boolean> => {
    if (!isUsingFallback) return true;
    setSeeding(true);
    try {
      const count = await seedMbpkFeesFromPdf(YURAN_MBPK_PDF_DATA);
      onToast(`${count} rekod yuran MBPK berjaya disimpan ke awan.`);
      await onRefresh();
      return true;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal menyimpan data asas yuran.';
      onToast(msg, 'error');
      return false;
    } finally {
      setSeeding(false);
    }
  };

  const handleSeedClick = async () => {
    if (!isAdmin || seeding) return;
    await ensureSeededBeforeWrite();
  };

  const paidByItem = React.useMemo(() => {
    if (!selectedFee) {
      return {
        kecemerlangan2027: 0,
        modul: 0,
        yuranPibg: 0,
        bajuPengakap: 0,
      };
    }
    return computePaidByItem(selectedFee, payments);
  }, [selectedFee, payments]);

  const draftPaymentTotal = React.useMemo(() => {
    return roundRm(
      FEE_ITEM_DEFS.reduce((acc, def) => {
        const d = itemDrafts[def.key];
        if (!d.checked) return acc;
        const val = roundRm(parseFloat(d.amaun));
        return acc + (Number.isFinite(val) && val > 0 ? val : 0);
      }, 0)
    );
  }, [itemDrafts]);

  const resetItemDrafts = (defaultDate: string) => {
    setIsBayaranPenuh(false);
    setItemDrafts(makeEmptyItemDrafts(defaultDate));
  };

  const handleToggleBayaranPenuh = (checked: boolean) => {
    if (!selectedFee) return;
    setIsBayaranPenuh(checked);
    const today = payDate || toDateStr(new Date());
    if (checked) {
      const next = makeEmptyItemDrafts(today);
      for (const def of FEE_ITEM_DEFS) {
        const itemCap = Math.max(0, roundRm(Number(selectedFee[def.key]) || 0));
        const itemPaid = paidByItem[def.key] || 0;
        const rem = Math.max(0, roundRm(itemCap - itemPaid));
        next[def.key] = {
          checked: rem > 0,
          amaun: rem > 0 ? rem.toFixed(2) : '',
          tarikh: itemDrafts[def.key].tarikh || today,
        };
      }
      setItemDrafts(next);
    } else {
      setItemDrafts(makeEmptyItemDrafts(today));
    }
  };

  const handleToggleItemCheck = (key: FeeItemKey, checked: boolean) => {
    if (!selectedFee) return;
    const itemCap = Math.max(0, roundRm(Number(selectedFee[key]) || 0));
    const rem = Math.max(0, roundRm(itemCap - (paidByItem[key] || 0)));
    const today = payDate || toDateStr(new Date());
    if (!checked && isBayaranPenuh) {
      setIsBayaranPenuh(false);
    }
    setItemDrafts((prev) => ({
      ...prev,
      [key]: {
        checked,
        amaun: checked ? (prev[key].amaun || (rem > 0 ? rem.toFixed(2) : '')) : '',
        tarikh: prev[key].tarikh || today,
      },
    }));
  };

  const handleChangeItemAmount = (key: FeeItemKey, val: string) => {
    if (isBayaranPenuh) setIsBayaranPenuh(false);
    setItemDrafts((prev) => ({
      ...prev,
      [key]: {
        ...prev[key],
        checked: Number(val) > 0 ? true : prev[key].checked,
        amaun: val,
      },
    }));
  };

  const handleChangeItemDate = (key: FeeItemKey, val: string) => {
    setItemDrafts((prev) => ({
      ...prev,
      [key]: { ...prev[key], tarikh: val },
    }));
  };

  const openDetailModal = async (row: MbpkFeeRecord) => {
    const today = toDateStr(new Date());
    setSelectedFeeId(row.id);
    setModalTab('bayaran');
    setConfirmDelete(false);
    setPayDate(today);
    resetItemDrafts(today);
    setPayMethod('Tunai');
    setPayReceipt('');
    setPayNote('');
    setEditForm({
      nama: row.nama,
      kelas: row.kelas,
      baki2026: String(row.baki2026),
      kecemerlangan2027: String(row.kecemerlangan2027),
      modul: String(row.modul),
      yuranPibg: String(row.yuranPibg),
      bajuPengakap: String(row.bajuPengakap),
      catatan: row.catatan || '',
    });

    if (isUsingFallback) {
      setPayments([]);
      return;
    }

    setLoadingPayments(true);
    try {
      const list = await fetchFeePayments(row.id);
      setPayments(list);
    } catch (err) {
      console.warn('Gagal memuatkan sejarah bayaran:', err);
      setPayments([]);
    } finally {
      setLoadingPayments(false);
    }
  };

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFee || !isAdmin || savingPayment) return;

    const selectedAllocations: PaymentItemAllocation[] = [];
    for (const def of FEE_ITEM_DEFS) {
      const draft = itemDrafts[def.key];
      if (!draft.checked) continue;
      const val = roundRm(parseFloat(draft.amaun));
      if (!Number.isFinite(val) || val <= 0) continue;
      const itemCap = Math.max(0, roundRm(Number(selectedFee[def.key]) || 0));
      const rem = Math.max(0, roundRm(itemCap - (paidByItem[def.key] || 0)));
      if (val > rem + 0.001) {
        onToast(
          `Amaun bagi ${def.label} (RM ${formatRm(val)}) melebihi baki perlu dibayar (RM ${formatRm(rem)}).`,
          'error'
        );
        return;
      }
      if (!draft.tarikh) {
        onToast(`Sila pilih tarikh bayaran bagi ${def.label}.`, 'error');
        return;
      }
      selectedAllocations.push({
        key: def.key,
        label: def.label,
        amaun: val,
        tarikh: draft.tarikh,
      });
    }

    const totalAmaun = roundRm(selectedAllocations.reduce((a, i) => a + i.amaun, 0));
    if (selectedAllocations.length === 0 || totalAmaun <= 0) {
      onToast(
        'Sila tandakan sekurang-kurangnya satu perkara bayaran (atau tandakan Bayaran Penuh) dan masukkan amaun yang sah.',
        'error'
      );
      return;
    }

    const effectiveDate = selectedAllocations[0].tarikh || payDate || toDateStr(new Date());

    setSavingPayment(true);
    try {
      const ok = await ensureSeededBeforeWrite();
      if (!ok) return;
      await recordFeePayment(selectedFee.id, {
        tarikh: effectiveDate,
        amaun: totalAmaun,
        kaedah: payMethod,
        noResit: payReceipt,
        catatan: payNote,
        isBayaranPenuh,
        items: selectedAllocations,
      });
      onToast(
        `${isBayaranPenuh ? 'Bayaran penuh' : 'Bayaran'} RM ${formatRm(totalAmaun)} berjaya direkodkan.`
      );
      setPayReceipt('');
      setPayNote('');
      resetItemDrafts(effectiveDate);
      await onRefresh();
      const refreshedList = await fetchFeePayments(selectedFee.id);
      setPayments(refreshedList);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal merekod bayaran.';
      onToast(msg, 'error');
    } finally {
      setSavingPayment(false);
    }
  };

  const handleDeletePayment = async (payment: FeePaymentRecord) => {
    if (!selectedFee || !isAdmin || deletingPayId) return;
    setDeletingPayId(payment.id);
    try {
      await deleteFeePayment(selectedFee.id, payment.id);
      onToast(`Rekod bayaran RM ${formatRm(payment.amaun)} dipadam.`);
      await onRefresh();
      const refreshedList = await fetchFeePayments(selectedFee.id);
      setPayments(refreshedList);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal memadam rekod bayaran.';
      onToast(msg, 'error');
    } finally {
      setDeletingPayId(null);
    }
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFee || !isAdmin || savingEdit) return;
    if (editForm.nama.trim().length < 2) {
      onToast('Sila masukkan nama murid yang sah.', 'error');
      return;
    }

    setSavingEdit(true);
    try {
      const ok = await ensureSeededBeforeWrite();
      if (!ok) return;
      await updateMbpkFee(selectedFee.id, {
        nama: editForm.nama,
        kelas: editForm.kelas,
        baki2026: parseFloat(editForm.baki2026) || 0,
        kecemerlangan2027: parseFloat(editForm.kecemerlangan2027) || 0,
        modul: parseFloat(editForm.modul) || 0,
        yuranPibg: parseFloat(editForm.yuranPibg) || 0,
        bajuPengakap: parseFloat(editForm.bajuPengakap) || 0,
        catatan: editForm.catatan,
      });
      onToast('Maklumat yuran murid berjaya dikemaskini.');
      await onRefresh();
      setModalTab('bayaran');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal mengemaskini rekod yuran.';
      onToast(msg, 'error');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleRowDeleteFee = async (target: MbpkFeeRecord) => {
    if (!isAdmin) return;
    setDeletingRowId(target.id);
    try {
      const ok = await ensureSeededBeforeWrite();
      if (!ok) return;
      await deleteMbpkFee(target.id);
      if (selectedFeeId === target.id) {
        setSelectedFeeId(null);
        setConfirmDelete(false);
      }
      setRowDeleteTarget(null);
      onToast(`Rekod yuran & bayaran ${target.nama} telah dibuang sepenuhnya.`);
      await onRefresh();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal memadam rekod yuran.';
      onToast(msg, 'error');
    } finally {
      setDeletingRowId(null);
    }
  };

  const handleDeleteFeeRecord = async () => {
    if (!selectedFee || !isAdmin) return;
    setSavingEdit(true);
    try {
      const ok = await ensureSeededBeforeWrite();
      if (!ok) return;
      await deleteMbpkFee(selectedFee.id);
      onToast(`Rekod yuran & bayaran ${selectedFee.nama} telah dibuang sepenuhnya.`);
      setSelectedFeeId(null);
      setConfirmDelete(false);
      await onRefresh();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal memadam rekod yuran.';
      onToast(msg, 'error');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleAddFeeRecord = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin || savingAdd) return;
    if (addForm.nama.trim().length < 2) {
      onToast('Sila masukkan nama murid yang sah.', 'error');
      return;
    }

    setSavingAdd(true);
    try {
      const ok = await ensureSeededBeforeWrite();
      if (!ok) return;
      await createMbpkFee({
        nama: addForm.nama,
        kelas: addForm.kelas,
        baki2026: parseFloat(addForm.baki2026) || 0,
        kecemerlangan2027: parseFloat(addForm.kecemerlangan2027) || 0,
        modul: parseFloat(addForm.modul) || 0,
        yuranPibg: parseFloat(addForm.yuranPibg) || 0,
        bajuPengakap: parseFloat(addForm.bajuPengakap) || 0,
        catatan: addForm.catatan,
      });
      onToast(`Rekod yuran bagi ${addForm.nama.toUpperCase()} berjaya ditambah.`);
      setAddForm((prev) => ({ ...EMPTY_FORM, kelas: prev.kelas }));
      await onRefresh();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal menambah rekod yuran.';
      onToast(msg, 'error');
    } finally {
      setSavingAdd(false);
    }
  };

  const handleExportPdf = async () => {
    setExportingPdf(true);
    try {
      await exportYuranMbpkPdf(filteredRows, filterKelas, true);
      onToast('Fail PDF Lejar Kewangan MBPK berjaya dimuat turun.');
    } catch {
      onToast('Gagal menjana PDF lejar yuran.', 'error');
    } finally {
      setExportingPdf(false);
    }
  };

  const handleExportExcel = () => {
    try {
      exportYuranMbpkExcel(filteredRows, filterKelas, true);
      onToast('Fail Excel Lejar Kewangan MBPK berjaya dimuat turun.');
    } catch {
      onToast('Gagal mengeksport Excel lejar yuran.', 'error');
    }
  };

  // Optional students not yet in fee ledger (helpful for quick picker when adding Saujana 1 / transfer students)
  const existingNameSet = React.useMemo(
    () => new Set(activeLedger.map((r) => r.nama.trim().toUpperCase())),
    [activeLedger]
  );
  const availableStudentsToPick = React.useMemo(
    () =>
      students.filter(
        (s) => s.statusAktif && !existingNameSet.has(s.nama.trim().toUpperCase())
      ),
    [students, existingNameSet]
  );

  const editPreviewJumlah = computeYuranJumlah({
    kecemerlangan2027: parseFloat(editForm.kecemerlangan2027) || 0,
    modul: parseFloat(editForm.modul) || 0,
    yuranPibg: parseFloat(editForm.yuranPibg) || 0,
    bajuPengakap: parseFloat(editForm.bajuPengakap) || 0,
  });

  const addPreviewJumlah = computeYuranJumlah({
    kecemerlangan2027: parseFloat(addForm.kecemerlangan2027) || 0,
    modul: parseFloat(addForm.modul) || 0,
    yuranPibg: parseFloat(addForm.yuranPibg) || 0,
    bajuPengakap: parseFloat(addForm.bajuPengakap) || 0,
  });

  const handleJumpToCashbook = (kelas: KelasName) => {
    setSelectedCashbookKelas(kelas);
    setActiveFolder('buku_tunai');
  };

  const infoRowCount = Array.isArray(yuranInfo?.rows) ? yuranInfo.rows.length : 0;

  const folderCards: {
    id: Exclude<YuranFolderId, 'hub'>;
    num: string;
    title: string;
    desc: string;
    meta: string;
    metaSub: string;
    cardCls: string;
    iconBg: string;
    titleCls: string;
    tabBg: string;
    icon: React.ComponentType<{ className?: string }>;
  }[] = [
    {
      id: 'lejar',
      num: 'Folder 1',
      title: 'Lejar MBPK',
      desc: 'Lejar yuran keseluruhan murid yang boleh diedit, rekod bayaran penuh atau ansuran, sejarah resit & eksport PDF/Excel.',
      meta: `RM ${formatRm(grandTotals.jumlah)}`,
      metaSub: `${activeLedger.length} murid`,
      cardCls:
        'bg-gradient-to-br from-emerald-500 via-emerald-600 to-green-800 hover:from-emerald-600 hover:to-green-900',
      iconBg: 'bg-white/20 text-white',
      titleCls: 'text-white',
      tabBg: 'bg-emerald-300',
      icon: Receipt,
    },
    {
      id: 'maklumat',
      num: 'Folder 2',
      title: 'Maklumat Yuran',
      desc: 'Jadual rasmi maklumat bayaran mengikut perkara bagi murid baharu, murid lama dan catatan.',
      meta: infoRowCount > 0 ? `${infoRowCount} perkara` : 'Kosong',
      metaSub: infoRowCount > 0 ? 'Disimpan' : 'Belum diisi',
      cardCls:
        'bg-gradient-to-br from-amber-400 via-amber-500 to-orange-600 hover:from-amber-500 hover:to-orange-700',
      iconBg: 'bg-white/20 text-white',
      titleCls: 'text-white',
      tabBg: 'bg-amber-200',
      icon: Info,
    },
    {
      id: 'buku_tunai',
      num: 'Folder 3',
      title: 'Buku Tunai Murid',
      desc: 'Mengandungi 6 folder kelas (Saujana 1–6) memaparkan buku tunai digital, terimaan & pengeluaran.',
      meta: `RM ${formatRm(cashbookTotals.baki)}`,
      metaSub: `6 kelas · ${cashbookTotals.count} rekod`,
      cardCls:
        'bg-gradient-to-br from-teal-500 via-cyan-600 to-teal-800 hover:from-teal-600 hover:to-cyan-800',
      iconBg: 'bg-white/20 text-white',
      titleCls: 'text-white',
      tabBg: 'bg-teal-300',
      icon: BookOpenText,
    },
    {
      id: 'program',
      num: 'Folder 4',
      title: 'Program & Aktiviti',
      desc: 'Pengurusan program & aktiviti PPKI yang dipautkan terus dengan pengeluaran wang tunai Buku Tunai Murid.',
      meta: `${programTotals.count} program`,
      metaSub: `RM ${formatRm(programTotals.dibelanjakan)}`,
      cardCls:
        'bg-gradient-to-br from-violet-500 via-purple-600 to-indigo-800 hover:from-violet-600 hover:to-indigo-900',
      iconBg: 'bg-white/20 text-white',
      titleCls: 'text-white',
      tabBg: 'bg-violet-300',
      icon: CalendarRange,
    },
  ];

  return (
    <div className="space-y-5">
      {/* Unified Yuran MBPK Module Header */}
      <div className="apple-card rounded-3xl p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-start gap-2">
          <BackToHomeButton
            label={isEn ? 'Back to Home' : 'Kembali ke Utama'}
            onClick={onGoHome}
          />
          {activeFolder !== 'hub' && (
            <button
              type="button"
              onClick={() => setActiveFolder('hub')}
              className="inline-flex items-center justify-center gap-1.5 h-9 px-3 text-xs font-bold text-white bg-slate-700 hover:bg-slate-600 border border-slate-700 rounded-xl shadow-xs transition-colors whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
              {isEn ? 'All Folders' : 'Semua Folder'}
            </button>
          )}
        </div>

        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
          <div className="flex items-center gap-3.5 min-w-0">
            <DieCutIconSticker variant="teal" icon="wallet" size="md" tilt={-2} />
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-teal-900">
              {isEn ? 'MBPK Fees & Finance' : 'Yuran & Kewangan MBPK'}
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {activeFolder === 'lejar' && (
              <>
                <button
                  type="button"
                  onClick={handleExportPdf}
                  disabled={exportingPdf}
                  className="inline-flex items-center justify-center gap-1.5 h-9 px-3 text-xs font-semibold text-white bg-[#0E5A36] hover:bg-[#0B4429] rounded-xl transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
                >
                  <FileText className="w-3.5 h-3.5 shrink-0" />
                  {exportingPdf ? 'Menjana...' : 'PDF'}
                </button>
                <button
                  type="button"
                  onClick={handleExportExcel}
                  className="inline-flex items-center justify-center gap-1.5 h-9 px-3 text-xs font-semibold text-emerald-900 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-xl transition-colors whitespace-nowrap shrink-0"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 shrink-0" />
                  Excel
                </button>
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => {
                      setAddForm(EMPTY_FORM);
                      setShowAddModal(true);
                    }}
                    className="inline-flex items-center justify-center gap-1.5 h-9 px-3 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-xl transition-colors whitespace-nowrap shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5 shrink-0" />
                    Rekod Murid
                  </button>
                )}
              </>
            )}
            {isAdmin && isUsingFallback && (
              <button
                type="button"
                onClick={handleSeedClick}
                disabled={seeding}
                className="inline-flex items-center justify-center gap-1.5 h-9 px-3 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-xl transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
              >
                <CloudUpload className="w-3.5 h-3.5 shrink-0" />
                {seeding ? 'Menyimpan...' : 'Simpan ke Awan'}
              </button>
            )}
          </div>
        </div>

        {isUsingFallback && (
          <div className="rounded-2xl border border-teal-200 bg-teal-50/70 px-4 py-3 text-xs text-teal-950">
            <span className="font-semibold">Data rasmi PDF dipaparkan (66 murid · RM 19,879.40).</span>{' '}
            {isAdmin
              ? 'Klik "Simpan ke Awan" untuk menyegerakkan semua 66 rekod ke Firestore bagi mula merekod bayaran, resit & buku tunai.'
              : 'Hanya Pentadbir (Owner) boleh menyimpan perubahan dan merekod bayaran baharu.'}
          </div>
        )}
      </div>

      {/* HUB VIEW: 4 Compact Colorful Square Folders */}
      {activeFolder === 'hub' && (
        <div className="space-y-4">
          <div className="apple-card rounded-2xl p-4 sm:p-5">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
              {folderCards.map((fc) => {
                const Icon = fc.icon;
                return (
                  <button
                    key={fc.id}
                    type="button"
                    onClick={() => {
                      setActiveFolder(fc.id);
                      if (fc.id === 'buku_tunai') setSelectedCashbookKelas(null);
                    }}
                    className={`group relative w-full aspect-square max-w-[164px] mx-auto rounded-2xl text-white shadow-sm hover:shadow-md hover:-translate-y-0.5 active:scale-[0.98] transition-all flex flex-col items-center justify-center text-center p-3 overflow-hidden ${fc.cardCls}`}
                  >
                    <span
                      className={`absolute top-0 left-0 h-1.5 w-11 rounded-br-lg opacity-85 ${fc.tabBg}`}
                      aria-hidden="true"
                    />
                    <span
                      className="absolute -top-6 -right-6 w-16 h-16 rounded-full bg-white/15 pointer-events-none"
                      aria-hidden="true"
                    />

                    <div
                      className={`relative w-11 h-11 rounded-xl backdrop-blur-xs flex items-center justify-center shadow-xs group-hover:scale-105 transition-transform ${fc.iconBg}`}
                    >
                      <Icon className="w-5 h-5" />
                    </div>

                    <span className="relative mt-2 text-[10px] font-semibold uppercase tracking-wide text-white/80">
                      {fc.num}
                    </span>
                    <span className="relative text-xs sm:text-sm font-bold leading-tight tracking-tight line-clamp-2">
                      {fc.title}
                    </span>
                    <span className="relative mt-1.5 text-[11px] font-mono font-semibold text-white/95 tabular-nums whitespace-nowrap truncate max-w-full">
                      {fc.meta}
                    </span>
                    <span className="relative text-[10px] text-white/80 whitespace-nowrap truncate max-w-full">
                      {fc.metaSub}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* FOLDER 2: MAKLUMAT YURAN */}
      {activeFolder === 'maklumat' && (
        <MaklumatYuranFolder
          fees={activeLedger}
          yuranInfo={yuranInfo}
          isAdmin={isAdmin}
          onRefresh={onRefresh}
          onBackToFolders={() => setActiveFolder('hub')}
          onGoHome={onGoHome}
          onToast={onToast}
        />
      )}

      {/* FOLDER 3: BUKU TUNAI MURID (6 CLASS FOLDERS) */}
      {activeFolder === 'buku_tunai' && (
        <BukuTunaiFolder
          entries={cashbookEntries}
          programs={programs}
          fees={activeLedger}
          selectedKelas={selectedCashbookKelas}
          onSelectKelas={setSelectedCashbookKelas}
          onOpenLejarKelas={(kelas) => {
            setFilterKelas(kelas);
            setActiveFolder('lejar');
          }}
          onOpenProgramFolder={() => setActiveFolder('program')}
          isAdmin={isAdmin}
          onRefresh={onRefresh}
          onBackToFolders={() => setActiveFolder('hub')}
          onGoHome={onGoHome}
          onToast={onToast}
        />
      )}

      {/* FOLDER 4: PROGRAM & AKTIVITI */}
      {activeFolder === 'program' && (
        <ProgramAktivitiFolder
          programs={programs}
          cashbookEntries={cashbookEntries}
          fees={activeLedger}
          isAdmin={isAdmin}
          onJumpToCashbook={handleJumpToCashbook}
          onRefresh={onRefresh}
          onBackToFolders={() => setActiveFolder('hub')}
          onGoHome={onGoHome}
          onToast={onToast}
        />
      )}

      {/* FOLDER 1: LEJAR MBPK (Editable Ledger Only) */}
      {activeFolder === 'lejar' && (
        <>
      {/* Filter & Search Bar */}
      <div className="apple-card rounded-3xl p-4 space-y-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {(['Semua', ...KELAS_LIST] as const).map((k) => {
            const active = filterKelas === k;
            return (
              <button
                key={k}
                type="button"
                onClick={() => setFilterKelas(k)}
                className={`h-8 px-3 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0 border ${
                  active
                    ? 'bg-[#0E5A36] text-white border-[#0E5A36] shadow-xs'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-emerald-50 hover:border-emerald-200'
                }`}
              >
                {k} <span className={active ? 'text-emerald-100' : 'text-slate-400'}>({classCounts[k] || 0})</span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Cari nama murid..."
              className="w-full h-9 pl-9 pr-3 text-xs sm:text-sm rounded-xl border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-500"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortOption)}
              aria-label="Susun senarai murid"
              className="h-9 px-3 text-xs font-medium rounded-xl border border-slate-200 bg-white text-slate-700 focus:outline-none focus:ring-2 focus:ring-teal-500/30"
            >
              <option value="kelas_nama">Susun: Kelas & Nama</option>
              <option value="nama_asc">Susun: Nama A–Z</option>
              <option value="baki_desc">Susun: Baki Tertinggi</option>
              <option value="baki_asc">Susun: Baki Terendah</option>
              <option value="jumlah_desc">Susun: Jumlah Tertinggi</option>
            </select>
          </div>
        </div>
      </div>

      {/* Main Ledger Table */}
      <div className="apple-card rounded-3xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-black/[0.06] flex flex-wrap items-center justify-between gap-2 bg-slate-50/70">
          <div className="text-xs sm:text-sm font-bold text-slate-900">
            Lejar Yuran Keseluruhan MBPK —{' '}
            <span className="text-[#0E5A36]">
              {filterKelas === 'Semua' ? 'Semua Kelas' : filterKelas}
            </span>
          </div>
          <div className="text-xs text-slate-500">
            Klik mana-mana baris untuk {isAdmin ? 'rekod bayaran, lihat resit atau sunting' : 'lihat pecahan & sejarah bayaran'}.
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs sm:text-[12.5px] min-w-[900px]">
            <thead className="bg-[#0E5A36] text-white">
              <tr>
                <th className="py-2.5 px-2.5 text-center font-semibold w-10">Bil</th>
                <th className="py-2.5 px-2.5 text-left font-semibold w-24">Kelas</th>
                <th className="py-2.5 px-3 text-left font-semibold">Nama Murid</th>
                <th className="py-2.5 px-2.5 text-right font-semibold whitespace-nowrap">
                  Baki 2026
                </th>
                <th className="py-2.5 px-2.5 text-right font-semibold whitespace-nowrap">
                  Kecem. 2027
                </th>
                <th className="py-2.5 px-2.5 text-right font-semibold whitespace-nowrap">
                  Modul (25)
                </th>
                <th className="py-2.5 px-2.5 text-right font-semibold whitespace-nowrap">
                  Yuran PIBG
                </th>
                <th className="py-2.5 px-2.5 text-right font-semibold whitespace-nowrap">
                  Baju Pengakap
                </th>
                <th className="py-2.5 px-2.5 text-right font-semibold whitespace-nowrap">
                  Jumlah (RM)
                </th>
                <th className="py-2.5 px-2.5 text-right font-semibold whitespace-nowrap">
                  Dibayar (RM)
                </th>
                <th className="py-2.5 px-2.5 text-right font-semibold whitespace-nowrap">
                  Baki (RM)
                </th>
                {isAdmin && (
                  <th className="py-2.5 px-2.5 text-center font-semibold whitespace-nowrap w-24">
                    Tindakan
                  </th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredRows.length === 0 ? (
                <tr>
                  <td colSpan={isAdmin ? 12 : 11} className="py-10 text-center text-sm text-slate-500">
                    Tiada rekod yuran sepadan dengan tapisan semasa.
                  </td>
                </tr>
              ) : (
                filteredRows.map((r, idx) => {
                  const jumlah = computeYuranJumlah(r);
                  const dibayar = roundRm(r.dibayar);
                  const baki = roundRm(jumlah - dibayar);
                  return (
                    <tr
                      key={r.id}
                      onClick={() => openDetailModal(r)}
                      className="hover:bg-teal-50/50 transition-colors cursor-pointer"
                    >
                      <td className="py-2.5 px-2.5 text-center font-mono tabular-nums text-slate-500">
                        {idx + 1}
                      </td>
                      <td className="py-2.5 px-2.5 font-medium text-slate-700 whitespace-nowrap">
                        {r.kelas}
                      </td>
                      <td className="py-2.5 px-3 font-medium text-slate-900">
                        <div>{r.nama}</div>
                        {r.catatan && (
                          <div className="text-[10.5px] font-normal text-slate-500 truncate max-w-xs">
                            {r.catatan}
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-2.5 text-right font-mono tabular-nums text-amber-800">
                        {formatRm(r.baki2026)}
                      </td>
                      <td className="py-2.5 px-2.5 text-right font-mono tabular-nums text-slate-700">
                        {formatRm(r.kecemerlangan2027)}
                      </td>
                      <td className="py-2.5 px-2.5 text-right font-mono tabular-nums text-slate-700">
                        {formatRm(r.modul)}
                      </td>
                      <td className="py-2.5 px-2.5 text-right font-mono tabular-nums text-slate-700">
                        {formatRm(r.yuranPibg)}
                      </td>
                      <td className="py-2.5 px-2.5 text-right font-mono tabular-nums text-slate-700">
                        {formatRm(r.bajuPengakap)}
                      </td>
                      <td className="py-2.5 px-2.5 text-right font-mono tabular-nums font-semibold text-slate-900">
                        {formatRm(jumlah)}
                      </td>
                      <td className="py-2.5 px-2.5 text-right font-mono tabular-nums font-medium text-emerald-700">
                        {formatRm(dibayar)}
                      </td>
                      <td className="py-2.5 px-2.5 text-right font-mono tabular-nums font-bold text-rose-700">
                        {formatRm(baki)}
                      </td>
                      {isAdmin && (
                        <td
                          className="py-2 px-2 text-center"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            type="button"
                            disabled={deletingRowId === r.id}
                            aria-label={`Buang rekod yuran ${r.nama}`}
                            title="Buang rekod yuran murid ini"
                            onClick={() => setRowDeleteTarget(r)}
                            className="inline-flex items-center justify-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-red-700 bg-red-50 hover:bg-red-100 border border-red-200/80 rounded-lg transition-colors whitespace-nowrap disabled:opacity-60 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5 shrink-0" />
                            Buang
                          </button>
                        </td>
                      )}
                    </tr>
                  );
                })
              )}
            </tbody>
            {filteredRows.length > 0 && (
              <tfoot className="bg-emerald-50/90 border-t-2 border-[#0E5A36] font-bold text-slate-900">
                <tr>
                  <td colSpan={3} className="py-3 px-3 text-left tracking-tight">
                    JUMLAH KESELURUHAN ({filteredRows.length} murid)
                  </td>
                  <td className="py-3 px-2.5 text-right font-mono tabular-nums text-amber-900">
                    {formatRm(filteredTotals.baki2026)}
                  </td>
                  <td className="py-3 px-2.5 text-right font-mono tabular-nums">
                    {formatRm(filteredTotals.kecemerlangan2027)}
                  </td>
                  <td className="py-3 px-2.5 text-right font-mono tabular-nums">
                    {formatRm(filteredTotals.modul)}
                  </td>
                  <td className="py-3 px-2.5 text-right font-mono tabular-nums">
                    {formatRm(filteredTotals.yuranPibg)}
                  </td>
                  <td className="py-3 px-2.5 text-right font-mono tabular-nums">
                    {formatRm(filteredTotals.bajuPengakap)}
                  </td>
                  <td className="py-3 px-2.5 text-right font-mono tabular-nums text-[#0E5A36]">
                    {formatRm(filteredTotals.jumlah)}
                  </td>
                  <td className="py-3 px-2.5 text-right font-mono tabular-nums text-emerald-800">
                    {formatRm(filteredTotals.dibayar)}
                  </td>
                  <td className="py-3 px-2.5 text-right font-mono tabular-nums text-rose-800">
                    {formatRm(filteredTotals.baki)}
                  </td>
                  {isAdmin && <td className="py-3 px-2.5" />}
                </tr>
              </tfoot>
            )}
          </table>
        </div>
        <div className="px-5 py-3 bg-slate-50/70 border-t border-black/[0.05] text-[11px] text-slate-500">
          Nota: <span className="font-semibold text-slate-700">Jumlah (RM)</span> = Kecemerlangan 2027 + Modul + Yuran PIBG + Baju Pengakap.{' '}
          <span className="font-semibold text-slate-700">Baki 2026</span> ialah kredit bawa hadapan yang telah ditolak daripada RM250 Kecemerlangan 2027.
        </div>
      </div>

      {/* Row Delete Confirmation Modal */}
      {rowDeleteTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl border border-slate-200 shadow-2xl max-w-md w-full p-6">
            <h3 className="text-base font-bold text-slate-900">Buang rekod yuran murid ini?</h3>
            <div className="mt-2.5 px-3 py-2 rounded-xl bg-red-50 border border-red-100 text-sm font-bold text-red-900">
              {rowDeleteTarget.nama}{' '}
              <span className="font-normal text-red-700">({rowDeleteTarget.kelas})</span>
            </div>
            <p className="text-sm text-slate-600 mt-2.5 leading-relaxed">
              Tindakan ini akan membuang rekod yuran murid ini beserta semua sejarah bayaran dan catatan Buku Tunai yang berkaitan secara kekal.
            </p>
            <div className="flex items-center justify-end gap-1.5 mt-6">
              <button
                type="button"
                disabled={Boolean(deletingRowId)}
                onClick={() => setRowDeleteTarget(null)}
                className="h-9 inline-flex items-center justify-center px-3 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-xl whitespace-nowrap shrink-0 disabled:opacity-60"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={Boolean(deletingRowId)}
                onClick={() => void handleRowDeleteFee(rowDeleteTarget)}
                className="h-9 inline-flex items-center justify-center gap-1.5 px-3 text-xs font-semibold text-white bg-red-700 hover:bg-red-800 rounded-xl whitespace-nowrap shrink-0 disabled:opacity-60"
              >
                <Trash2 className="w-3.5 h-3.5 shrink-0" />
                {deletingRowId ? 'Membuang...' : 'Buang Rekod'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Detail, Rekod Bayaran & Sunting Yuran */}
      {selectedFee && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
          <div className="bg-white rounded-3xl shadow-2xl w-full max-w-2xl max-h-[92vh] overflow-hidden flex flex-col">
            {/* Modal Header */}
            <div className="px-5 py-4 bg-gradient-to-r from-[#0E5A36] to-teal-800 text-white flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="text-[11px] font-semibold text-emerald-200 uppercase tracking-wide">
                  {selectedFee.kelas} · Lejar Yuran MBPK
                </div>
                <h2 className="text-base sm:text-lg font-bold leading-snug mt-0.5 break-words">
                  {selectedFee.nama}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setSelectedFeeId(null)}
                aria-label="Tutup"
                className="w-8 h-8 rounded-xl bg-white/15 hover:bg-white/25 flex items-center justify-center shrink-0 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Summary Strip */}
            {(() => {
              const j = computeYuranJumlah(selectedFee);
              const d = roundRm(selectedFee.dibayar);
              const b = roundRm(j - d);
              return (
                <div className="grid grid-cols-3 gap-2 px-5 py-3 bg-slate-50 border-b border-slate-200 text-center">
                  <div>
                    <div className="text-[11px] text-slate-500 font-medium">Jumlah Yuran</div>
                    <div className="text-sm sm:text-base font-mono font-bold text-slate-900 tabular-nums">
                      RM {formatRm(j)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-emerald-700 font-medium">Telah Dibayar</div>
                    <div className="text-sm sm:text-base font-mono font-bold text-emerald-700 tabular-nums">
                      RM {formatRm(d)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-rose-700 font-medium">Baki Semasa</div>
                    <div className="text-sm sm:text-base font-mono font-bold text-rose-700 tabular-nums">
                      RM {formatRm(b)}
                    </div>
                  </div>
                </div>
              );
            })()}

            {/* Tabs */}
            {isAdmin && (
              <div className="px-5 pt-3 flex items-center gap-2 border-b border-slate-100">
                <button
                  type="button"
                  onClick={() => {
                    setModalTab('bayaran');
                    setConfirmDelete(false);
                  }}
                  className={`h-9 px-3.5 text-xs font-semibold border-b-2 transition-colors inline-flex items-center gap-1.5 ${
                    modalTab === 'bayaran'
                      ? 'border-[#0E5A36] text-[#0E5A36]'
                      : 'border-transparent text-slate-500 hover:text-slate-800'
                  }`}
                >
                  <Receipt className="w-3.5 h-3.5" />
                  Bayaran & Sejarah Resit
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setModalTab('sunting');
                    setConfirmDelete(false);
                  }}
                  className={`h-9 px-3.5 text-xs font-semibold border-b-2 transition-colors inline-flex items-center gap-1.5 ${
                    modalTab === 'sunting'
                      ? 'border-[#0E5A36] text-[#0E5A36]'
                      : 'border-transparent text-slate-500 hover:text-slate-800'
                  }`}
                >
                  <Pencil className="w-3.5 h-3.5" />
                  Sunting Amaun Yuran
                </button>
              </div>
            )}

            {/* Modal Body */}
            <div className="flex-1 overflow-y-auto p-5 space-y-5">
              {modalTab === 'bayaran' ? (
                <>
                  {/* Form Rekod Bayaran Baharu (Bayaran Penuh & Ansuran mengikut Perkara) */}
                  {isAdmin && (
                    <form
                      onSubmit={handleRecordPayment}
                      className="rounded-2xl border border-emerald-200 bg-emerald-50/40 p-4 space-y-3.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-emerald-200/70">
                        <div>
                          <h3 className="text-xs font-bold text-[#0E5A36] uppercase tracking-wide">
                            Rekod Bayaran Baharu
                          </h3>
                          <p className="text-[11px] text-slate-600">
                            Tandakan Bayaran Penuh atau pilih & ubah amaun bayaran mengikut perkara. Hanya <strong>Kecemerlangan 2027</strong> dimasukkan ke Buku Tunai Digital (Modul, PIBG & Baju Pengakap dalam Lejar sahaja).
                          </p>
                        </div>

                        <label className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white border border-emerald-300 cursor-pointer hover:bg-emerald-50 transition-colors select-none">
                          <input
                            type="checkbox"
                            checked={isBayaranPenuh}
                            onChange={(e) => handleToggleBayaranPenuh(e.target.checked)}
                            className="w-4 h-4 rounded accent-[#0E5A36] cursor-pointer"
                          />
                          <span className="text-xs font-bold text-[#0E5A36]">
                            Bayaran Penuh
                          </span>
                        </label>
                      </div>

                      {/* Itemized Fee Allocation Table */}
                      <div className="overflow-x-auto rounded-xl border border-emerald-200 bg-white">
                        <table className="w-full min-w-[540px] text-[11.5px]">
                          <thead className="bg-[#0B4F32] text-white">
                            <tr>
                              <th className="py-2 px-2 text-center w-9">Pilih</th>
                              <th className="py-2 px-2.5 text-left">Perkara</th>
                              <th className="py-2 px-2 text-right whitespace-nowrap">Jumlah</th>
                              <th className="py-2 px-2 text-right whitespace-nowrap">Dibayar</th>
                              <th className="py-2 px-2 text-right whitespace-nowrap">Baki Perlu</th>
                              <th className="py-2 px-2 text-center w-32">Tarikh Bayaran</th>
                              <th className="py-2 px-2 text-right w-28">Amaun (RM)</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {FEE_ITEM_DEFS.map((def) => {
                              const jumlahItem = Math.max(
                                0,
                                roundRm(Number(selectedFee[def.key]) || 0)
                              );
                              const sudahDibayar = roundRm(paidByItem[def.key] || 0);
                              const bakiPerlu = Math.max(0, roundRm(jumlahItem - sudahDibayar));
                              const draft = itemDrafts[def.key];
                              const entering = draft.checked ? Math.max(0, roundRm(parseFloat(draft.amaun) || 0)) : 0;
                              const bakiSelepas = Math.max(0, roundRm(bakiPerlu - entering));
                              const disabledItem = bakiPerlu <= 0;

                              return (
                                <tr
                                  key={def.key}
                                  className={disabledItem ? 'bg-slate-50/70 text-slate-400' : draft.checked ? 'bg-emerald-50/40' : ''}
                                >
                                  <td className="py-2 px-2 text-center">
                                    <input
                                      type="checkbox"
                                      disabled={disabledItem}
                                      checked={draft.checked && !disabledItem}
                                      onChange={(e) =>
                                        handleToggleItemCheck(def.key, e.target.checked)
                                      }
                                      aria-label={`Pilih bayaran ${def.label}`}
                                      className="w-4 h-4 rounded accent-[#0E5A36] cursor-pointer disabled:cursor-not-allowed"
                                    />
                                  </td>
                                  <td className="py-2 px-2.5 font-medium text-slate-800">
                                    <div>{def.label}</div>
                                    {!disabledItem && draft.checked && (
                                      <div className="text-[10px] text-rose-700 font-normal">
                                        Baki selepas bayar: RM {formatRm(bakiSelepas)}
                                      </div>
                                    )}
                                    {disabledItem && (
                                      <div className="text-[10px] text-emerald-700 font-normal">
                                        {jumlahItem <= 0 ? 'Tiada caj' : 'Selesai dibayar'}
                                      </div>
                                    )}
                                  </td>
                                  <td className="py-2 px-2 text-right font-mono tabular-nums">
                                    {formatRm(jumlahItem)}
                                  </td>
                                  <td className="py-2 px-2 text-right font-mono tabular-nums text-emerald-700">
                                    {formatRm(sudahDibayar)}
                                  </td>
                                  <td className="py-2 px-2 text-right font-mono tabular-nums font-semibold text-rose-700">
                                    {formatRm(bakiPerlu)}
                                  </td>
                                  <td className="py-1.5 px-1.5">
                                    <input
                                      type="date"
                                      disabled={disabledItem || !draft.checked}
                                      value={draft.tarikh}
                                      onChange={(e) =>
                                        handleChangeItemDate(def.key, e.target.value)
                                      }
                                      aria-label={`Tarikh bayaran ${def.label}`}
                                      className="w-full h-8 px-1.5 text-[11px] rounded-lg border border-slate-200 bg-white disabled:bg-slate-100 disabled:text-slate-400"
                                    />
                                  </td>
                                  <td className="py-1.5 px-1.5">
                                    <input
                                      type="number"
                                      step="0.01"
                                      min="0"
                                      max={bakiPerlu || 0}
                                      disabled={disabledItem || !draft.checked}
                                      value={draft.amaun}
                                      onChange={(e) =>
                                        handleChangeItemAmount(def.key, e.target.value)
                                      }
                                      placeholder="0.00"
                                      aria-label={`Amaun bayaran ${def.label}`}
                                      className="w-full h-8 px-2 text-right text-[11.5px] font-mono tabular-nums rounded-lg border border-slate-200 bg-white disabled:bg-slate-100 disabled:text-slate-400"
                                    />
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>

                      {/* Live Total & Remaining Balance Strip */}
                      {(() => {
                        const j = computeYuranJumlah(selectedFee);
                        const d = roundRm(selectedFee.dibayar);
                        const bakiSemasa = Math.max(0, roundRm(j - d));
                        const bakiSelepas = Math.max(0, roundRm(bakiSemasa - draftPaymentTotal));
                        return (
                          <div className="grid grid-cols-2 gap-2.5 text-xs">
                            <div className="rounded-xl bg-white border border-emerald-200 px-3 py-2 flex items-center justify-between gap-2">
                              <span className="text-slate-600 font-medium">Jumlah Bayaran Ini</span>
                              <span className="font-mono font-bold tabular-nums text-emerald-700 text-sm">
                                RM {formatRm(draftPaymentTotal)}
                              </span>
                            </div>
                            <div className="rounded-xl bg-white border border-rose-200 px-3 py-2 flex items-center justify-between gap-2">
                              <span className="text-slate-600 font-medium">Baki Perlu Dibayar</span>
                              <span className="font-mono font-bold tabular-nums text-rose-700 text-sm">
                                RM {formatRm(bakiSelepas)}
                              </span>
                            </div>
                          </div>
                        );
                      })()}

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                        <div>
                          <label className="block text-[11px] font-medium text-slate-600 mb-1">
                            Kaedah Bayaran
                          </label>
                          <select
                            value={payMethod}
                            onChange={(e) => setPayMethod(e.target.value as PaymentMethod)}
                            className="w-full h-9 px-2.5 text-xs rounded-xl border border-slate-200 bg-white"
                          >
                            {PAYMENT_METHODS.map((m) => (
                              <option key={m} value={m}>
                                {m}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="block text-[11px] font-medium text-slate-600 mb-1">
                            No. Resit (pilihan)
                          </label>
                          <input
                            type="text"
                            maxLength={60}
                            value={payReceipt}
                            onChange={(e) => setPayReceipt(e.target.value)}
                            placeholder="cth: RES-2027-001"
                            className="w-full h-9 px-2.5 text-xs rounded-xl border border-slate-200 bg-white"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-medium text-slate-600 mb-1">
                            Catatan (pilihan)
                          </label>
                          <input
                            type="text"
                            maxLength={300}
                            value={payNote}
                            onChange={(e) => setPayNote(e.target.value)}
                            placeholder="cth: Ansuran 1"
                            className="w-full h-9 px-2.5 text-xs rounded-xl border border-slate-200 bg-white"
                          />
                        </div>
                      </div>

                      <div className="flex justify-end">
                        <button
                          type="submit"
                          disabled={savingPayment || seeding || draftPaymentTotal <= 0}
                          className="inline-flex items-center justify-center gap-1.5 h-9 px-4 text-xs font-semibold text-white bg-[#0E5A36] hover:bg-[#0B4429] rounded-xl transition-colors disabled:opacity-60"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          {savingPayment || seeding
                            ? 'Menyimpan...'
                            : `Simpan Bayaran (RM ${formatRm(draftPaymentTotal)})`}
                        </button>
                      </div>
                    </form>
                  )}

                  {/* Sejarah Transaksi Bayaran */}
                  <div className="space-y-2">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
                      <History className="w-3.5 h-3.5 text-slate-500" />
                      Sejarah Transaksi Bayaran ({payments.length})
                    </div>
                    {loadingPayments ? (
                      <div className="text-xs text-slate-500 py-4 text-center">
                        Memuatkan sejarah resit...
                      </div>
                    ) : payments.length === 0 ? (
                      <div className="rounded-2xl border border-dashed border-slate-200 py-5 px-4 text-center text-xs text-slate-500">
                        Belum ada transaksi bayaran direkodkan bagi murid ini.
                      </div>
                    ) : (
                      <div className="divide-y divide-slate-100 rounded-2xl border border-slate-200 overflow-hidden">
                        {payments.map((p) => (
                          <div
                            key={p.id}
                            className="px-3.5 py-2.5 bg-white flex items-start justify-between gap-3"
                          >
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                                <span className="font-mono font-bold text-emerald-700 tabular-nums">
                                  RM {formatRm(p.amaun)}
                                </span>
                                {p.isBayaranPenuh && (
                                  <span className="px-1.5 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-[10px] font-semibold text-emerald-800">
                                    Bayaran Penuh
                                  </span>
                                )}
                                <span className="text-slate-400">·</span>
                                <span className="font-medium text-slate-700">
                                  {p.kaedah}
                                </span>
                                <span className="text-slate-400">·</span>
                                <span className="text-slate-500">
                                  {formatTarikhPendek(p.tarikh)}
                                </span>
                              </div>
                              {Array.isArray(p.items) && p.items.length > 0 && (
                                <div className="mt-1.5 space-y-0.5 pl-2 border-l-2 border-emerald-200">
                                  {p.items.map((item, i) => (
                                    <div
                                      key={`${p.id}_${item.key}_${i}`}
                                      className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-700"
                                    >
                                      <span>
                                        {item.label}{' '}
                                        <span className="text-slate-400">
                                          ({formatTarikhPendek(item.tarikh)})
                                        </span>
                                      </span>
                                      <span className="font-mono tabular-nums font-semibold text-slate-800">
                                        RM {formatRm(item.amaun)}
                                      </span>
                                    </div>
                                  ))}
                                </div>
                              )}
                              {(p.noResit || p.catatan) && (
                                <div className="text-[11px] text-slate-500 mt-1 truncate">
                                  {p.noResit ? `Resit: ${p.noResit}` : ''}
                                  {p.noResit && p.catatan ? ' · ' : ''}
                                  {p.catatan || ''}
                                </div>
                              )}
                            </div>
                            {isAdmin && (
                              <button
                                type="button"
                                onClick={() => handleDeletePayment(p)}
                                disabled={deletingPayId === p.id}
                                title="Padam transaksi bayaran ini"
                                className="h-8 px-2.5 rounded-lg text-[11px] font-semibold text-rose-700 hover:bg-rose-50 inline-flex items-center gap-1 shrink-0 transition-colors disabled:opacity-50"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                Padam
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </>
              ) : (
                <form onSubmit={handleSaveEdit} className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="sm:col-span-2">
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">
                        Nama Murid
                      </label>
                      <input
                        type="text"
                        required
                        maxLength={140}
                        value={editForm.nama}
                        onChange={(e) =>
                          setEditForm((f) => ({ ...f, nama: e.target.value }))
                        }
                        className="w-full h-9 px-3 text-xs rounded-xl border border-slate-200 bg-white uppercase"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">
                        Kelas
                      </label>
                      <select
                        value={editForm.kelas}
                        onChange={(e) =>
                          setEditForm((f) => ({
                            ...f,
                            kelas: e.target.value as KelasName,
                          }))
                        }
                        className="w-full h-9 px-3 text-xs rounded-xl border border-slate-200 bg-white"
                      >
                        {KELAS_LIST.map((k) => (
                          <option key={k} value={k}>
                            {k}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                    {[
                      { key: 'baki2026', label: 'Baki 2026 (Kredit)' },
                      { key: 'kecemerlangan2027', label: 'Kecemerlangan 2027' },
                      { key: 'modul', label: 'Modul (25)' },
                      { key: 'yuranPibg', label: 'Yuran PIBG' },
                      { key: 'bajuPengakap', label: 'Baju Pengakap' },
                    ].map((field) => (
                      <div key={field.key}>
                        <label className="block text-[11px] font-medium text-slate-600 mb-1">
                          {field.label} (RM)
                        </label>
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          max="10000"
                          value={editForm[field.key as keyof typeof editForm]}
                          onChange={(e) =>
                            setEditForm((f) => ({
                              ...f,
                              [field.key]: e.target.value,
                            }))
                          }
                          className="w-full h-9 px-3 text-xs font-mono rounded-xl border border-slate-200 bg-white"
                        />
                      </div>
                    ))}
                    <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-1.5 flex flex-col justify-center">
                      <span className="text-[10px] font-semibold text-emerald-800">
                        Jumlah Baharu (Automatik)
                      </span>
                      <span className="text-sm font-mono font-bold text-[#0E5A36] tabular-nums">
                        RM {formatRm(editPreviewJumlah)}
                      </span>
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">
                      Catatan (pilihan)
                    </label>
                    <textarea
                      rows={2}
                      maxLength={400}
                      value={editForm.catatan}
                      onChange={(e) =>
                        setEditForm((f) => ({ ...f, catatan: e.target.value }))
                      }
                      className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 bg-white"
                    />
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
                    {!confirmDelete ? (
                      <button
                        type="button"
                        onClick={() => setConfirmDelete(true)}
                        className="inline-flex items-center gap-1.5 h-9 px-3 text-xs font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-xl transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Padam Rekod
                      </button>
                    ) : (
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-semibold text-rose-700">
                          Pasti padam?
                        </span>
                        <button
                          type="button"
                          onClick={handleDeleteFeeRecord}
                          disabled={savingEdit}
                          className="h-9 px-3 text-xs font-semibold text-white bg-rose-700 hover:bg-rose-800 rounded-xl transition-colors"
                        >
                          Ya, Padam
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDelete(false)}
                          className="h-9 px-3 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors"
                        >
                          Batal
                        </button>
                      </div>
                    )}

                    <button
                      type="submit"
                      disabled={savingEdit || seeding}
                      className="inline-flex items-center justify-center gap-1.5 h-9 px-4 text-xs font-semibold text-white bg-[#0E5A36] hover:bg-[#0B4429] rounded-xl transition-colors disabled:opacity-60"
                    >
                      {savingEdit || seeding ? 'Menyimpan...' : 'Simpan Kemaskini'}
                    </button>
                  </div>
                </form>
              )}
            </div>

            {/* Modal Footer */}
            <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-2">
              <BackToHomeButton
                onClick={() => {
                  setSelectedFeeId(null);
                  onGoHome();
                }}
              />
              <button
                type="button"
                onClick={() => setSelectedFeeId(null)}
                className="h-9 px-4 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-100 border border-slate-200 rounded-xl transition-colors"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Tambah Rekod Murid Yuran Baharu */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
          <div className="bg-white rounded-3xl shadow-2xl w-full max-w-xl max-h-[92vh] overflow-hidden flex flex-col">
            <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between gap-3">
              <h2 className="text-base font-bold">Tambah Rekod Yuran Murid</h2>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                aria-label="Tutup"
                className="w-8 h-8 rounded-xl bg-white/15 hover:bg-white/25 flex items-center justify-center transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              onSubmit={handleAddFeeRecord}
              className="flex-1 overflow-y-auto p-5 space-y-4"
            >
              {availableStudentsToPick.length > 0 && (
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Pilih Pantas drp Pangkalan Data Murid (pilihan)
                  </label>
                  <select
                    defaultValue=""
                    onChange={(e) => {
                      const stu = availableStudentsToPick.find(
                        (s) => s.id === e.target.value
                      );
                      if (stu) {
                        setAddForm((f) => ({
                          ...f,
                          nama: stu.nama,
                          kelas: stu.kelas,
                        }));
                      }
                    }}
                    className="w-full h-9 px-3 text-xs rounded-xl border border-slate-200 bg-slate-50"
                  >
                    <option value="">-- Pilih murid belum ada dalam lejar --</option>
                    {availableStudentsToPick.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.kelas} — {s.nama}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Nama Murid
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={140}
                    value={addForm.nama}
                    onChange={(e) =>
                      setAddForm((f) => ({ ...f, nama: e.target.value }))
                    }
                    placeholder="CONTOH: MUHAMMAD ALI BIN ABU"
                    className="w-full h-9 px-3 text-xs rounded-xl border border-slate-200 bg-white uppercase"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Kelas
                  </label>
                  <select
                    value={addForm.kelas}
                    onChange={(e) =>
                      setAddForm((f) => ({
                        ...f,
                        kelas: e.target.value as KelasName,
                      }))
                    }
                    className="w-full h-9 px-3 text-xs rounded-xl border border-slate-200 bg-white"
                  >
                    {KELAS_LIST.map((k) => (
                      <option key={k} value={k}>
                        {k}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {[
                  { key: 'baki2026', label: 'Baki 2026 (Kredit)' },
                  { key: 'kecemerlangan2027', label: 'Kecemerlangan 2027' },
                  { key: 'modul', label: 'Modul (25)' },
                  { key: 'yuranPibg', label: 'Yuran PIBG' },
                  { key: 'bajuPengakap', label: 'Baju Pengakap' },
                ].map((field) => (
                  <div key={field.key}>
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">
                      {field.label} (RM)
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      max="10000"
                      value={addForm[field.key as keyof typeof addForm]}
                      onChange={(e) =>
                        setAddForm((f) => ({
                          ...f,
                          [field.key]: e.target.value,
                        }))
                      }
                      className="w-full h-9 px-3 text-xs font-mono rounded-xl border border-slate-200 bg-white"
                    />
                  </div>
                ))}
                <div className="rounded-xl bg-teal-50 border border-teal-200 px-3 py-1.5 flex flex-col justify-center">
                  <span className="text-[10px] font-semibold text-teal-800">
                    Jumlah Yuran
                  </span>
                  <span className="text-sm font-mono font-bold text-teal-900 tabular-nums">
                    RM {formatRm(addPreviewJumlah)}
                  </span>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  Catatan (pilihan)
                </label>
                <input
                  type="text"
                  maxLength={400}
                  value={addForm.catatan}
                  onChange={(e) =>
                    setAddForm((f) => ({ ...f, catatan: e.target.value }))
                  }
                  placeholder="cth: Murid baharu / Saujana 1"
                  className="w-full h-9 px-3 text-xs rounded-xl border border-slate-200 bg-white"
                />
              </div>

              <div className="flex items-center justify-between gap-2 pt-3 border-t border-slate-100">
                <BackToHomeButton
                  onClick={() => {
                    setShowAddModal(false);
                    onGoHome();
                  }}
                />
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowAddModal(false)}
                    className="h-9 px-3 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={savingAdd || seeding}
                    className="h-9 px-4 text-xs font-semibold text-white bg-[#0E5A36] hover:bg-[#0B4429] rounded-xl transition-colors disabled:opacity-60"
                  >
                    {savingAdd || seeding ? 'Menyimpan...' : 'Tambah Rekod'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
        </>
      )}
    </div>
  );
};
