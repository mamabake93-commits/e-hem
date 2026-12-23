import React from 'react';
import {
  Check,
  Clock,
  Copy,
  FileSpreadsheet,
  Lock,
  LogIn,
  MessageCircle,
  PencilLine,
  Plus,
  Printer,
  ReceiptText,
  Save,
  Search,
  Shirt,
  ShoppingBag,
  Trash2,
  X,
} from 'lucide-react';
import {
  BAJU_ORDER_STATUSES,
  KELAS_LIST,
  SCHOOL_INFO,
  type BajuCatalogItem,
  type BajuCatalogRecord,
  type BajuOrderItem,
  type BajuOrderRecord,
  type BajuOrderStatus,
  type StudentRecord,
} from '../types';
import {
  createBajuOrder,
  deleteBajuOrder,
  saveBajuCatalog,
  updateBajuOrderStatus,
} from '../lib/dataService';
import {
  exportBajuOrdersExcel,
  exportBajuSupplierSummaryExcel,
} from '../lib/exportExcel';
import { formatRm, roundRm } from '../lib/yuranSeedData';
import { formatTarikhPendek, toDateStr } from '../lib/dateUtils';
import { LencanaSekolah } from './OfficialCrests';

interface PembelianBajuViewProps {
  catalog: BajuCatalogRecord | null;
  orders: BajuOrderRecord[];
  students: StudentRecord[];
  lang: 'bm' | 'en';
  canEdit: boolean;
  isAdmin: boolean;
  isSignedIn: boolean;
  standalone?: boolean;
  onRequestLogin: () => void;
  onCatalogSaved: (record: BajuCatalogRecord) => void;
  onOrdersChanged: (orders: BajuOrderRecord[]) => void;
  onToast: (msg: string, tone?: 'success' | 'error') => void;
}

function makeOrderItemId(): string {
  return `it_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
}

function makeCatalogItemId(): string {
  return `bj_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
}

const BAJU_DEADLINE_MS = new Date('2027-01-28T23:59:59+08:00').getTime();
const WHATSAPP_AFIQAH_URL =
  'https://wa.me/60174689769?text=Assalamualaikum%20Cikgu%20Afiqah%2C%20saya%20ingin%20bertanya%20mengenai%20Tempahan%20Baju%20MBPK%20SMK%20Dato%27%20Wan%20Mohd%20Saman.';

function getCountdown(targetMs: number, nowMs: number) {
  const diff = targetMs - nowMs;
  if (diff <= 0) {
    return { closed: true, days: 0, hours: 0, minutes: 0, seconds: 0 };
  }
  const totalSeconds = Math.floor(diff / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return { closed: false, days, hours, minutes, seconds };
}

function makeInvoiceNumber(existingCount: number): string {
  const year = new Date().getFullYear();
  const seq = String(existingCount + 1).padStart(3, '0');
  const tail = String(Math.floor(Math.random() * 90) + 10);
  return `INV-BJ-${year}-${seq}${tail}`;
}

export const PembelianBajuView: React.FC<PembelianBajuViewProps> = ({
  catalog,
  orders,
  students,
  lang,
  canEdit,
  isAdmin,
  isSignedIn,
  standalone = false,
  onRequestLogin,
  onCatalogSaved,
  onOrdersChanged,
  onToast,
}) => {
  const isEn = lang === 'en';
  const catalogItems = React.useMemo(() => catalog?.items || [], [catalog]);

  // Catalog Management Modal
  const [catalogModalOpen, setCatalogModalOpen] = React.useState(false);
  const [draftCatalog, setDraftCatalog] = React.useState<BajuCatalogItem[]>([]);
  const [savingCatalog, setSavingCatalog] = React.useState(false);

  // Invoice Order Form Modal
  const [orderModalOpen, setOrderModalOpen] = React.useState(false);
  const [noInvois, setNoInvois] = React.useState('');
  const [tarikh, setTarikh] = React.useState(() => toDateStr(new Date()));
  const [namaMurid, setNamaMurid] = React.useState('');
  const [kelas, setKelas] = React.useState<string>(KELAS_LIST[0]);
  const [namaWaris, setNamaWaris] = React.useState('');
  const [noTelefon, setNoTelefon] = React.useState('');
  const [catatan, setCatatan] = React.useState('');
  const [orderItems, setOrderItems] = React.useState<BajuOrderItem[]>([]);
  const [savingOrder, setSavingOrder] = React.useState(false);

  // Invoice View / Print Modal
  const [activeInvoice, setActiveInvoice] = React.useState<BajuOrderRecord | null>(null);
  const [supplierPrintOpen, setSupplierPrintOpen] = React.useState(false);

  // Filter / Copy state
  const [search, setSearch] = React.useState('');
  const [copiedLink, setCopiedLink] = React.useState(false);
  const [copiedSupplier, setCopiedSupplier] = React.useState(false);

  // Live countdown to 28/1/2027 23:59:59 MYT
  const [nowMs, setNowMs] = React.useState(() => Date.now());
  React.useEffect(() => {
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  const countdown = React.useMemo(
    () => getCountdown(BAJU_DEADLINE_MS, nowMs),
    [nowMs]
  );
  const isOrderClosed = countdown.closed;

  const studentNames = React.useMemo(
    () => students.filter((s) => s.statusAktif).map((s) => s.nama),
    [students]
  );

  const openCatalogModal = () => {
    setDraftCatalog(
      catalogItems.length > 0
        ? catalogItems.map((c) => ({ ...c }))
        : [
            {
              id: makeCatalogItemId(),
              namaBaju: '',
              saiz: '',
              harga: 0,
              senaraiHarga: '',
              catatan: '',
            },
          ]
    );
    setCatalogModalOpen(true);
  };

  const handleSaveCatalog = async () => {
    setSavingCatalog(true);
    try {
      const cleaned = draftCatalog.filter((it) => it.namaBaju.trim().length > 0);
      const saved = await saveBajuCatalog(cleaned);
      onCatalogSaved(saved);
      setCatalogModalOpen(false);
      onToast(
        isEn
          ? 'Shirt catalog updated.'
          : 'Senarai nama baju, saiz & harga telah dikemas kini.'
      );
    } catch (err) {
      onToast(
        err instanceof Error
          ? err.message
          : isEn
          ? 'Failed to save shirt catalog.'
          : 'Gagal menyimpan senarai baju.',
        'error'
      );
    } finally {
      setSavingCatalog(false);
    }
  };

  const openOrderModal = () => {
    if (isOrderClosed) {
      onToast(
        isEn
          ? 'Shirt ordering is closed (Deadline: 28/1/2027).'
          : 'Tempahan Baju telah ditutup (Tarikh akhir: 28/1/2027).',
        'error'
      );
      return;
    }
    const firstCatalog = catalogItems[0];
    setNoInvois(makeInvoiceNumber(orders.length));
    setTarikh(toDateStr(new Date()));
    setNamaMurid('');
    setKelas(KELAS_LIST[0]);
    setNamaWaris('');
    setNoTelefon('');
    setCatatan('');
    setOrderItems([
      {
        id: makeOrderItemId(),
        jenisBaju: firstCatalog?.namaBaju || '',
        saiz: '',
        kuantiti: 1,
        harga: firstCatalog ? roundRm(firstCatalog.harga) : 0,
        jumlah: firstCatalog ? roundRm(firstCatalog.harga) : 0,
      },
    ]);
    setOrderModalOpen(true);
  };

  const handleOrderItemChange = (
    id: string,
    field: keyof Omit<BajuOrderItem, 'id' | 'jumlah'>,
    value: string | number
  ) => {
    setOrderItems((prev) =>
      prev.map((it) => {
        if (it.id !== id) return it;
        const next: BajuOrderItem = { ...it, [field]: value };
        if (field === 'jenisBaju') {
          const match = catalogItems.find(
            (c) => c.namaBaju.toLowerCase() === String(value).trim().toLowerCase()
          );
          if (match) {
            next.harga = roundRm(match.harga);
          }
        }
        const qty = Math.max(0, Number(next.kuantiti) || 0);
        const price = Math.max(0, Number(next.harga) || 0);
        next.jumlah = roundRm(qty * price);
        return next;
      })
    );
  };

  const handleAddOrderItem = () => {
    setOrderItems((prev) => [
      ...prev,
      {
        id: makeOrderItemId(),
        jenisBaju: '',
        saiz: '',
        kuantiti: 1,
        harga: 0,
        jumlah: 0,
      },
    ]);
  };

  const handleRemoveOrderItem = (id: string) => {
    setOrderItems((prev) => (prev.length > 1 ? prev.filter((it) => it.id !== id) : prev));
  };

  const invoiceTotal = React.useMemo(
    () => roundRm(orderItems.reduce((sum, it) => sum + (Number(it.jumlah) || 0), 0)),
    [orderItems]
  );

  const handleSubmitOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isOrderClosed) {
      onToast(
        isEn
          ? 'Shirt ordering is closed (Deadline: 28/1/2027).'
          : 'Tempahan Baju telah ditutup (Tarikh akhir: 28/1/2027).',
        'error'
      );
      setOrderModalOpen(false);
      return;
    }
    if (!isSignedIn) {
      onRequestLogin();
      return;
    }
    if (namaMurid.trim().length < 2) {
      onToast(isEn ? 'Please enter student name.' : 'Sila masukkan nama murid.', 'error');
      return;
    }
    if (namaWaris.trim().length < 2) {
      onToast(isEn ? 'Please enter parent/guardian name.' : 'Sila masukkan nama waris.', 'error');
      return;
    }
    if (noTelefon.trim().length < 6) {
      onToast(isEn ? 'Please enter a valid phone number.' : 'Sila masukkan nombor telefon yang sah.', 'error');
      return;
    }
    const validItems = orderItems.filter((it) => it.jenisBaju.trim().length > 0);
    if (validItems.length === 0) {
      onToast(
        isEn ? 'Please add at least one shirt type.' : 'Sila isi sekurang-kurangnya satu jenis baju.',
        'error'
      );
      return;
    }

    setSavingOrder(true);
    try {
      const created = await createBajuOrder({
        noInvois,
        tarikh,
        namaMurid,
        kelas,
        namaWaris,
        noTelefon,
        items: validItems,
        catatan,
      });
      onOrdersChanged([created, ...orders]);
      setOrderModalOpen(false);
      setActiveInvoice(created);
      onToast(
        isEn
          ? 'Shirt order saved and invoice generated.'
          : 'Pesanan baju berjaya disimpan dan invois dijana.'
      );
    } catch (err) {
      onToast(
        err instanceof Error
          ? err.message
          : isEn
          ? 'Failed to save order.'
          : 'Gagal menyimpan pesanan baju.',
        'error'
      );
    } finally {
      setSavingOrder(false);
    }
  };

  const handleStatusChange = async (orderId: string, status: BajuOrderStatus) => {
    try {
      await updateBajuOrderStatus(orderId, status);
      onOrdersChanged(orders.map((o) => (o.id === orderId ? { ...o, status } : o)));
      onToast(isEn ? 'Order status updated.' : 'Status pesanan dikemas kini.');
    } catch (err) {
      onToast(
        err instanceof Error ? err.message : 'Gagal mengemas kini status.',
        'error'
      );
    }
  };

  const handleDeleteOrder = async (orderId: string) => {
    if (!isAdmin) {
      onToast(
        isEn
          ? 'Only the Owner can delete order records.'
          : 'Hanya Owner sahaja dibenarkan memadam rekod pesanan.',
        'error'
      );
      return;
    }
    try {
      await deleteBajuOrder(orderId);
      onOrdersChanged(orders.filter((o) => o.id !== orderId));
      if (activeInvoice?.id === orderId) setActiveInvoice(null);
      onToast(isEn ? 'Order deleted.' : 'Rekod pesanan telah dipadam.');
    } catch (err) {
      onToast(
        err instanceof Error ? err.message : 'Gagal memadam rekod pesanan.',
        'error'
      );
    }
  };

  const handleCopyWarisLink = async () => {
    const url = `${window.location.origin}${window.location.pathname}?mod=pembelian-baju`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2500);
      onToast(
        isEn
          ? 'Parent-only link copied! Parents can only access Shirt Purchase.'
          : 'Pautan khas Waris disalin! Waris hanya boleh mengakses halaman Pembelian Baju ini sahaja.'
      );
    } catch {
      onToast(url);
    }
  };

  const q = search.trim().toLowerCase();
  const filteredOrders = React.useMemo(() => {
    if (!q) return orders;
    return orders.filter(
      (o) =>
        o.namaMurid.toLowerCase().includes(q) ||
        o.namaWaris.toLowerCase().includes(q) ||
        o.noTelefon.toLowerCase().includes(q) ||
        o.kelas.toLowerCase().includes(q) ||
        o.noInvois.toLowerCase().includes(q) ||
        o.items.some((it) => it.jenisBaju.toLowerCase().includes(q))
    );
  }, [orders, q]);

  const summary = React.useMemo(() => {
    const byShirt = new Map<
      string,
      { jenisBaju: string; saiz: string; harga: number; kuantiti: number; jumlah: number }
    >();
    let totalPieces = 0;
    let totalAmount = 0;
    let totalPaid = 0;

    for (const o of orders) {
      totalAmount = roundRm(totalAmount + (Number(o.jumlahBayaran) || 0));
      if (o.status === 'Sudah Bayar' || o.status === 'Diserahkan') {
        totalPaid = roundRm(totalPaid + (Number(o.jumlahBayaran) || 0));
      }
      for (const it of o.items) {
        const jenisBaju = it.jenisBaju.trim();
        const saiz = (it.saiz || '-').trim();
        const harga = roundRm(Number(it.harga) || 0);
        const qty = Number(it.kuantiti) || 0;
        const lineTotal = roundRm(Number(it.jumlah) || qty * harga);
        totalPieces += qty;

        const key = `${jenisBaju.toLowerCase()}||${saiz.toLowerCase()}||${harga.toFixed(2)}`;
        const existing = byShirt.get(key);
        if (existing) {
          existing.kuantiti += qty;
          existing.jumlah = roundRm(existing.jumlah + lineTotal);
        } else {
          byShirt.set(key, {
            jenisBaju,
            saiz,
            harga,
            kuantiti: qty,
            jumlah: lineTotal,
          });
        }
      }
    }

    const breakdown = Array.from(byShirt.values()).sort(
      (a, b) =>
        a.jenisBaju.localeCompare(b.jenisBaju, 'ms') ||
        a.saiz.localeCompare(b.saiz, 'ms') ||
        a.harga - b.harga
    );

    const byType = new Map<
      string,
      {
        jenisBaju: string;
        totalKuantiti: number;
        totalJumlah: number;
        rows: { jenisBaju: string; saiz: string; harga: number; kuantiti: number; jumlah: number }[];
      }
    >();
    for (const row of breakdown) {
      const k = row.jenisBaju.toLowerCase();
      const grp = byType.get(k);
      if (grp) {
        grp.totalKuantiti += row.kuantiti;
        grp.totalJumlah = roundRm(grp.totalJumlah + row.jumlah);
        grp.rows.push(row);
      } else {
        byType.set(k, {
          jenisBaju: row.jenisBaju,
          totalKuantiti: row.kuantiti,
          totalJumlah: row.jumlah,
          rows: [row],
        });
      }
    }

    return {
      orderCount: orders.length,
      totalPieces,
      totalAmount,
      totalPaid,
      breakdown,
      groupedByType: Array.from(byType.values()),
    };
  }, [orders]);

  const handleCopySupplierSummary = async () => {
    const today = formatTarikhPendek(toDateStr(new Date()));
    const lines: string[] = [
      `RUMUSAN TEMPAHAN BAJU PPKI`,
      `${SCHOOL_INFO.nama}`,
      `Tarikh: ${today}`,
      `------------------------`,
    ];
    for (const grp of summary.groupedByType) {
      lines.push(`\n*${grp.jenisBaju}*`);
      for (const r of grp.rows) {
        lines.push(
          `• Saiz ${r.saiz} | RM ${formatRm(r.harga)}/helai | ${r.kuantiti} helai = RM ${formatRm(r.jumlah)}`
        );
      }
      lines.push(
        `  Subtotal: ${grp.totalKuantiti} helai (RM ${formatRm(grp.totalJumlah)})`
      );
    }
    lines.push(`\n------------------------`);
    lines.push(`JUMLAH PEMBELI: ${summary.orderCount} murid`);
    lines.push(`JUMLAH HELAI: ${summary.totalPieces} helai`);
    lines.push(`JUMLAH HARGA: RM ${formatRm(summary.totalAmount)}`);

    const text = lines.join('\n');
    try {
      await navigator.clipboard.writeText(text);
      setCopiedSupplier(true);
      setTimeout(() => setCopiedSupplier(false), 2500);
      onToast(
        isEn
          ? 'Supplier summary copied! Ready to paste in WhatsApp.'
          : 'Rumusan pengedar disalin! Sedia ditampal terus ke WhatsApp.'
      );
    } catch {
      onToast(text);
    }
  };

  const statusBadgeClass = (st: BajuOrderStatus) => {
    if (st === 'Sudah Bayar') return 'bg-emerald-50 text-emerald-800 border-emerald-200';
    if (st === 'Diserahkan') return 'bg-blue-50 text-blue-800 border-blue-200';
    return 'bg-amber-50 text-amber-800 border-amber-200';
  };

  if (standalone && isOrderClosed) {
    return (
      <div className="min-h-[70vh] flex items-center justify-center p-4">
        <div className="w-full max-w-md bg-white rounded-3xl border border-pink-200 shadow-lg overflow-hidden text-center">
          <div className="h-1.5 w-full grid grid-cols-3">
            <div className="bg-[#0E5A36]" />
            <div className="bg-[#FACC15]" />
            <div className="bg-[#C81E1E]" />
          </div>
          <div className="p-7 sm:p-8 space-y-4">
            <div className="flex justify-center">
              <LencanaSekolah size={56} />
            </div>
            <div>
              <div className="text-xs font-bold text-slate-900">{SCHOOL_INFO.nama}</div>
              <div className="text-[11px] font-semibold text-pink-800">{SCHOOL_INFO.program}</div>
            </div>
            <div className="mx-auto w-14 h-14 rounded-2xl bg-red-50 border border-red-200 flex items-center justify-center">
              <Lock className="w-7 h-7 text-red-700" />
            </div>
            <div className="space-y-1.5">
              <div className="text-xs font-bold text-pink-900">
                Tempahan Baju MBPK SMK Dato&apos; Wan Mohd Saman
              </div>
              <h1 className="text-xl font-bold text-slate-900">
                Tempahan Baju telah ditutup.
              </h1>
              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                {isEn
                  ? 'The shirt ordering deadline was 28/1/2027. This link is no longer active.'
                  : 'Tarikh akhir tempahan baju ialah pada 28/1/2027. Pautan ini tidak lagi berfungsi untuk menghantar tempahan baharu.'}
              </p>
            </div>
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/80 px-3.5 py-2.5 text-xs text-emerald-950 leading-relaxed">
              <strong>Nota:</strong> Sebarang pertanyaan boleh berhubung dengan{' '}
              <strong>Cikgu Afiqah</strong> di talian{' '}
              <a
                href={WHATSAPP_AFIQAH_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-bold text-emerald-700 hover:text-emerald-900 underline underline-offset-2 whitespace-nowrap"
              >
                <MessageCircle className="w-3.5 h-3.5 shrink-0" />
                0174689769
              </a>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Standalone Waris Official Header Banner (no navigation links at all) */}
      {standalone && (
        <div className="no-print bg-white rounded-2xl border border-pink-200/80 shadow-xs overflow-hidden">
          <div className="h-1.5 w-full grid grid-cols-3">
            <div className="bg-[#0E5A36]" />
            <div className="bg-[#FACC15]" />
            <div className="bg-[#C81E1E]" />
          </div>
          <div className="px-4 py-3 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <LencanaSekolah size={42} />
              <div className="min-w-0">
                <div className="text-xs sm:text-sm font-bold text-slate-900 truncate">
                  {SCHOOL_INFO.nama}
                </div>
                <div className="text-[11px] font-semibold text-pink-800 truncate">
                  {SCHOOL_INFO.program}
                </div>
              </div>
            </div>
            {!isSignedIn && (
              <button
                type="button"
                onClick={onRequestLogin}
                className="inline-flex items-center gap-1.5 h-8 px-3 text-xs font-bold text-white bg-[#BE185D] hover:bg-[#9D174D] rounded-xl shadow-xs whitespace-nowrap shrink-0"
              >
                <LogIn className="w-3.5 h-3.5 shrink-0" />
                {isEn ? 'Sign In' : 'Log Masuk'}
              </button>
            )}
          </div>
        </div>
      )}

      {/* Clean Large Title Only — NO Back-to-Menu Button! */}
      <div className="no-print space-y-2.5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h1 className="text-xl sm:text-2xl font-bold text-pink-950 tracking-tight">
            Tempahan Baju MBPK SMK Dato&apos; Wan Mohd Saman
          </h1>

        {!standalone && canEdit && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void handleCopyWarisLink()}
              className="inline-flex items-center gap-1.5 h-9 px-3 text-xs font-semibold text-pink-900 bg-white hover:bg-pink-50 border border-pink-200 rounded-xl shadow-xs transition-colors whitespace-nowrap shrink-0"
            >
              {copiedLink ? (
                <Check className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
              ) : (
                <Copy className="w-3.5 h-3.5 text-pink-700 shrink-0" />
              )}
              {copiedLink
                ? isEn
                  ? 'Link Copied'
                  : 'Pautan Disalin'
                : isEn
                ? 'Copy Parent Link'
                : 'Salin Pautan Waris'}
            </button>

            <button
              type="button"
              onClick={openCatalogModal}
              className="inline-flex items-center gap-1.5 h-9 px-3 text-xs font-semibold text-white bg-[#9D174D] hover:bg-[#831843] rounded-xl shadow-xs transition-colors whitespace-nowrap shrink-0"
            >
              <PencilLine className="w-3.5 h-3.5 shrink-0" />
              {isEn ? 'Manage Shirts' : 'Urus Senarai Baju'}
            </button>
          </div>
        )}
        </div>

        {/* Nota Hubungi Cikgu Afiqah melalui WhatsApp */}
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/80 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-emerald-950">
          <p className="leading-relaxed">
            <strong>Nota :</strong> Sebarang pertanyaan boleh berhubung dengan{' '}
            <strong>Cikgu Afiqah</strong> di talian{' '}
            <a
              href={WHATSAPP_AFIQAH_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="font-bold font-mono text-emerald-800 hover:text-emerald-950 underline underline-offset-2 whitespace-nowrap"
            >
              0174689769
            </a>
          </p>
          <a
            href={WHATSAPP_AFIQAH_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-[#16A34A] hover:bg-[#15803D] text-white font-bold text-xs shadow-xs transition-colors whitespace-nowrap shrink-0"
          >
            <MessageCircle className="w-3.5 h-3.5 shrink-0" />
            WhatsApp Cikgu Afiqah
          </a>
        </div>
      </div>

      {/* Countdown / Closed Banner — Tarikh Akhir: 28/1/2027 */}
      {isOrderClosed ? (
        <section className="no-print rounded-2xl border border-red-200 bg-red-50/90 px-4 py-3.5 shadow-xs flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-red-600 text-white flex items-center justify-center shrink-0">
              <Lock className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="text-sm font-bold text-red-950">
                Tempahan Baju telah ditutup.
              </div>
              <div className="text-xs text-red-800">
                {isEn
                  ? 'Deadline passed: 28/1/2027 (11:59 PM). Parent link is disabled.'
                  : 'Tarikh akhir tempahan ialah pada 28/1/2027 (11:59 malam). Pautan waris tidak lagi berfungsi.'}
              </div>
            </div>
          </div>
        </section>
      ) : (
        <section
          aria-label={isEn ? 'Order Deadline Countdown' : 'Kiraan Detik Tarikh Akhir Tempahan'}
          className="no-print rounded-2xl border border-pink-200 bg-gradient-to-r from-[#9D174D] via-[#BE185D] to-[#DB2777] text-white px-4 py-3.5 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-white/20 backdrop-blur-xs flex items-center justify-center shrink-0">
              <Clock className="w-5 h-5 text-white" />
            </div>
            <div className="min-w-0">
              <div className="text-xs sm:text-sm font-bold tracking-tight">
                {isEn
                  ? 'Shirt Order Deadline: 28/1/2027'
                  : 'Tarikh Akhir Tempahan Baju: 28/1/2027'}
              </div>
              <div className="text-[11px] text-pink-100">
                {isEn
                  ? 'Closes at 11:59 PM (Malaysia Time)'
                  : 'Ditutup pada jam 11:59 malam · Pautan akan ditutup selepas tarikh ini'}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-4 gap-1.5 sm:gap-2 shrink-0">
            {[
              { value: countdown.days, label: isEn ? 'Days' : 'Hari' },
              { value: countdown.hours, label: isEn ? 'Hrs' : 'Jam' },
              { value: countdown.minutes, label: isEn ? 'Min' : 'Minit' },
              { value: countdown.seconds, label: isEn ? 'Sec' : 'Saat' },
            ].map((unit) => (
              <div
                key={unit.label}
                className="min-w-[54px] sm:min-w-[60px] rounded-xl bg-white/18 border border-white/25 px-2 py-1.5 text-center backdrop-blur-xs"
              >
                <div className="text-base sm:text-lg font-extrabold font-mono tabular-nums leading-none">
                  {String(unit.value).padStart(2, '0')}
                </div>
                <div className="text-[9.5px] sm:text-[10px] font-semibold text-pink-100 mt-1 uppercase tracking-wide">
                  {unit.label}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* 1. Paparan Nama Baju, Saiz, Senarai Harga & Catatan */}
      <section className="no-print bg-white rounded-2xl border border-pink-200/80 shadow-xs overflow-hidden">
        <div className="px-4 py-3 bg-gradient-to-r from-[#9D174D] to-[#DB2777] text-white flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Shirt className="w-4.5 h-4.5 shrink-0" />
            <h2 className="text-sm font-bold tracking-tight">
              {isEn ? 'Shirt List, Sizes, Price List & Notes' : 'Senarai Baju, Saiz, Harga & Catatan'}
            </h2>
          </div>
          {!standalone && canEdit && (
            <button
              type="button"
              onClick={openCatalogModal}
              className="text-[11px] font-semibold bg-white/20 hover:bg-white/30 px-2.5 py-1 rounded-lg transition-colors whitespace-nowrap"
            >
              {isEn ? 'Edit' : 'Kemaskini'}
            </button>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[520px] border-collapse text-xs">
            <thead>
              <tr className="bg-pink-50 text-pink-950 border-b border-pink-200">
                <th className="py-2.5 px-3 text-center font-bold w-12">{isEn ? 'No.' : 'Bil'}</th>
                <th className="py-2.5 px-3 text-left font-bold">{isEn ? 'Shirt Name' : 'Nama Baju'}</th>
                <th className="py-2.5 px-3 text-left font-bold w-40">{isEn ? 'Sizes' : 'Saiz'}</th>
                <th className="py-2.5 px-3 text-left font-bold w-44">{isEn ? 'Price List (RM)' : 'Senarai Harga (RM)'}</th>
                <th className="py-2.5 px-3 text-left font-bold">{isEn ? 'Notes' : 'Catatan'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-pink-100">
              {catalogItems.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 px-4 text-center text-slate-500">
                    {canEdit && !standalone ? (
                      <span>
                        {isEn
                          ? 'No shirts listed yet. Click '
                          : 'Tiada senarai baju direkodkan lagi. Klik '}
                        <button
                          type="button"
                          onClick={openCatalogModal}
                          className="font-bold text-pink-700 hover:underline"
                        >
                          {isEn ? 'Manage Shirts' : 'Urus Senarai Baju'}
                        </button>
                        {isEn ? ' to add shirt details.' : ' untuk menambah nama baju, saiz dan harga.'}
                      </span>
                    ) : isEn ? (
                      'Shirt catalog has not been published yet.'
                    ) : (
                      'Senarai baju belum dikemas kini oleh pihak sekolah.'
                    )}
                  </td>
                </tr>
              ) : (
                catalogItems.map((item, idx) => (
                  <tr key={item.id} className="hover:bg-pink-50/40">
                    <td className="py-2.5 px-3 text-center font-mono tabular-nums text-slate-500">
                      {idx + 1}
                    </td>
                    <td className="py-2.5 px-3 font-semibold text-slate-900">{item.namaBaju}</td>
                    <td className="py-2.5 px-3 text-slate-700">{item.saiz || '-'}</td>
                    <td className="py-2.5 px-3 font-mono font-semibold text-pink-900 tabular-nums whitespace-pre-line">
                      {item.senaraiHarga?.trim()
                        ? item.senaraiHarga
                        : `RM ${formatRm(item.harga)}`}
                    </td>
                    <td className="py-2.5 px-3 text-slate-600">{item.catatan || '-'}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* 2. Prominent Button: Pembelian Baju */}
      <div className="no-print flex justify-center py-1">
        <button
          type="button"
          disabled={isOrderClosed}
          onClick={openOrderModal}
          className={`inline-flex items-center justify-center gap-2.5 h-12 px-7 text-sm sm:text-base font-bold rounded-2xl transition-all ${
            isOrderClosed
              ? 'bg-slate-200 text-slate-500 cursor-not-allowed border border-slate-300'
              : 'text-white bg-gradient-to-r from-[#BE185D] to-[#DB2777] hover:from-[#9D174D] hover:to-[#BE185D] shadow-md hover:shadow-lg active:scale-[0.99]'
          }`}
        >
          {isOrderClosed ? (
            <Lock className="w-5 h-5 shrink-0" />
          ) : (
            <ShoppingBag className="w-5 h-5 shrink-0" />
          )}
          {isOrderClosed
            ? 'Tempahan Baju telah ditutup.'
            : isEn
            ? 'Purchase Shirt'
            : 'Pembelian Baju'}
        </button>
      </div>

      {/* 3. Senarai Nama Murid (Rekod Pesanan) */}
      <section className="no-print bg-white rounded-2xl border border-pink-200/80 shadow-xs overflow-hidden">
        <div className="px-4 py-3 border-b border-pink-100 bg-pink-50/50 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2">
            <ReceiptText className="w-4.5 h-4.5 text-pink-700 shrink-0" />
            <h2 className="text-sm font-bold text-pink-950">
              {isEn ? 'Student Order List' : 'Senarai Nama Murid'}
            </h2>
            <span className="text-xs font-mono font-bold text-pink-700 bg-pink-100 px-2 py-0.5 rounded-lg">
              {orders.length}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-[180px]">
              <Search className="w-3.5 h-3.5 text-pink-500 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={isEn ? 'Search student / invoice...' : 'Cari murid / invois...'}
                className="w-full h-8 pl-8 pr-7 text-xs bg-white border border-pink-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-pink-400/40"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                  aria-label="Kosongkan carian"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {!standalone && canEdit && orders.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  exportBajuOrdersExcel(orders, isAdmin);
                  onToast(
                    isEn ? 'Excel file downloaded.' : 'Fail Excel Senarai Pembelian Baju dimuat turun.'
                  );
                }}
                className="inline-flex items-center gap-1.5 h-8 px-3 text-xs font-semibold text-emerald-900 bg-white hover:bg-emerald-50 border border-emerald-200 rounded-lg transition-colors whitespace-nowrap"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                Excel
              </button>
            )}
          </div>
        </div>

        {!isSignedIn ? (
          <div className="p-6 text-center space-y-2.5">
            <p className="text-xs text-slate-600">
              {isEn
                ? 'Sign in with Google to submit a shirt order and view the student order list.'
                : 'Log masuk Google untuk menghantar borang pesanan baju dan melihat senarai tempahan.'}
            </p>
            <button
              type="button"
              onClick={onRequestLogin}
              className="inline-flex items-center gap-1.5 h-9 px-4 text-xs font-bold text-white bg-[#BE185D] hover:bg-[#9D174D] rounded-xl shadow-xs"
            >
              <LogIn className="w-3.5 h-3.5 shrink-0" />
              {isEn ? 'Sign In with Google' : 'Log Masuk Google'}
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[740px] border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 text-slate-700 border-b border-slate-200">
                  <th className="py-2 px-2.5 text-center font-bold w-10">{isEn ? 'No.' : 'Bil'}</th>
                  <th className="py-2 px-2.5 text-left font-bold w-32">{isEn ? 'Invoice / Date' : 'No. Invois / Tarikh'}</th>
                  <th className="py-2 px-2.5 text-left font-bold">{isEn ? 'Student Name' : 'Nama Murid'}</th>
                  <th className="py-2 px-2.5 text-left font-bold">{isEn ? 'Parent / Phone' : 'Waris / No. Tel'}</th>
                  <th className="py-2 px-2.5 text-left font-bold">{isEn ? 'Items Purchased' : 'Butiran Baju'}</th>
                  <th className="py-2 px-2.5 text-right font-bold w-24">{isEn ? 'Total (RM)' : 'Jumlah (RM)'}</th>
                  <th className="py-2 px-2.5 text-center font-bold w-30">{isEn ? 'Status' : 'Status'}</th>
                  <th className="py-2 px-2.5 text-center font-bold w-24">{isEn ? 'Actions' : 'Tindakan'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredOrders.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-8 text-center text-slate-500">
                      {isEn
                        ? 'No shirt purchase records yet.'
                        : 'Belum ada rekod pembelian baju.'}
                    </td>
                  </tr>
                ) : (
                  filteredOrders.map((order, idx) => (
                    <tr key={order.id} className="hover:bg-pink-50/30 align-top">
                      <td className="py-2.5 px-2.5 text-center font-mono tabular-nums text-slate-500">
                        {idx + 1}
                      </td>
                      <td className="py-2.5 px-2.5">
                        <div className="font-mono font-bold text-pink-900">{order.noInvois}</div>
                        <div className="text-[11px] font-mono text-slate-500">
                          {formatTarikhPendek(order.tarikh)}
                        </div>
                      </td>
                      <td className="py-2.5 px-2.5">
                        <div className="font-bold text-slate-900">{order.namaMurid}</div>
                        <div className="text-[11px] text-slate-500">{order.kelas}</div>
                      </td>
                      <td className="py-2.5 px-2.5">
                        <div className="font-medium text-slate-800">{order.namaWaris}</div>
                        <div className="text-[11px] font-mono text-slate-500">{order.noTelefon}</div>
                      </td>
                      <td className="py-2.5 px-2.5 space-y-0.5">
                        {order.items.map((it) => (
                          <div key={it.id} className="text-[11px] text-slate-700">
                            <span className="font-semibold text-slate-900">{it.jenisBaju}</span>
                            {it.saiz ? ` (${it.saiz})` : ''} × {it.kuantiti}{' '}
                            <span className="font-mono text-slate-500">
                              @ RM{formatRm(it.harga)}
                            </span>
                          </div>
                        ))}
                      </td>
                      <td className="py-2.5 px-2.5 text-right font-mono font-bold tabular-nums text-slate-900">
                        RM {formatRm(order.jumlahBayaran)}
                      </td>
                      <td className="py-2.5 px-2.5 text-center">
                        {!standalone && canEdit ? (
                          <select
                            value={order.status}
                            onChange={(e) =>
                              void handleStatusChange(order.id, e.target.value as BajuOrderStatus)
                            }
                            className={`text-[11px] font-semibold px-2 py-1 rounded-lg border focus:outline-none ${statusBadgeClass(
                              order.status
                            )}`}
                          >
                            {BAJU_ORDER_STATUSES.map((st) => (
                              <option key={st} value={st}>
                                {st}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <span
                            className={`inline-flex px-2 py-0.5 rounded-lg border text-[11px] font-semibold whitespace-nowrap ${statusBadgeClass(
                              order.status
                            )}`}
                          >
                            {order.status}
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-2.5 text-center">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setActiveInvoice(order)}
                            className="p-1.5 text-pink-700 hover:bg-pink-100 rounded-lg transition-colors"
                            title={isEn ? 'View / Print Invoice' : 'Lihat / Cetak Invois'}
                          >
                            <Printer className="w-3.5 h-3.5" />
                          </button>
                          {!standalone && isAdmin && (
                            <button
                              type="button"
                              onClick={() => void handleDeleteOrder(order.id)}
                              className="p-1.5 text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                              title={isEn ? 'Delete' : 'Padam'}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* 4. Rumusan Pembelian — Owner Sahaja (Untuk dihantar kepada Pengedar Baju) */}
      {isAdmin && (
        <section className="no-print bg-white rounded-2xl border border-pink-200/80 shadow-xs p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-center gap-2 min-w-0">
              <h2 className="text-sm font-bold text-pink-950">
                {isEn ? 'Purchase Summary' : 'Rumusan Pembelian'}
              </h2>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-pink-100 text-pink-900 text-[10px] font-bold whitespace-nowrap">
                <Lock className="w-3 h-3 shrink-0" />
                {isEn ? 'Owner Only' : 'Owner Sahaja'}
              </span>
            </div>

            {summary.breakdown.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => void handleCopySupplierSummary()}
                  className="inline-flex items-center gap-1.5 h-8 px-3 text-xs font-semibold text-pink-900 bg-pink-50 hover:bg-pink-100 border border-pink-200 rounded-lg transition-colors whitespace-nowrap"
                >
                  {copiedSupplier ? (
                    <Check className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                  ) : (
                    <Copy className="w-3.5 h-3.5 text-pink-700 shrink-0" />
                  )}
                  {copiedSupplier
                    ? isEn
                      ? 'Copied'
                      : 'Disalin'
                    : isEn
                    ? 'Copy for Supplier'
                    : 'Salin untuk Pengedar'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    exportBajuSupplierSummaryExcel(orders);
                    onToast(
                      isEn
                        ? 'Supplier summary Excel downloaded.'
                        : 'Fail Excel Rumusan Pengedar dimuat turun.'
                    );
                  }}
                  className="inline-flex items-center gap-1.5 h-8 px-3 text-xs font-semibold text-emerald-900 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg transition-colors whitespace-nowrap"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                  {isEn ? 'Supplier Excel' : 'Excel Pengedar'}
                </button>
                <button
                  type="button"
                  onClick={() => setSupplierPrintOpen(true)}
                  className="inline-flex items-center gap-1.5 h-8 px-3 text-xs font-bold text-white bg-[#9D174D] hover:bg-[#831843] rounded-lg transition-colors whitespace-nowrap"
                >
                  <Printer className="w-3.5 h-3.5 shrink-0" />
                  {isEn ? 'Print Summary' : 'Cetak Rumusan'}
                </button>
              </div>
            )}
          </div>

          <div className="grid grid-cols-3 gap-2.5 sm:gap-3">
            <div className="rounded-xl bg-pink-50/70 border border-pink-200/70 px-3 py-2.5">
              <div className="text-[11px] font-semibold text-pink-800 truncate">
                {isEn ? 'Total Orders' : 'Jumlah Pembeli'}
              </div>
              <div className="text-lg sm:text-xl font-bold font-mono tabular-nums text-pink-950">
                {summary.orderCount}
              </div>
            </div>
            <div className="rounded-xl bg-fuchsia-50/70 border border-fuchsia-200/70 px-3 py-2.5">
              <div className="text-[11px] font-semibold text-fuchsia-800 truncate">
                {isEn ? 'Total Pieces' : 'Jumlah Helai'}
              </div>
              <div className="text-lg sm:text-xl font-bold font-mono tabular-nums text-fuchsia-950">
                {summary.totalPieces}
              </div>
            </div>
            <div className="rounded-xl bg-emerald-50/70 border border-emerald-200/70 px-3 py-2.5">
              <div className="text-[11px] font-semibold text-emerald-800 truncate">
                {isEn ? 'Total Amount' : 'Jumlah (RM)'}
              </div>
              <div className="text-base sm:text-xl font-bold font-mono tabular-nums text-emerald-950">
                RM {formatRm(summary.totalAmount)}
              </div>
            </div>
          </div>

          {summary.breakdown.length > 0 ? (
            <div className="overflow-x-auto border border-pink-100 rounded-xl">
              <table className="w-full min-w-[540px] border-collapse text-xs">
                <thead>
                  <tr className="bg-pink-50 text-pink-950 border-b border-pink-100">
                    <th className="py-2 px-3 text-center font-bold w-10">{isEn ? 'No.' : 'Bil'}</th>
                    <th className="py-2 px-3 text-left font-bold">{isEn ? 'Shirt Type' : 'Jenis Baju'}</th>
                    <th className="py-2 px-3 text-center font-bold w-20">{isEn ? 'Size' : 'Saiz'}</th>
                    <th className="py-2 px-3 text-right font-bold w-28">{isEn ? 'Unit Price (RM)' : 'Harga Seunit (RM)'}</th>
                    <th className="py-2 px-3 text-center font-bold w-24">{isEn ? 'Quantity' : 'Kuantiti'}</th>
                    <th className="py-2 px-3 text-right font-bold w-32">{isEn ? 'Total (RM)' : 'Jumlah Harga (RM)'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-pink-100">
                  {summary.breakdown.map((row, idx) => (
                    <tr key={`${row.jenisBaju}_${row.saiz}_${row.harga.toFixed(2)}`}>
                      <td className="py-2 px-3 text-center font-mono text-slate-500">{idx + 1}</td>
                      <td className="py-2 px-3 font-semibold text-slate-900">{row.jenisBaju}</td>
                      <td className="py-2 px-3 text-center font-medium text-slate-700">{row.saiz}</td>
                      <td className="py-2 px-3 text-right font-mono text-slate-700 tabular-nums">
                        RM {formatRm(row.harga)}
                      </td>
                      <td className="py-2 px-3 text-center font-mono font-bold text-pink-900 tabular-nums">
                        {row.kuantiti}
                      </td>
                      <td className="py-2 px-3 text-right font-mono font-bold text-slate-900 tabular-nums">
                        RM {formatRm(row.jumlah)}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="bg-pink-50/90 border-t-2 border-pink-200 font-bold text-pink-950">
                    <td colSpan={4} className="py-2.5 px-3 text-right uppercase">
                      {isEn ? 'Grand Total' : 'Jumlah Keseluruhan'}
                    </td>
                    <td className="py-2.5 px-3 text-center font-mono tabular-nums">
                      {summary.totalPieces}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                      RM {formatRm(summary.totalAmount)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          ) : (
            <div className="rounded-xl border border-dashed border-pink-200 bg-pink-50/30 py-6 text-center text-xs text-slate-500">
              {isEn
                ? 'No purchase data to summarize yet.'
                : 'Belum ada rekod pembelian untuk dirumus kepada pengedar.'}
            </div>
          )}
        </section>
      )}

      {/* Autocomplete datalists */}
      <datalist id="baju-student-list">
        {studentNames.map((n) => (
          <option key={n} value={n} />
        ))}
      </datalist>
      <datalist id="baju-catalog-names">
        {catalogItems.map((c) => (
          <option key={c.id} value={c.namaBaju} />
        ))}
      </datalist>

      {/* MODAL 1: Borang Pembelian Baju (Format Invois) */}
      {orderModalOpen && (
        <div className="no-print fixed inset-0 z-50 bg-black/50 backdrop-blur-xs p-3 sm:p-5 overflow-y-auto flex items-start justify-center">
          <form
            onSubmit={(e) => void handleSubmitOrder(e)}
            className="w-full max-w-2xl bg-white rounded-2xl shadow-2xl border border-pink-200 overflow-hidden my-auto"
          >
            <div className="h-1.5 w-full grid grid-cols-3">
              <div className="bg-[#0E5A36]" />
              <div className="bg-[#FACC15]" />
              <div className="bg-[#C81E1E]" />
            </div>

            {/* Invoice Header */}
            <div className="px-4 sm:px-6 py-4 border-b border-slate-200 flex items-start justify-between gap-3 bg-slate-50/70">
              <div className="flex items-center gap-3 min-w-0">
                <LencanaSekolah size={46} />
                <div className="min-w-0">
                  <div className="text-xs sm:text-sm font-bold text-slate-900 leading-tight">
                    {SCHOOL_INFO.nama}
                  </div>
                  <div className="text-[11px] text-slate-600 leading-tight">
                    {SCHOOL_INFO.program}
                  </div>
                  <div className="text-xs font-extrabold text-[#9D174D] mt-1 tracking-wide uppercase">
                    {isEn ? 'SHIRT PURCHASE INVOICE' : 'INVOIS PEMBELIAN BAJU'}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setOrderModalOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-black/5 shrink-0"
                aria-label="Tutup borang"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 sm:p-6 space-y-4">
              {!isSignedIn && (
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-950">
                  <span>
                    {isEn
                      ? 'Please sign in with Google before saving this invoice.'
                      : 'Sila log masuk Google terlebih dahulu sebelum menyimpan pesanan.'}
                  </span>
                  <button
                    type="button"
                    onClick={onRequestLogin}
                    className="inline-flex items-center gap-1.5 h-8 px-3 font-bold text-white bg-[#BE185D] hover:bg-[#9D174D] rounded-lg"
                  >
                    <LogIn className="w-3.5 h-3.5" />
                    {isEn ? 'Sign In' : 'Log Masuk'}
                  </button>
                </div>
              )}

              {/* Invoice Metadata */}
              <div className="grid grid-cols-2 gap-3 text-xs bg-pink-50/50 border border-pink-100 rounded-xl p-3">
                <div>
                  <label className="block text-[10px] font-bold text-pink-900 uppercase">
                    {isEn ? 'Invoice No.' : 'No. Invois'}
                  </label>
                  <div className="font-mono font-bold text-slate-900 mt-0.5">{noInvois}</div>
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-pink-900 uppercase">
                    {isEn ? 'Date' : 'Tarikh'}
                  </label>
                  <input
                    type="date"
                    required
                    value={tarikh}
                    onChange={(e) => setTarikh(e.target.value)}
                    className="w-full mt-0.5 h-8 px-2 text-xs font-mono bg-white border border-pink-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-pink-400/50"
                  />
                </div>
              </div>

              {/* Student & Guardian Info */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    {isEn ? 'Student Name *' : 'Nama Murid *'}
                  </label>
                  <input
                    type="text"
                    required
                    list="baju-student-list"
                    value={namaMurid}
                    onChange={(e) => setNamaMurid(e.target.value)}
                    placeholder={isEn ? 'Full student name' : 'Nama penuh murid'}
                    className="w-full h-9 px-3 bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-pink-400/50"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    {isEn ? 'Class *' : 'Kelas *'}
                  </label>
                  <select
                    value={kelas}
                    onChange={(e) => setKelas(e.target.value)}
                    className="w-full h-9 px-3 bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-pink-400/50"
                  >
                    {KELAS_LIST.map((k) => (
                      <option key={k} value={k}>
                        {k}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    {isEn ? 'Parent / Guardian Name *' : 'Nama Waris *'}
                  </label>
                  <input
                    type="text"
                    required
                    value={namaWaris}
                    onChange={(e) => setNamaWaris(e.target.value)}
                    placeholder={isEn ? 'Parent / guardian name' : 'Nama penuh waris'}
                    className="w-full h-9 px-3 bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-pink-400/50"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    {isEn ? 'Phone Number *' : 'No. Telefon *'}
                  </label>
                  <input
                    type="tel"
                    required
                    value={noTelefon}
                    onChange={(e) => setNoTelefon(e.target.value)}
                    placeholder="01X-XXXXXXX"
                    className="w-full h-9 px-3 font-mono bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-pink-400/50"
                  />
                </div>
              </div>

              {/* Invoice Line Items */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="text-xs font-bold text-slate-900 uppercase tracking-wide">
                    {isEn ? 'Shirt Order Details' : 'Butiran Pembelian Baju'}
                  </div>
                  <button
                    type="button"
                    onClick={handleAddOrderItem}
                    className="inline-flex items-center gap-1 h-7 px-2.5 text-[11px] font-bold text-[#9D174D] bg-pink-50 hover:bg-pink-100 border border-pink-200 rounded-lg"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    {isEn ? 'Add Shirt Type' : 'Tambah Jenis Baju'}
                  </button>
                </div>

                <div className="overflow-x-auto border border-slate-200 rounded-xl">
                  <table className="w-full min-w-[500px] border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-100 text-slate-700 border-b border-slate-200">
                        <th className="py-2 px-2 text-left font-bold">{isEn ? 'Shirt Type' : 'Jenis Baju'}</th>
                        <th className="py-2 px-2 text-center font-bold w-20">{isEn ? 'Size' : 'Saiz'}</th>
                        <th className="py-2 px-2 text-center font-bold w-18">{isEn ? 'Qty' : 'Kuantiti'}</th>
                        <th className="py-2 px-2 text-right font-bold w-24">{isEn ? 'Price (RM)' : 'Harga (RM)'}</th>
                        <th className="py-2 px-2 text-right font-bold w-24">{isEn ? 'Total' : 'Jumlah'}</th>
                        <th className="py-2 px-1 w-8" />
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {orderItems.map((item) => (
                        <tr key={item.id}>
                          <td className="p-1.5">
                            <input
                              type="text"
                              list="baju-catalog-names"
                              required
                              value={item.jenisBaju}
                              onChange={(e) =>
                                handleOrderItemChange(item.id, 'jenisBaju', e.target.value)
                              }
                              placeholder={isEn ? 'Select or type shirt' : 'Pilih / taip jenis baju'}
                              className="w-full h-8 px-2 bg-white border border-slate-200 rounded-lg text-xs focus:outline-none focus:ring-1 focus:ring-pink-500"
                            />
                          </td>
                          <td className="p-1.5">
                            <input
                              type="text"
                              value={item.saiz}
                              onChange={(e) =>
                                handleOrderItemChange(item.id, 'saiz', e.target.value)
                              }
                              placeholder="M / L"
                              className="w-full h-8 px-2 text-center bg-white border border-slate-200 rounded-lg text-xs focus:outline-none focus:ring-1 focus:ring-pink-500"
                            />
                          </td>
                          <td className="p-1.5">
                            <input
                              type="number"
                              min={1}
                              max={100}
                              value={item.kuantiti}
                              onChange={(e) =>
                                handleOrderItemChange(
                                  item.id,
                                  'kuantiti',
                                  Math.max(1, Number(e.target.value) || 1)
                                )
                              }
                              className="w-full h-8 px-2 text-center font-mono bg-white border border-slate-200 rounded-lg text-xs focus:outline-none focus:ring-1 focus:ring-pink-500"
                            />
                          </td>
                          <td className="p-1.5">
                            <input
                              type="number"
                              step="0.01"
                              min={0}
                              value={item.harga}
                              onChange={(e) =>
                                handleOrderItemChange(
                                  item.id,
                                  'harga',
                                  Math.max(0, Number(e.target.value) || 0)
                                )
                              }
                              className="w-full h-8 px-2 text-right font-mono bg-white border border-slate-200 rounded-lg text-xs focus:outline-none focus:ring-1 focus:ring-pink-500"
                            />
                          </td>
                          <td className="p-1.5 text-right font-mono font-bold text-slate-900 tabular-nums whitespace-nowrap">
                            RM {formatRm(item.jumlah)}
                          </td>
                          <td className="p-1 text-center">
                            <button
                              type="button"
                              disabled={orderItems.length <= 1}
                              onClick={() => handleRemoveOrderItem(item.id)}
                              className="p-1 text-red-500 hover:bg-red-50 rounded disabled:opacity-30"
                              aria-label="Buang baris"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Catatan & Grand Total Invoice Box */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {isEn ? 'Notes (Optional)' : 'Catatan (Pilihan)'}
                  </label>
                  <input
                    type="text"
                    value={catatan}
                    onChange={(e) => setCatatan(e.target.value)}
                    placeholder={isEn ? 'Any additional note...' : 'Catatan tambahan jika ada...'}
                    className="w-full h-9 px-3 text-xs bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-pink-400/50"
                  />
                </div>
                <div className="rounded-xl bg-gradient-to-r from-[#9D174D] to-[#DB2777] text-white px-4 py-3 flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-wide">
                    {isEn ? 'Amount Payable' : 'Jumlah Bayaran'}
                  </span>
                  <span className="text-lg sm:text-xl font-bold font-mono tabular-nums whitespace-nowrap">
                    RM {formatRm(invoiceTotal)}
                  </span>
                </div>
              </div>
            </div>

            <div className="px-4 sm:px-6 py-3 border-t border-slate-200 bg-slate-50 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setOrderModalOpen(false)}
                className="h-9 px-4 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-100 border border-slate-300 rounded-xl"
              >
                {isEn ? 'Cancel' : 'Batal'}
              </button>
              <button
                type="submit"
                disabled={savingOrder}
                className="inline-flex items-center gap-1.5 h-9 px-5 text-xs font-bold text-white bg-[#BE185D] hover:bg-[#9D174D] rounded-xl shadow-sm disabled:opacity-60"
              >
                <Save className="w-3.5 h-3.5" />
                {savingOrder
                  ? isEn
                    ? 'Saving...'
                    : 'Menyimpan...'
                  : isEn
                  ? 'Save & Generate Invoice'
                  : 'Simpan & Jana Invois'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL 2: Urus Senarai Baju (Admin / Guru) */}
      {catalogModalOpen && (
        <div className="no-print fixed inset-0 z-50 bg-black/50 backdrop-blur-xs p-3 sm:p-5 overflow-y-auto flex items-start justify-center">
          <div className="w-full max-w-3xl bg-white rounded-2xl shadow-2xl border border-pink-200 overflow-hidden my-auto">
            <div className="px-5 py-3.5 bg-gradient-to-r from-[#9D174D] to-[#DB2777] text-white flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold">
                {isEn ? 'Manage Shirt Catalog' : 'Urus Senarai Nama Baju, Saiz & Harga'}
              </h3>
              <button
                type="button"
                onClick={() => setCatalogModalOpen(false)}
                className="p-1 hover:bg-white/20 rounded-lg"
                aria-label="Tutup"
              >
                <X className="w-4.5 h-4.5" />
              </button>
            </div>

            <div className="p-4 space-y-3">
              <div className="overflow-x-auto border border-slate-200 rounded-xl">
                <table className="w-full min-w-[620px] border-collapse text-xs">
                  <thead>
                    <tr className="bg-pink-50 text-pink-950 border-b border-pink-200">
                      <th className="py-2 px-2 text-left font-bold">Nama Baju</th>
                      <th className="py-2 px-2 text-left font-bold w-32">Saiz</th>
                      <th className="py-2 px-2 text-right font-bold w-24">Harga Asas</th>
                      <th className="py-2 px-2 text-left font-bold w-40">Senarai Harga (teks)</th>
                      <th className="py-2 px-2 text-left font-bold">Catatan</th>
                      {isAdmin && <th className="py-2 px-1 w-8" />}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {draftCatalog.map((row) => (
                      <tr key={row.id}>
                        <td className="p-1.5">
                          <input
                            type="text"
                            value={row.namaBaju}
                            onChange={(e) =>
                              setDraftCatalog((prev) =>
                                prev.map((r) =>
                                  r.id === row.id ? { ...r, namaBaju: e.target.value } : r
                                )
                              )
                            }
                            placeholder="Contoh: Baju Sukan PPKI"
                            className="w-full h-8 px-2 border border-slate-200 rounded-lg text-xs"
                          />
                        </td>
                        <td className="p-1.5">
                          <input
                            type="text"
                            value={row.saiz}
                            onChange={(e) =>
                              setDraftCatalog((prev) =>
                                prev.map((r) =>
                                  r.id === row.id ? { ...r, saiz: e.target.value } : r
                                )
                              )
                            }
                            placeholder="XS - 3XL"
                            className="w-full h-8 px-2 border border-slate-200 rounded-lg text-xs"
                          />
                        </td>
                        <td className="p-1.5">
                          <input
                            type="number"
                            step="0.01"
                            min={0}
                            value={row.harga}
                            onChange={(e) =>
                              setDraftCatalog((prev) =>
                                prev.map((r) =>
                                  r.id === row.id
                                    ? { ...r, harga: Math.max(0, Number(e.target.value) || 0) }
                                    : r
                                )
                              )
                            }
                            className="w-full h-8 px-2 text-right font-mono border border-slate-200 rounded-lg text-xs"
                          />
                        </td>
                        <td className="p-1.5">
                          <input
                            type="text"
                            value={row.senaraiHarga || ''}
                            onChange={(e) =>
                              setDraftCatalog((prev) =>
                                prev.map((r) =>
                                  r.id === row.id ? { ...r, senaraiHarga: e.target.value } : r
                                )
                              )
                            }
                            placeholder="S-L: RM35 | XL: RM40"
                            className="w-full h-8 px-2 border border-slate-200 rounded-lg text-xs"
                          />
                        </td>
                        <td className="p-1.5">
                          <input
                            type="text"
                            value={row.catatan}
                            onChange={(e) =>
                              setDraftCatalog((prev) =>
                                prev.map((r) =>
                                  r.id === row.id ? { ...r, catatan: e.target.value } : r
                                )
                              )
                            }
                            placeholder="Catatan"
                            className="w-full h-8 px-2 border border-slate-200 rounded-lg text-xs"
                          />
                        </td>
                        {isAdmin && (
                          <td className="p-1 text-center">
                            <button
                              type="button"
                              onClick={() =>
                                setDraftCatalog((prev) => prev.filter((r) => r.id !== row.id))
                              }
                              className="p-1 text-red-500 hover:bg-red-50 rounded"
                              aria-label="Padam baris"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <button
                type="button"
                onClick={() =>
                  setDraftCatalog((prev) => [
                    ...prev,
                    {
                      id: makeCatalogItemId(),
                      namaBaju: '',
                      saiz: '',
                      harga: 0,
                      senaraiHarga: '',
                      catatan: '',
                    },
                  ])
                }
                className="inline-flex items-center gap-1.5 h-8 px-3 text-xs font-bold text-[#9D174D] bg-pink-50 hover:bg-pink-100 border border-pink-200 rounded-lg"
              >
                <Plus className="w-3.5 h-3.5" />
                {isEn ? 'Add Shirt Row' : 'Tambah Baris Baju'}
              </button>
            </div>

            <div className="px-5 py-3 border-t border-slate-200 bg-slate-50 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setCatalogModalOpen(false)}
                className="h-9 px-4 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-xl"
              >
                {isEn ? 'Cancel' : 'Batal'}
              </button>
              <button
                type="button"
                disabled={savingCatalog}
                onClick={() => void handleSaveCatalog()}
                className="inline-flex items-center gap-1.5 h-9 px-5 text-xs font-bold text-white bg-[#BE185D] hover:bg-[#9D174D] rounded-xl disabled:opacity-60"
              >
                <Save className="w-3.5 h-3.5" />
                {savingCatalog
                  ? isEn
                    ? 'Saving...'
                    : 'Menyimpan...'
                  : isEn
                  ? 'Save Catalog'
                  : 'Simpan Senarai Baju'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 3: Paparan & Cetakan Invois Rasmi */}
      {activeInvoice && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs p-3 sm:p-5 overflow-y-auto flex items-start justify-center print:static print:bg-white print:p-0">
          <div className="w-full max-w-xl bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden my-auto print-sheet print:max-w-none print:shadow-none print:border-none">
            <div className="h-1.5 w-full grid grid-cols-3 no-print">
              <div className="bg-[#0E5A36]" />
              <div className="bg-[#FACC15]" />
              <div className="bg-[#C81E1E]" />
            </div>

            <div className="p-5 sm:p-7 space-y-4">
              <div className="flex items-start justify-between gap-3 border-b-2 border-slate-900 pb-3">
                <div className="flex items-center gap-3">
                  <LencanaSekolah size={50} />
                  <div className="leading-tight">
                    <div className="text-xs sm:text-sm font-bold text-slate-900">
                      {SCHOOL_INFO.nama}
                    </div>
                    <div className="text-[10.5px] text-slate-600">{SCHOOL_INFO.alamat}</div>
                    <div className="text-[11px] font-bold text-slate-800 mt-0.5">
                      {SCHOOL_INFO.program}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveInvoice(null)}
                  className="no-print p-1.5 text-slate-400 hover:text-slate-700 rounded-lg"
                  aria-label="Tutup invois"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="flex flex-wrap items-start justify-between gap-3 text-xs">
                <div className="space-y-0.5">
                  <div className="text-sm font-extrabold text-[#9D174D] uppercase tracking-wide print:text-black">
                    INVOIS PEMBELIAN BAJU
                  </div>
                  <div>
                    <span className="text-slate-500">Nama Murid: </span>
                    <strong className="text-slate-900">{activeInvoice.namaMurid}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500">Kelas: </span>
                    <strong className="text-slate-900">{activeInvoice.kelas}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500">Waris: </span>
                    <strong className="text-slate-900">{activeInvoice.namaWaris}</strong> (
                    <span className="font-mono">{activeInvoice.noTelefon}</span>)
                  </div>
                </div>

                <div className="text-left sm:text-right space-y-0.5">
                  <div>
                    <span className="text-slate-500">No. Invois: </span>
                    <strong className="font-mono text-slate-900">{activeInvoice.noInvois}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500">Tarikh: </span>
                    <strong className="font-mono text-slate-900">
                      {formatTarikhPendek(activeInvoice.tarikh)}
                    </strong>
                  </div>
                  <div className="pt-0.5">
                    <span
                      className={`inline-flex px-2 py-0.5 rounded-md border text-[10.5px] font-bold ${statusBadgeClass(
                        activeInvoice.status
                      )}`}
                    >
                      {activeInvoice.status}
                    </span>
                  </div>
                </div>
              </div>

              <table className="w-full border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-900 text-white print:bg-slate-200 print:text-black">
                    <th className="border border-slate-700 py-1.5 px-2 text-center w-10">Bil</th>
                    <th className="border border-slate-700 py-1.5 px-2 text-left">Jenis Baju</th>
                    <th className="border border-slate-700 py-1.5 px-2 text-center w-16">Saiz</th>
                    <th className="border border-slate-700 py-1.5 px-2 text-center w-16">Qty</th>
                    <th className="border border-slate-700 py-1.5 px-2 text-right w-22">Harga</th>
                    <th className="border border-slate-700 py-1.5 px-2 text-right w-24">Jumlah</th>
                  </tr>
                </thead>
                <tbody>
                  {activeInvoice.items.map((it, idx) => (
                    <tr key={it.id}>
                      <td className="border border-slate-300 py-1.5 px-2 text-center font-mono">
                        {idx + 1}
                      </td>
                      <td className="border border-slate-300 py-1.5 px-2 font-medium text-slate-900">
                        {it.jenisBaju}
                      </td>
                      <td className="border border-slate-300 py-1.5 px-2 text-center">
                        {it.saiz || '-'}
                      </td>
                      <td className="border border-slate-300 py-1.5 px-2 text-center font-mono">
                        {it.kuantiti}
                      </td>
                      <td className="border border-slate-300 py-1.5 px-2 text-right font-mono tabular-nums">
                        RM {formatRm(it.harga)}
                      </td>
                      <td className="border border-slate-300 py-1.5 px-2 text-right font-mono font-bold tabular-nums">
                        RM {formatRm(it.jumlah)}
                      </td>
                    </tr>
                  ))}
                  <tr className="bg-slate-100 font-bold">
                    <td colSpan={5} className="border border-slate-300 py-2 px-2 text-right uppercase">
                      Jumlah Bayaran Perlu Dibayar
                    </td>
                    <td className="border border-slate-300 py-2 px-2 text-right font-mono text-sm tabular-nums">
                      RM {formatRm(activeInvoice.jumlahBayaran)}
                    </td>
                  </tr>
                </tbody>
              </table>

              {activeInvoice.catatan && (
                <div className="text-xs text-slate-600">
                  <strong>Catatan:</strong> {activeInvoice.catatan}
                </div>
              )}

              <div className="no-print flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setActiveInvoice(null)}
                  className="h-9 px-4 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl"
                >
                  {isEn ? 'Close' : 'Tutup'}
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 h-9 px-4 text-xs font-bold text-white bg-slate-900 hover:bg-slate-800 rounded-xl"
                >
                  <Printer className="w-3.5 h-3.5" />
                  {isEn ? 'Print Invoice' : 'Cetak Invois'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
      {/* MODAL 4: Cetak Rumusan Pengedar Baju (Owner Sahaja) */}
      {isAdmin && supplierPrintOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs p-3 sm:p-5 overflow-y-auto flex items-start justify-center print:static print:bg-transparent print:p-0">
          <div className="w-full max-w-2xl bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden my-auto print:shadow-none print:border-0 print:rounded-none print:max-w-none">
            <div className="h-1.5 w-full grid grid-cols-3 print:hidden">
              <div className="bg-[#0E5A36]" />
              <div className="bg-[#FACC15]" />
              <div className="bg-[#C81E1E]" />
            </div>

            <div className="p-5 sm:p-7 space-y-4">
              <div className="flex items-start justify-between gap-3 border-b-2 border-slate-900 pb-3">
                <div className="flex items-center gap-3 min-w-0">
                  <LencanaSekolah size={50} />
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-slate-900">{SCHOOL_INFO.nama}</div>
                    <div className="text-[11px] text-slate-600">{SCHOOL_INFO.program}</div>
                    <div className="text-[10px] text-slate-500">{SCHOOL_INFO.alamat}</div>
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="text-xs font-extrabold uppercase tracking-wide text-[#9D174D]">
                    Rumusan Pengedar
                  </div>
                  <div className="text-[11px] font-mono text-slate-600 mt-0.5">
                    Tarikh: {formatTarikhPendek(toDateStr(new Date()))}
                  </div>
                </div>
              </div>

              <div className="text-xs text-slate-700">
                Senarai tempahan terkumpul mengikut <strong>Jenis Baju</strong>,{' '}
                <strong>Saiz</strong> &amp; <strong>Harga Seunit</strong> untuk rujukan pengedar baju.
              </div>

              <table className="w-full border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-100 text-slate-900">
                    <th className="border border-slate-300 py-2 px-2 text-center font-bold w-10">Bil</th>
                    <th className="border border-slate-300 py-2 px-2 text-left font-bold">Jenis Baju</th>
                    <th className="border border-slate-300 py-2 px-2 text-center font-bold w-18">Saiz</th>
                    <th className="border border-slate-300 py-2 px-2 text-right font-bold w-26">Harga Seunit</th>
                    <th className="border border-slate-300 py-2 px-2 text-center font-bold w-20">Kuantiti</th>
                    <th className="border border-slate-300 py-2 px-2 text-right font-bold w-28">Jumlah (RM)</th>
                  </tr>
                </thead>
                <tbody>
                  {summary.breakdown.map((row, idx) => (
                    <tr key={`prt_${row.jenisBaju}_${row.saiz}_${row.harga.toFixed(2)}`}>
                      <td className="border border-slate-300 py-1.5 px-2 text-center font-mono">
                        {idx + 1}
                      </td>
                      <td className="border border-slate-300 py-1.5 px-2 font-medium text-slate-900">
                        {row.jenisBaju}
                      </td>
                      <td className="border border-slate-300 py-1.5 px-2 text-center">
                        {row.saiz}
                      </td>
                      <td className="border border-slate-300 py-1.5 px-2 text-right font-mono tabular-nums">
                        RM {formatRm(row.harga)}
                      </td>
                      <td className="border border-slate-300 py-1.5 px-2 text-center font-mono font-bold tabular-nums">
                        {row.kuantiti}
                      </td>
                      <td className="border border-slate-300 py-1.5 px-2 text-right font-mono font-bold tabular-nums">
                        RM {formatRm(row.jumlah)}
                      </td>
                    </tr>
                  ))}
                  <tr className="bg-slate-100 font-bold">
                    <td colSpan={4} className="border border-slate-300 py-2 px-2 text-right uppercase">
                      Jumlah Keseluruhan
                    </td>
                    <td className="border border-slate-300 py-2 px-2 text-center font-mono tabular-nums">
                      {summary.totalPieces}
                    </td>
                    <td className="border border-slate-300 py-2 px-2 text-right font-mono text-sm tabular-nums">
                      RM {formatRm(summary.totalAmount)}
                    </td>
                  </tr>
                </tbody>
              </table>

              <div className="no-print flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setSupplierPrintOpen(false)}
                  className="h-9 px-4 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl"
                >
                  {isEn ? 'Close' : 'Tutup'}
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 h-9 px-4 text-xs font-bold text-white bg-slate-900 hover:bg-slate-800 rounded-xl"
                >
                  <Printer className="w-3.5 h-3.5" />
                  {isEn ? 'Print Summary' : 'Cetak Rumusan'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
