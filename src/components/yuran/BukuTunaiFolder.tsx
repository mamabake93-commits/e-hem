import React from 'react';
import {
  ArrowLeft,
  BookOpen,
  CalendarRange,
  FileSpreadsheet,
  FileText,
  Folder,
  Plus,
  Table2,
  Trash2,
  X,
} from 'lucide-react';
import {
  KELAS_LIST,
  SCHOOL_INFO,
  type CashbookEntryRecord,
  type CashbookEntryType,
  type KelasName,
  type MbpkFeeRecord,
  type YuranProgramRecord,
} from '../../types';
import {
  computeYuranJumlah,
  formatRm,
  getCashbookEligibleEntryAmount,
  roundRm,
} from '../../lib/yuranSeedData';
import {
  createCashbookEntry,
  deleteCashbookEntry,
} from '../../lib/dataService';
import { formatTarikhPendek, toDateStr } from '../../lib/dateUtils';
import { exportCashbookKelasExcel } from '../../lib/exportExcel';
import { exportCashbookKelasPdf } from '../../lib/exportPdf';
import { BackToHomeButton } from '../BackToHomeButton';
import { LencanaSekolah } from '../OfficialCrests';

interface BukuTunaiFolderProps {
  entries: CashbookEntryRecord[];
  programs: YuranProgramRecord[];
  fees: MbpkFeeRecord[];
  selectedKelas: KelasName | null;
  onSelectKelas: (kelas: KelasName | null) => void;
  onOpenLejarKelas?: (kelas: KelasName) => void;
  onOpenProgramFolder: () => void;
  isAdmin: boolean;
  onRefresh: () => Promise<void>;
  onBackToFolders: () => void;
  onGoHome: () => void;
  onToast: (msg: string, tone?: 'success' | 'error') => void;
}

const KELAS_META: Record<KelasName, { code: string; guruKelas: string }> = {
  'Saujana 1': { code: 'Kelas 01', guruKelas: 'Afiqah Binti Azman' },
  'Saujana 2': { code: 'Kelas 02', guruKelas: 'Mohd Firdaus bin Mohd Akhir' },
  'Saujana 3': { code: 'Kelas 03', guruKelas: 'Norhamiza binti Abd Kadir' },
  'Saujana 4': { code: 'Kelas 04', guruKelas: "Ruhill A'zimei binti Mohammad" },
  'Saujana 5': { code: 'Kelas 05', guruKelas: 'Afida binti Ahmad' },
  'Saujana 6': { code: 'Kelas 06', guruKelas: 'Zulrida binti Ismail' },
};

export const BukuTunaiFolder: React.FC<BukuTunaiFolderProps> = ({
  entries,
  programs,
  fees,
  selectedKelas,
  onSelectKelas,
  onOpenLejarKelas,
  onOpenProgramFolder,
  isAdmin,
  onRefresh,
  onBackToFolders,
  onGoHome,
  onToast,
}) => {
  const [showEntryModal, setShowEntryModal] = React.useState(false);
  const [entryJenis, setEntryJenis] = React.useState<CashbookEntryType>('masuk');
  const [tarikh, setTarikh] = React.useState(() => toDateStr(new Date()));
  const [amaun, setAmaun] = React.useState('');
  const [butiran, setButiran] = React.useState('');
  const [noRujukan, setNoRujukan] = React.useState('');
  const [kategori, setKategori] = React.useState('Baki Bawa Hadapan');
  const [linkedProgramId, setLinkedProgramId] = React.useState('');
  const [entryStudentId, setEntryStudentId] = React.useState('all');
  const [catatan, setCatatan] = React.useState('');
  const [saving, setSaving] = React.useState(false);
  const [deletingId, setDeletingId] = React.useState<string | null>(null);
  const [exportingPdf, setExportingPdf] = React.useState(false);
  const [selectedStudentId, setSelectedStudentId] = React.useState<string>('all');

  React.useEffect(() => {
    setSelectedStudentId('all');
  }, [selectedKelas]);

  const classFees = React.useMemo(() => {
    if (!selectedKelas) return [];
    return fees
      .filter((f) => f.kelas === selectedKelas)
      .sort((a, b) => a.nama.localeCompare(b.nama, 'ms'));
  }, [fees, selectedKelas]);

  const selectedStudentFee = React.useMemo(() => {
    if (selectedStudentId === 'all') return null;
    return classFees.find((f) => f.id === selectedStudentId) || null;
  }, [classFees, selectedStudentId]);

  const eligibleEntries = React.useMemo<CashbookEntryRecord[]>(() => {
    const result: CashbookEntryRecord[] = [];
    for (const e of entries) {
      const amt = getCashbookEligibleEntryAmount(e);
      if (amt <= 0) continue;
      result.push({
        ...e,
        amaun: amt,
        ...(e.sumber === 'yuran_bayaran' ? { kategori: 'Kecemerlangan 2027' } : {}),
      });
    }
    return result;
  }, [entries]);

  const classStats = React.useMemo(() => {
    return KELAS_LIST.map((kelas) => {
      const kFees = fees.filter((f) => f.kelas === kelas);
      const baki2026 = roundRm(kFees.reduce((a, f) => a + roundRm(f.baki2026), 0));
      const list = eligibleEntries.filter((e) => e.kelas === kelas);
      const masukTransaksi = roundRm(
        list.filter((e) => e.jenis === 'masuk').reduce((a, e) => a + roundRm(e.amaun), 0)
      );
      const masuk = roundRm(baki2026 + masukTransaksi);
      const keluar = roundRm(
        list.filter((e) => e.jenis === 'keluar').reduce((a, e) => a + roundRm(e.amaun), 0)
      );
      const baki = roundRm(masuk - keluar);
      const bakiYuranBelumDibayar = roundRm(
        kFees.reduce((acc, f) => {
          const unpaid = roundRm(computeYuranJumlah(f) - roundRm(f.dibayar));
          return acc + (unpaid > 0 ? unpaid : 0);
        }, 0)
      );
      const feeCount = kFees.length;
      const programOutCount = list.filter((e) => e.sumber === 'program').length;
      return {
        kelas,
        baki2026,
        masuk,
        keluar,
        baki,
        bakiYuranBelumDibayar,
        count: list.length,
        feeCount,
        programOutCount,
      };
    });
  }, [eligibleEntries, fees]);

  const overallStats = React.useMemo(() => {
    return classStats.reduce(
      (acc, r) => ({
        masuk: roundRm(acc.masuk + r.masuk),
        keluar: roundRm(acc.keluar + r.keluar),
        baki: roundRm(acc.baki + r.baki),
        count: acc.count + r.count,
      }),
      { masuk: 0, keluar: 0, baki: 0, count: 0 }
    );
  }, [classStats]);

  const sheetMeta = React.useMemo(() => {
    if (selectedStudentFee) {
      const jumlah = computeYuranJumlah(selectedStudentFee);
      const bakiBelumDibayar = Math.max(0, roundRm(jumlah - roundRm(selectedStudentFee.dibayar)));
      return {
        namaMurid: selectedStudentFee.nama,
        kecemerlanganAmount: roundRm(selectedStudentFee.kecemerlangan2027),
        bakiYuranBelumDibayar: bakiBelumDibayar,
        baki2026: roundRm(selectedStudentFee.baki2026),
      };
    }
    const totalUnpaid = roundRm(
      classFees.reduce((acc, f) => {
        const baki = roundRm(computeYuranJumlah(f) - roundRm(f.dibayar));
        return acc + (baki > 0 ? baki : 0);
      }, 0)
    );
    const totalBaki2026 = roundRm(
      classFees.reduce((acc, f) => acc + roundRm(f.baki2026), 0)
    );
    return {
      namaMurid: 'Semua Murid (Buku Tunai Induk)',
      kecemerlanganAmount: 250,
      bakiYuranBelumDibayar: totalUnpaid,
      baki2026: totalBaki2026,
    };
  }, [classFees, selectedStudentFee]);

  const activeEntries = React.useMemo(() => {
    if (!selectedKelas) return [];
    const filteredByScope = eligibleEntries.filter((e) => {
      if (e.kelas !== selectedKelas) return false;
      if (selectedStudentFee) {
        return (
          e.feeId === selectedStudentFee.id ||
          (Boolean(e.studentName) &&
            e.studentName!.trim().toUpperCase() ===
              selectedStudentFee.nama.trim().toUpperCase())
        );
      }
      return true;
    });
    const sorted = filteredByScope.sort((a, b) => {
      const dt = a.tarikh.localeCompare(b.tarikh);
      return dt !== 0 ? dt : a.id.localeCompare(b.id);
    });
    let running = sheetMeta.baki2026;
    return sorted.map((e) => {
      const debit = e.jenis === 'masuk' ? roundRm(e.amaun) : 0;
      const kredit = e.jenis === 'keluar' ? roundRm(e.amaun) : 0;
      running = roundRm(running + debit - kredit);
      return { ...e, debit, kredit, runningBalance: running };
    });
  }, [eligibleEntries, selectedKelas, selectedStudentFee, sheetMeta.baki2026]);

  const sheetTotals = React.useMemo(() => {
    const debitTransaksi = roundRm(activeEntries.reduce((a, e) => a + e.debit, 0));
    const debit = roundRm(sheetMeta.baki2026 + debitTransaksi);
    const kredit = roundRm(activeEntries.reduce((a, e) => a + e.kredit, 0));
    return { debit, kredit, baki: roundRm(debit - kredit) };
  }, [activeEntries, sheetMeta.baki2026]);

  // Row 1 is always "Baki 2026 - rujuk lejar", transactions start at row 2
  const usedRowsCount = 1 + activeEntries.length;
  const totalDisplayRows = Math.max(20, usedRowsCount);
  const blankRowCount = Math.max(0, totalDisplayRows - usedRowsCount);

  const activeClassStat = React.useMemo(
    () => classStats.find((c) => c.kelas === selectedKelas) || null,
    [classStats, selectedKelas]
  );

  const openAddModal = (jenis: CashbookEntryType) => {
    setEntryJenis(jenis);
    setTarikh(toDateStr(new Date()));
    setAmaun('');
    setButiran('');
    setNoRujukan('');
    setKategori(jenis === 'masuk' ? 'Lain-lain Terimaan' : 'Perbelanjaan Kelas');
    setLinkedProgramId('');
    setEntryStudentId(selectedStudentId);
    setCatatan('');
    setShowEntryModal(true);
  };

  const handleSaveEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedKelas || !isAdmin || saving) return;
    const val = roundRm(parseFloat(amaun));
    if (!Number.isFinite(val) || val <= 0) {
      onToast('Sila masukkan amaun yang sah (lebih daripada RM 0.00).', 'error');
      return;
    }
    if (butiran.trim().length < 2) {
      onToast('Sila masukkan butiran transaksi.', 'error');
      return;
    }

    const linkedProg =
      entryJenis === 'keluar' && linkedProgramId
        ? programs.find((p) => p.id === linkedProgramId) || null
        : null;
    const targetStu =
      entryStudentId !== 'all'
        ? classFees.find((f) => f.id === entryStudentId) || null
        : null;

    setSaving(true);
    try {
      await createCashbookEntry({
        kelas: selectedKelas,
        tarikh,
        jenis: entryJenis,
        amaun: val,
        butiran: targetStu
          ? `${butiran.trim()} — ${targetStu.nama}`
          : butiran.trim(),
        noRujukan,
        sumber: linkedProg
          ? 'program'
          : kategori === 'Baki Bawa Hadapan'
          ? 'baki_awal'
          : 'lain',
        kategori: linkedProg ? 'Pengeluaran Program' : kategori,
        programId: linkedProg?.id || '',
        programNama: linkedProg?.nama || '',
        studentName: targetStu?.nama || '',
        feeId: targetStu?.id || '',
        catatan,
      });
      onToast(
        `${entryJenis === 'masuk' ? 'Wang masuk' : 'Wang keluar'} RM ${formatRm(val)} direkodkan dalam Buku Tunai ${selectedKelas}.`
      );
      setAmaun('');
      setButiran('');
      setNoRujukan('');
      setCatatan('');
      await onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal menyimpan transaksi buku tunai.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteEntry = async (entry: CashbookEntryRecord) => {
    if (!isAdmin || deletingId) return;
    if (entry.sumber === 'yuran_bayaran') {
      onToast(
        'Transaksi ini dipautkan terus daripada bayaran Lejar MBPK. Padam rekod bayaran melalui Folder Lejar MBPK supaya baki kekal selaras.',
        'error'
      );
      return;
    }
    setDeletingId(entry.id);
    try {
      await deleteCashbookEntry(entry.id);
      onToast(`Transaksi "${entry.butiran}" dipadam.`);
      await onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal memadam transaksi.', 'error');
    } finally {
      setDeletingId(null);
    }
  };

  const handleExportPdf = async () => {
    if (!selectedKelas) return;
    setExportingPdf(true);
    try {
      await exportCashbookKelasPdf(selectedKelas, activeEntries, sheetMeta);
      onToast(`PDF Buku Tunai ${selectedKelas} berjaya dimuat turun.`);
    } catch {
      onToast('Gagal menjana PDF buku tunai.', 'error');
    } finally {
      setExportingPdf(false);
    }
  };

  const handleExportExcel = () => {
    if (!selectedKelas) return;
    try {
      exportCashbookKelasExcel(selectedKelas, activeEntries, sheetMeta);
      onToast(`Excel Buku Tunai ${selectedKelas} berjaya dimuat turun.`);
    } catch {
      onToast('Gagal mengeksport Excel buku tunai.', 'error');
    }
  };

  // ---------- 6 Class Folders Hub ----------
  if (!selectedKelas) {
    return (
      <div className="space-y-5">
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
          <h2 className="text-lg sm:text-xl font-bold text-slate-900">
            Buku Tunai Digital Mengikut Kelas
          </h2>
        </div>

        {/* 6 Class Folder Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {classStats.map((stat) => {
            const meta = KELAS_META[stat.kelas];
            const hasUnpaid = stat.bakiYuranBelumDibayar > 0;
            return (
              <div
                key={stat.kelas}
                className="rounded-2xl bg-white border border-slate-200 shadow-xs hover:shadow-md transition-shadow overflow-hidden flex flex-col"
              >
                {/* Jalur 3 Warna Rasmi Sekolah */}
                <div className="h-[5px] w-full flex shrink-0">
                  <div className="flex-1 bg-[#0B4F32]" />
                  <div className="flex-1 bg-[#F4C419]" />
                  <div className="flex-1 bg-[#C53030]" />
                </div>

                <div className="p-5 flex-1 flex flex-col">
                  {/* Ikon Folder & Label Kelas */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="w-11 h-11 rounded-xl bg-[#0B4F32] flex items-center justify-center shrink-0">
                      <Folder className="w-5 h-5 text-[#F4C419]" strokeWidth={2} />
                    </div>
                    <div className="text-right font-mono leading-tight">
                      <div className="text-xs text-slate-500">{meta.code}</div>
                      <div className="text-xs font-medium text-slate-700 mt-1 tabular-nums">
                        {stat.feeCount} Murid
                      </div>
                    </div>
                  </div>

                  {/* Nama Kelas & Guru Kelas */}
                  <div className="mt-4">
                    <h3 className="text-[22px] font-bold text-slate-900 leading-tight tracking-tight">
                      {stat.kelas}
                    </h3>
                    <p className="text-xs font-semibold text-[#0B4F32] mt-1">
                      Guru Kelas: {meta.guruKelas}
                    </p>
                  </div>

                  {/* Ringkasan Tunai Bersih & Baki Yuran */}
                  <div className="mt-4 space-y-2.5 text-xs font-mono">
                    <div className="flex items-baseline justify-between gap-3">
                      <span className="text-slate-500">Tunai Bersih</span>
                      <span className="font-bold text-slate-900 tabular-nums whitespace-nowrap">
                        RM {formatRm(stat.baki)}
                      </span>
                    </div>
                    <div className="flex items-start justify-between gap-3">
                      <span className="text-slate-500 leading-snug">
                        Baki Yuran Belum
                        <br />
                        Dibayar
                      </span>
                      <span
                        className={`font-bold tabular-nums text-right leading-snug ${
                          hasUnpaid ? 'text-[#B91C1C]' : 'text-[#0B4F32]'
                        }`}
                      >
                        {hasUnpaid ? (
                          <>
                            RM
                            <br />
                            {formatRm(stat.bakiYuranBelumDibayar)}
                          </>
                        ) : (
                          `RM ${formatRm(0)}`
                        )}
                      </span>
                    </div>
                  </div>

                  {/* Butang Tindakan */}
                  <div className="pt-5 mt-auto grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => onSelectKelas(stat.kelas)}
                      className="h-10 px-3 rounded-lg bg-[#0B4F32] hover:bg-[#083B25] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                    >
                      <BookOpen className="w-3.5 h-3.5 shrink-0" />
                      Buku Tunai
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenLejarKelas?.(stat.kelas)}
                      className="h-10 px-3 rounded-lg bg-[#FEF3C7] hover:bg-[#FDE68A] border border-[#F59E0B]/40 text-slate-900 text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                    >
                      <Table2 className="w-3.5 h-3.5 shrink-0" />
                      Lejar Kewangan
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  // ---------- Specific Class Digital Cashbook View (Exact PDF Replica) ----------
  return (
    <div className="space-y-4">
      {/* Compact Toolbar Above Sheet */}
      <div className="apple-card rounded-3xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <BackToHomeButton onClick={onGoHome} />
          <button
            type="button"
            onClick={() => onSelectKelas(null)}
            className="inline-flex items-center justify-center gap-1.5 h-9 px-3 text-xs font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 border border-slate-200 rounded-xl transition-colors whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
            6 Kelas
          </button>
          <select
            aria-label="Pilih paparan buku tunai murid"
            value={selectedStudentId}
            onChange={(e) => setSelectedStudentId(e.target.value)}
            className="h-9 px-3 text-xs font-medium text-slate-800 bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-500/30 max-w-full sm:max-w-[260px]"
          >
            <option value="all">Semua Murid (Buku Tunai Induk)</option>
            {classFees.map((f) => (
              <option key={f.id} value={f.id}>
                {f.nama}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportPdf}
            disabled={exportingPdf}
            className="inline-flex items-center justify-center gap-1.5 h-9 px-3 text-xs font-semibold text-white bg-[#0B4F32] hover:bg-[#083B25] rounded-xl transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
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
            <>
              <button
                type="button"
                onClick={() => openAddModal('masuk')}
                className="inline-flex items-center justify-center gap-1.5 h-9 px-3 text-xs font-semibold text-white bg-[#0E5A36] hover:bg-[#0B4429] rounded-xl transition-colors whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5 shrink-0" />
                Wang Masuk
              </button>
              <button
                type="button"
                onClick={() => openAddModal('keluar')}
                className="inline-flex items-center justify-center gap-1.5 h-9 px-3 text-xs font-semibold text-white bg-rose-700 hover:bg-rose-800 rounded-xl transition-colors whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5 shrink-0" />
                Wang Keluar
              </button>
            </>
          )}
        </div>
      </div>

      {/* Official Digital Cashbook Sheet — Exact Replica of Attached PDF */}
      <div className="bg-white border border-slate-300 shadow-sm rounded-md mx-auto w-full max-w-[900px] p-4 sm:p-8 lg:p-10 text-slate-900">
        {/* Letterhead */}
        <div className="flex items-start gap-3 sm:gap-5 pb-5 sm:pb-6">
          <div className="shrink-0">
            <LencanaSekolah size={74} className="w-14 h-14 sm:w-[74px] sm:h-[74px]" />
          </div>
          <div className="min-w-0 leading-snug pt-0.5">
            <h2 className="text-[13px] sm:text-[18px] font-bold tracking-tight text-slate-900 uppercase">
              {SCHOOL_INFO.nama}
            </h2>
            <p className="text-[10.5px] sm:text-[12.5px] text-slate-800 uppercase mt-0.5">
              {SCHOOL_INFO.alamat}
            </p>
            <p className="text-[11px] sm:text-[13px] font-bold text-slate-900 uppercase mt-0.5">
              UNIT {SCHOOL_INFO.program}
            </p>
            <p className="text-[10.5px] sm:text-[12.5px] text-slate-700 uppercase mt-0.5">
              BUKU TUNAI DIGITAL MBPK SAMANAN
            </p>
          </div>
        </div>

        {/* 2x2 Metadata Block */}
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-y-1.5 gap-x-6 pb-4 text-[11.5px] sm:text-[12.5px]">
          <div className="sm:col-span-7 flex flex-wrap items-baseline gap-x-2">
            <span className="font-bold text-slate-900">Nama Murid:</span>
            <span className="text-slate-800">{sheetMeta.namaMurid}</span>
          </div>
          <div className="sm:col-span-5 flex flex-wrap items-baseline gap-x-2">
            <span className="font-bold text-slate-900">Kelas:</span>
            <span className="text-slate-800">{selectedKelas}</span>
          </div>
          <div className="sm:col-span-7 flex flex-wrap items-baseline gap-x-2">
            <span className="font-bold text-slate-900">Bayaran Kecemerlangan:</span>
            <span className="font-mono tabular-nums text-slate-800">
              RM {formatRm(sheetMeta.kecemerlanganAmount)}
            </span>
          </div>
          <div className="sm:col-span-5 flex flex-wrap items-baseline gap-x-2">
            <span className="font-bold text-slate-900">Baki Yuran Belum Dibayar:</span>
            <span className="font-mono tabular-nums text-slate-800">
              RM {formatRm(sheetMeta.bakiYuranBelumDibayar)}
            </span>
          </div>
        </div>

        {/* Exact 6-Column Grid Table (Minimum 20 Numbered Rows) */}
        <div className="overflow-x-auto">
          <table className="w-full table-fixed min-w-[600px] border-collapse border border-slate-300 text-[11.5px] sm:text-[12px]">
            <thead>
              <tr className="bg-[#0B4F32] text-white">
                <th className="py-2 px-2 text-center font-semibold border border-[#0B4F32] w-[6%]">
                  Bil
                </th>
                <th className="py-2 px-2.5 text-left font-semibold border border-[#0B4F32] w-[13%]">
                  Tarikh
                </th>
                <th className="py-2 px-2.5 text-left font-semibold border border-[#0B4F32] w-[47%]">
                  Perkara
                </th>
                <th className="py-2 px-2.5 text-right font-semibold border border-[#0B4F32] w-[11.3%]">
                  Debit (RM)
                </th>
                <th className="py-2 px-2.5 text-right font-semibold border border-[#0B4F32] w-[11.3%]">
                  Kredit (RM)
                </th>
                <th className="py-2 px-2.5 text-right font-semibold border border-[#0B4F32] w-[11.4%]">
                  Baki (RM)
                </th>
              </tr>
            </thead>
            <tbody>
              {/* Baris Pertama Wajib: Baki 2026 (4/1/2027) */}
              <tr className="bg-emerald-50/40 font-medium">
                <td className="h-[30px] px-2 text-center text-slate-700 border border-slate-300 tabular-nums">
                  1
                </td>
                <td className="h-[30px] px-2.5 text-left text-slate-700 border border-slate-300 whitespace-nowrap tabular-nums">
                  4/1/2027
                </td>
                <td className="h-[30px] px-2.5 text-left text-slate-900 border border-slate-300 font-semibold">
                  Baki 2026
                </td>
                <td className="h-[30px] px-2.5 text-right font-mono tabular-nums text-slate-900 border border-slate-300">
                  {formatRm(sheetMeta.baki2026)}
                </td>
                <td className="h-[30px] px-2.5 text-right font-mono tabular-nums text-slate-900 border border-slate-300" />
                <td className="h-[30px] px-2.5 text-right font-mono tabular-nums text-slate-900 border border-slate-300 font-semibold">
                  {formatRm(sheetMeta.baki2026)}
                </td>
              </tr>
              {activeEntries.map((e, idx) => (
                <tr key={e.id} className="group hover:bg-emerald-50/35">
                  <td className="h-[30px] px-2 text-center text-slate-700 border border-slate-300 tabular-nums">
                    {idx + 2}
                  </td>
                  <td className="h-[30px] px-2.5 text-left text-slate-800 border border-slate-300 whitespace-nowrap tabular-nums">
                    {formatTarikhPendek(e.tarikh)}
                  </td>
                  <td className="h-[30px] px-2.5 text-left text-slate-900 border border-slate-300">
                    <div className="flex items-center justify-between gap-2 min-w-0">
                      <div className="min-w-0 truncate" title={e.catatan || e.butiran}>
                        {e.sumber === 'program' && e.programNama ? (
                          <button
                            type="button"
                            onClick={onOpenProgramFolder}
                            className="inline-flex items-center gap-1 text-left text-violet-900 hover:underline font-medium max-w-full"
                            title="Buka Folder Program & Aktiviti"
                          >
                            <CalendarRange className="w-3 h-3 shrink-0 text-violet-700" />
                            <span className="truncate">
                              {e.butiran} ({e.programNama})
                            </span>
                          </button>
                        ) : (
                          <span>{e.butiran}</span>
                        )}
                      </div>
                      {isAdmin && e.sumber !== 'yuran_bayaran' && (
                        <button
                          type="button"
                          onClick={() => handleDeleteEntry(e)}
                          disabled={deletingId === e.id}
                          title="Padam transaksi"
                          className="opacity-0 group-hover:opacity-100 focus:opacity-100 h-5 w-5 inline-flex items-center justify-center rounded text-rose-700 hover:bg-rose-50 shrink-0 transition-opacity disabled:opacity-30"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  </td>
                  <td className="h-[30px] px-2.5 text-right font-mono tabular-nums text-slate-900 border border-slate-300">
                    {e.debit > 0 ? formatRm(e.debit) : ''}
                  </td>
                  <td className="h-[30px] px-2.5 text-right font-mono tabular-nums text-slate-900 border border-slate-300">
                    {e.kredit > 0 ? formatRm(e.kredit) : ''}
                  </td>
                  <td className="h-[30px] px-2.5 text-right font-mono tabular-nums text-slate-900 border border-slate-300">
                    {formatRm(e.runningBalance)}
                  </td>
                </tr>
              ))}
              {Array.from({ length: blankRowCount }).map((_, i) => (
                <tr key={`blank-${i}`}>
                  <td className="h-[30px] px-2 text-center text-slate-600 border border-slate-300 tabular-nums">
                    {usedRowsCount + i + 1}
                  </td>
                  <td className="h-[30px] px-2.5 border border-slate-300" />
                  <td className="h-[30px] px-2.5 border border-slate-300" />
                  <td className="h-[30px] px-2.5 border border-slate-300" />
                  <td className="h-[30px] px-2.5 border border-slate-300" />
                  <td className="h-[30px] px-2.5 border border-slate-300" />
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="bg-slate-50 font-bold text-slate-900">
                <td className="py-2.5 px-2 border border-slate-300" />
                <td className="py-2.5 px-2.5 border border-slate-300" />
                <td className="py-2.5 px-2.5 text-left border border-slate-300">
                  JUMLAH KESELURUHAN (HALAMAN INI)
                </td>
                <td className="py-2.5 px-2.5 text-right font-mono tabular-nums border border-slate-300">
                  {formatRm(sheetTotals.debit)}
                </td>
                <td className="py-2.5 px-2.5 text-right font-mono tabular-nums border border-slate-300">
                  {formatRm(sheetTotals.kredit)}
                </td>
                <td className="py-2.5 px-2.5 text-right font-mono tabular-nums border border-slate-300">
                  {formatRm(sheetTotals.baki)}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>

        {/* Keep unused class stats reference minimal? */}
        {activeClassStat && activeEntries.length === 0 && (
          <p className="sr-only">
            Buku Tunai {activeClassStat.kelas} belum mempunyai transaksi.
          </p>
        )}
      </div>

      {/* Add Manual Entry Modal */}
      {showEntryModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
          <div className="bg-white rounded-3xl shadow-2xl w-full max-w-lg overflow-hidden flex flex-col">
            <div
              className={`px-5 py-4 text-white flex items-center justify-between ${
                entryJenis === 'masuk' ? 'bg-[#0E5A36]' : 'bg-rose-700'
              }`}
            >
              <h3 className="text-base font-bold">
                Rekod {entryJenis === 'masuk' ? 'Wang Masuk' : 'Wang Keluar'} — {selectedKelas}
              </h3>
              <button
                type="button"
                onClick={() => setShowEntryModal(false)}
                className="w-8 h-8 rounded-xl bg-white/15 hover:bg-white/25 flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEntry} className="p-5 space-y-3.5">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Tarikh
                  </label>
                  <input
                    type="date"
                    required
                    value={tarikh}
                    onChange={(e) => setTarikh(e.target.value)}
                    className="w-full h-9 px-2.5 text-xs rounded-xl border border-slate-200 bg-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Amaun (RM)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    max="50000"
                    required
                    value={amaun}
                    onChange={(e) => setAmaun(e.target.value)}
                    placeholder="0.00"
                    className="w-full h-9 px-2.5 text-xs font-mono rounded-xl border border-slate-200 bg-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  Butiran Transaksi
                </label>
                <input
                  type="text"
                  required
                  maxLength={200}
                  value={butiran}
                  onChange={(e) => setButiran(e.target.value)}
                  placeholder={
                    entryJenis === 'masuk'
                      ? 'cth: Sumbangan waris / Bayaran manual lain'
                      : 'cth: Belian alatan aktiviti murid'
                  }
                  className="w-full h-9 px-3 text-xs rounded-xl border border-slate-200 bg-white"
                />
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  Sasaran Murid (pilihan)
                </label>
                <select
                  value={entryStudentId}
                  onChange={(e) => setEntryStudentId(e.target.value)}
                  className="w-full h-9 px-3 text-xs rounded-xl border border-slate-200 bg-white"
                >
                  <option value="all">Semua Murid (Kelas {selectedKelas})</option>
                  {classFees.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.nama}
                    </option>
                  ))}
                </select>
              </div>

              {entryJenis === 'keluar' && (
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Pautkan ke Program & Aktiviti (pilihan)
                  </label>
                  <select
                    value={linkedProgramId}
                    onChange={(e) => setLinkedProgramId(e.target.value)}
                    className="w-full h-9 px-3 text-xs rounded-xl border border-slate-200 bg-white"
                  >
                    <option value="">-- Tiada pautan program (perbelanjaan am) --</option>
                    {programs.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.nama} ({p.tarikhMula})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Kategori
                  </label>
                  <select
                    value={linkedProgramId ? 'Pengeluaran Program' : kategori}
                    disabled={Boolean(linkedProgramId)}
                    onChange={(e) => setKategori(e.target.value)}
                    className="w-full h-9 px-2.5 text-xs rounded-xl border border-slate-200 bg-white disabled:bg-slate-50"
                  >
                    {entryJenis === 'masuk' ? (
                      <>
                        <option value="Baki Bawa Hadapan">Baki Bawa Hadapan</option>
                        <option value="Sumbangan / Derma">Sumbangan / Derma</option>
                        <option value="Jualan / Aktiviti">Jualan / Aktiviti</option>
                        <option value="Lain-lain Terimaan">Lain-lain Terimaan</option>
                      </>
                    ) : (
                      <>
                        <option value="Perbelanjaan Kelas">Perbelanjaan Kelas</option>
                        <option value="Pengeluaran Program">Pengeluaran Program</option>
                        <option value="Alatan / Bahan PdPc">Alatan / Bahan PdPc</option>
                        <option value="Kebajikan Murid">Kebajikan Murid</option>
                        <option value="Lain-lain">Lain-lain</option>
                      </>
                    )}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    No. Resit / Baucar (pilihan)
                  </label>
                  <input
                    type="text"
                    maxLength={60}
                    value={noRujukan}
                    onChange={(e) => setNoRujukan(e.target.value)}
                    placeholder="cth: BV-2027-01"
                    className="w-full h-9 px-3 text-xs rounded-xl border border-slate-200 bg-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  Catatan (pilihan)
                </label>
                <input
                  type="text"
                  maxLength={300}
                  value={catatan}
                  onChange={(e) => setCatatan(e.target.value)}
                  className="w-full h-9 px-3 text-xs rounded-xl border border-slate-200 bg-white"
                />
              </div>

              <div className="flex items-center justify-between gap-2 pt-3 border-t border-slate-100">
                <BackToHomeButton
                  onClick={() => {
                    setShowEntryModal(false);
                    onGoHome();
                  }}
                />
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowEntryModal(false)}
                    className="h-9 px-3 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className={`h-9 px-4 text-xs font-semibold text-white rounded-xl disabled:opacity-60 ${
                      entryJenis === 'masuk'
                        ? 'bg-[#0E5A36] hover:bg-[#0B4429]'
                        : 'bg-rose-700 hover:bg-rose-800'
                    }`}
                  >
                    {saving ? 'Menyimpan...' : 'Simpan Transaksi'}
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
