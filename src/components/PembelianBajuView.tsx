import React from 'react';
import {
  Check,
  Clock,
  Copy,
  Download,
  FileSpreadsheet,
  Image as ImageIcon,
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
  SCHOOL_INFO,
  type BajuCatalogItem,
  type BajuCatalogRecord,
  type BajuOrderItem,
  type BajuOrderRecord,
  type BajuOrderStatus,
  type BajuSizePriceVariant,
  type StudentRecord,
} from '../types';
import {
  createBajuOrder,
  deleteBajuOrder,
  saveBajuCatalog,
  updateBajuOrder,
  updateBajuOrderStatus,
} from '../lib/dataService';
import {
  exportBajuOrdersExcel,
  exportBajuSupplierSummaryExcel,
} from '../lib/exportExcel';
import { downloadBajuInvoiceImage } from '../lib/invoiceImage';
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

interface SizeSelectionDraft {
  saiz: string;
  kuantitiStr: string;
  hargaStr: string;
  autoPriced: boolean;
}

interface ShirtSelectionState {
  checked: boolean;
  sizes: Record<string, SizeSelectionDraft>;
}

const PRESET_SHIRT_TYPES = [
  'T-Shirt Sukan Lengan Pendek',
  'T-Shirt Sukan Lengan Panjang',
  'T-Shirt Petanque Lengan Pendek',
  'T-Shirt Petanque Lengan Panjang',
  'T-Shirt Pengakap Lengan Pendek',
  'T-Shirt Pengakap Lengan Panjang',
];

const REMOVED_PRESET_SHIRT_KEYS = new Set([
  'tshirtrumahsukanlenganpendek',
  'tshirtrumahsukanlenganpanjang',
]);

const ALL_SHIRT_SIZES = ['S', 'M', 'L', 'XL', '2XL', '3XL', '4XL', '5XL', '6XL', '7XL'];
const SIZE_ORDER = ['XS', 'S', 'M', 'L', 'XL', '2XL', '3XL', '4XL', '5XL', '6XL', '7XL'];

const BAJU_DEADLINE_MS = new Date('2027-01-28T23:59:59+08:00').getTime();
const WHATSAPP_AFIQAH_URL =
  "https://wa.me/60174689769?text=Assalamualaikum%20Cikgu%20Afiqah%2C%20saya%20ingin%20bertanya%20mengenai%20Tempahan%20Baju%20MBPK%20SMK%20Dato%27%20Wan%20Mohd%20Saman.";

function makeOrderItemId(): string {
  return `it_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
}

function makeCatalogItemId(): string {
  return `bj_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
}

function makeVariantId(): string {
  return `vr_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
}

function makeInvoiceNumber(existingCount: number): string {
  const year = new Date().getFullYear();
  const seq = String(existingCount + 1).padStart(3, '0');
  const tail = String(Math.floor(Math.random() * 90) + 10);
  return `INV-BJ-${year}-${seq}${tail}`;
}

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

function getItemVariants(item: BajuCatalogItem): BajuSizePriceVariant[] {
  if (Array.isArray(item.variants) && item.variants.length > 0) {
    return item.variants;
  }
  if (item.saiz?.trim() || item.harga > 0) {
    return [
      {
        id: `${item.id}_v0`,
        saiz: item.saiz?.trim() || 'Semua Saiz',
        harga: roundRm(item.harga || 0),
      },
    ];
  }
  return [];
}

function normalizeShirtKey(raw: string): string {
  return raw.toLowerCase().replace(/[^a-z0-9]/g, '');
}

function normalizeSizeToken(raw: string): string {
  const cleaned = raw.toUpperCase().replace(/\s+/g, '').replace(/[^A-Z0-9]/g, '');
  if (cleaned === 'XXL') return '2XL';
  if (cleaned === 'XXXL') return '3XL';
  if (cleaned === 'XXXXL') return '4XL';
  if (cleaned === 'XXXXXL') return '5XL';
  if (cleaned === 'XXXXXXL') return '6XL';
  if (cleaned === 'XXXXXXXL') return '7XL';
  return cleaned;
}

function variantMatchesSize(variantSaiz: string, targetSize: string): boolean {
  const raw = variantSaiz
    .trim()
    .toLowerCase()
    .replace(/^(saiz|size)\s*[:\-]?\s*/i, '');
  if (!raw) return false;
  if (
    raw === 'semua saiz' ||
    raw === 'semua' ||
    raw === 'all sizes' ||
    raw === 'all' ||
    raw === 'free size'
  ) {
    return true;
  }

  const targetNorm = normalizeSizeToken(targetSize);
  const targetIdx = SIZE_ORDER.indexOf(targetNorm);
  if (targetIdx === -1) return raw === targetSize.trim().toLowerCase();

  // Direct exact match
  if (normalizeSizeToken(raw) === targetNorm) return true;

  // Split by comma / slash / ampersand first so mixed strings like "S-XL, 2XL" work too
  const segments = raw
    .split(/[,/&]+/)
    .map((s) => s.trim())
    .filter(Boolean);

  for (const seg of segments) {
    if (normalizeSizeToken(seg) === targetNorm) return true;

    // Range match: e.g. "S - XL", "S–L", "2XL hingga 4XL", "S to XL", "S~XL"
    const normalizedRangeStr = seg
      .replace(/\b(hingga|to|sampai)\b/g, '-')
      .replace(/[–—~]/g, '-');
    const rangeParts = normalizedRangeStr
      .split('-')
      .map((p) => normalizeSizeToken(p))
      .filter(Boolean);
    if (rangeParts.length === 2) {
      const startIdx = SIZE_ORDER.indexOf(rangeParts[0]);
      const endIdx = SIZE_ORDER.indexOf(rangeParts[1]);
      if (startIdx !== -1 && endIdx !== -1) {
        const lo = Math.min(startIdx, endIdx);
        const hi = Math.max(startIdx, endIdx);
        if (targetIdx >= lo && targetIdx <= hi) return true;
      }
    }

    // Open-ended match: e.g. "5XL ke atas", "2XL+"
    const aboveMatch = seg.match(/([0-9]?x*l|[sml])\s*(ke\s*atas|\+|above|up)/i);
    if (aboveMatch) {
      const startIdx = SIZE_ORDER.indexOf(normalizeSizeToken(aboveMatch[1]));
      if (startIdx !== -1 && targetIdx >= startIdx) return true;
    }
  }

  return false;
}

function findCatalogByShirtName(
  name: string,
  catalogItems: BajuCatalogItem[]
): BajuCatalogItem | undefined {
  const key = normalizeShirtKey(name);
  if (!key) return undefined;
  return catalogItems.find((c) => normalizeShirtKey(c.namaBaju) === key);
}

function lookupShirtPrice(
  shirtName: string,
  size: string,
  catalogItems: BajuCatalogItem[]
): number | null {
  const item = findCatalogByShirtName(shirtName, catalogItems);
  if (!item) return null;
  const vars = getItemVariants(item);
  const matched = vars.find((v) => variantMatchesSize(v.saiz, size));
  if (matched && matched.harga > 0) return roundRm(matched.harga);
  if (vars.length === 0 && item.harga > 0) return roundRm(item.harga);
  return null;
}

function getShirtCardTheme(name: string) {
  const lower = name.toLowerCase();
  if (lower.includes('rumah sukan')) {
    return {
      bar: 'from-rose-500 to-pink-600',
      card: 'bg-rose-50/55 border-rose-200/90 hover:border-rose-400',
      iconBox: 'bg-rose-600 text-white',
      num: 'text-rose-700 bg-rose-100',
      price: 'text-rose-900',
      row: 'border-rose-100/90 bg-white',
      badge: 'bg-rose-100/80 text-rose-900',
    };
  }
  if (lower.includes('petanque')) {
    return {
      bar: 'from-amber-500 to-orange-500',
      card: 'bg-amber-50/55 border-amber-200/90 hover:border-amber-400',
      iconBox: 'bg-amber-600 text-white',
      num: 'text-amber-800 bg-amber-100',
      price: 'text-amber-900',
      row: 'border-amber-100/90 bg-white',
      badge: 'bg-amber-100/80 text-amber-900',
    };
  }
  if (lower.includes('pengakap')) {
    return {
      bar: 'from-indigo-500 to-blue-600',
      card: 'bg-indigo-50/55 border-indigo-200/90 hover:border-indigo-400',
      iconBox: 'bg-indigo-600 text-white',
      num: 'text-indigo-800 bg-indigo-100',
      price: 'text-indigo-900',
      row: 'border-indigo-100/90 bg-white',
      badge: 'bg-indigo-100/80 text-indigo-900',
    };
  }
  if (lower.includes('sukan')) {
    return {
      bar: 'from-emerald-500 to-teal-600',
      card: 'bg-emerald-50/55 border-emerald-200/90 hover:border-emerald-400',
      iconBox: 'bg-emerald-600 text-white',
      num: 'text-emerald-800 bg-emerald-100',
      price: 'text-emerald-900',
      row: 'border-emerald-100/90 bg-white',
      badge: 'bg-emerald-100/80 text-emerald-900',
    };
  }
  return {
    bar: 'from-[#9D174D] to-[#DB2777]',
    card: 'bg-pink-50/55 border-pink-200/90 hover:border-pink-400',
    iconBox: 'bg-[#9D174D] text-white',
    num: 'text-pink-800 bg-pink-100',
    price: 'text-pink-900',
    row: 'border-pink-100/90 bg-white',
    badge: 'bg-pink-100/80 text-pink-900',
  };
}

function buildWhatsAppUrl(phone: string, studentName?: string): string | null {
  const digits = phone.replace(/\D/g, '');
  if (digits.length < 6) return null;
  let normalized = digits;
  if (normalized.startsWith('0')) {
    normalized = `60${normalized.slice(1)}`;
  } else if (!normalized.startsWith('60') && normalized.length <= 10) {
    normalized = `60${normalized}`;
  }
  const text = studentName
    ? `Assalamualaikum waris kepada ${studentName} (Tempahan Baju MBPK SMK Dato' Wan Mohd Saman).`
    : `Assalamualaikum (Tempahan Baju MBPK SMK Dato' Wan Mohd Saman).`;
  return `https://wa.me/${normalized}?text=${encodeURIComponent(text)}`;
}

function parseQty(raw: string): number {
  const trimmed = raw.trim();
  if (!trimmed) return 0;
  const n = Number(trimmed);
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.floor(n);
}

function parsePrice(raw: string): number {
  const trimmed = raw.trim();
  if (!trimmed) return 0;
  const n = Number(trimmed);
  if (!Number.isFinite(n) || n < 0) return 0;
  return roundRm(n);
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
  const canViewPhones = !standalone && canEdit;

  // Keep phone number of orders just submitted in THIS browser session so parent's own invoice shows it
  const [mySubmittedPhones, setMySubmittedPhones] = React.useState<Record<string, string>>({});

  // Live countdown to 28/1/2027 23:59:59 MYT
  const [nowMs, setNowMs] = React.useState(() => Date.now());
  React.useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  const countdown = React.useMemo(() => getCountdown(BAJU_DEADLINE_MS, nowMs), [nowMs]);
  const isOrderClosed = countdown.closed;

  // Catalog Management Modal
  const [catalogModalOpen, setCatalogModalOpen] = React.useState(false);
  const [draftCatalog, setDraftCatalog] = React.useState<BajuCatalogItem[]>([]);
  const [savingCatalog, setSavingCatalog] = React.useState(false);

  // Invoice Order Form Modal (Create & Owner Edit)
  const [orderModalOpen, setOrderModalOpen] = React.useState(false);
  const [editingOrder, setEditingOrder] = React.useState<BajuOrderRecord | null>(null);
  const [noInvois, setNoInvois] = React.useState('');
  const [tarikh, setTarikh] = React.useState(() => toDateStr(new Date()));
  const [namaMurid, setNamaMurid] = React.useState('');
  const [namaWaris, setNamaWaris] = React.useState('');
  const [noTelefon, setNoTelefon] = React.useState('');
  const [catatan, setCatatan] = React.useState('');
  const [orderStatus, setOrderStatus] = React.useState<BajuOrderStatus>('Belum Bayar');
  const [shirtSelections, setShirtSelections] = React.useState<
    Record<string, ShirtSelectionState>
  >({});
  const [savingOrder, setSavingOrder] = React.useState(false);

  // Invoice View / Print / PNG / JPEG Modal
  const [activeInvoice, setActiveInvoice] = React.useState<BajuOrderRecord | null>(null);
  const [supplierPrintOpen, setSupplierPrintOpen] = React.useState(false);

  // Filter / Copy state
  const [search, setSearch] = React.useState('');
  const [copiedLink, setCopiedLink] = React.useState(false);
  const [copiedSupplier, setCopiedSupplier] = React.useState(false);

  const studentNames = React.useMemo(
    () => students.filter((s) => s.statusAktif).map((s) => s.nama),
    [students]
  );

  // Always show all 6 preset shirt types, plus any other custom ones added in Urus Senarai Baju
  const availableShirtTypes = React.useMemo(() => {
    const result: string[] = [...PRESET_SHIRT_TYPES];
    const seen = new Set(result.map((n) => normalizeShirtKey(n)));
    for (const c of catalogItems) {
      const k = normalizeShirtKey(c.namaBaju);
      if (k && !seen.has(k) && !REMOVED_PRESET_SHIRT_KEYS.has(k)) {
        seen.add(k);
        result.push(c.namaBaju.trim());
      }
    }
    return result;
  }, [catalogItems]);

  const openCatalogModal = () => {
    setDraftCatalog(
      catalogItems.length > 0
        ? catalogItems.map((c) => {
            const vars = getItemVariants(c);
            return {
              ...c,
              variants:
                vars.length > 0
                  ? vars.map((v) => ({ ...v }))
                  : [{ id: makeVariantId(), saiz: '', harga: 0 }],
            };
          })
        : [
            {
              id: makeCatalogItemId(),
              namaBaju: '',
              saiz: '',
              harga: 0,
              variants: [{ id: makeVariantId(), saiz: '', harga: 0 }],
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
      const cleaned = draftCatalog
        .filter((it) => it.namaBaju.trim().length > 0)
        .map((it) => ({
          ...it,
          variants: (it.variants || []).filter((v) => v.saiz.trim().length > 0),
        }));
      const saved = await saveBajuCatalog(cleaned);
      onCatalogSaved(saved);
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

  const openOrderModal = (preselectShirt?: string) => {
    if (isOrderClosed) {
      onToast('Tempahan Baju telah ditutup (Tarikh akhir: 28/1/2027).', 'error');
      return;
    }
    setEditingOrder(null);
    setNoInvois(makeInvoiceNumber(orders.length));
    setTarikh(toDateStr(new Date()));
    setNamaMurid('');
    setNamaWaris('');
    setNoTelefon('');
    setCatatan('');
    setOrderStatus('Belum Bayar');
    setShirtSelections(
      preselectShirt
        ? { [preselectShirt]: { checked: true, sizes: {} } }
        : {}
    );
    setOrderModalOpen(true);
  };

  const openEditOrderModal = (order: BajuOrderRecord) => {
    if (standalone || !isAdmin) {
      onToast('Hanya Owner sahaja dibenarkan mengedit tempahan baju.', 'error');
      return;
    }
    const nextSelections: Record<string, ShirtSelectionState> = {};
    for (const it of order.items) {
      const shirtName = it.jenisBaju.trim();
      if (!shirtName) continue;
      const saiz = (it.saiz || 'M').trim();
      const autoPrice = lookupShirtPrice(shirtName, saiz, catalogItems);
      const curr = nextSelections[shirtName] || { checked: true, sizes: {} };
      curr.checked = true;
      curr.sizes[saiz] = {
        saiz,
        kuantitiStr: String(it.kuantiti || 1),
        hargaStr: String(roundRm(it.harga || 0)),
        autoPriced: autoPrice !== null && roundRm(autoPrice) === roundRm(it.harga || 0),
      };
      nextSelections[shirtName] = curr;
    }

    setEditingOrder(order);
    setNoInvois(order.noInvois);
    setTarikh(order.tarikh);
    setNamaMurid(order.namaMurid);
    setNamaWaris(order.namaWaris);
    setNoTelefon(order.noTelefon || mySubmittedPhones[order.id] || '');
    setCatatan(order.catatan || '');
    setOrderStatus(order.status || 'Belum Bayar');
    setShirtSelections(nextSelections);
    setOrderModalOpen(true);
  };

  const modalShirtTypes = React.useMemo(() => {
    const result = [...availableShirtTypes];
    const seen = new Set(result.map((n) => normalizeShirtKey(n)));
    if (editingOrder) {
      for (const it of editingOrder.items) {
        const trimmed = it.jenisBaju.trim();
        const k = normalizeShirtKey(trimmed);
        if (k && !seen.has(k)) {
          seen.add(k);
          result.push(trimmed);
        }
      }
    }
    return result;
  }, [availableShirtTypes, editingOrder]);

  const handleLoadPresetCatalog = () => {
    setDraftCatalog((prev) => {
      const existingKeys = new Set(prev.map((r) => normalizeShirtKey(r.namaBaju)));
      const next = prev.filter((r) => r.namaBaju.trim().length > 0);
      for (const presetName of PRESET_SHIRT_TYPES) {
        const k = normalizeShirtKey(presetName);
        if (!existingKeys.has(k)) {
          existingKeys.add(k);
          next.push({
            id: makeCatalogItemId(),
            namaBaju: presetName,
            saiz: '',
            harga: 0,
            variants: [
              { id: makeVariantId(), saiz: 'S - XL', harga: 0 },
              { id: makeVariantId(), saiz: '2XL - 4XL', harga: 0 },
              { id: makeVariantId(), saiz: '5XL - 7XL', harga: 0 },
            ],
            senaraiHarga: '',
            catatan: '',
          });
        }
      }
      return next;
    });
    onToast('6 jenis baju asal telah dimuatkan. Sila masukkan harga mengikut saiz.');
  };

  const handleToggleShirt = (shirtName: string) => {
    setShirtSelections((prev) => {
      const curr = prev[shirtName];
      const nextChecked = !curr?.checked;
      return {
        ...prev,
        [shirtName]: {
          checked: nextChecked,
          sizes: curr?.sizes || {},
        },
      };
    });
  };

  const handleToggleShirtSize = (shirtName: string, saiz: string) => {
    setShirtSelections((prev) => {
      const curr = prev[shirtName] || { checked: true, sizes: {} };
      const existingSelected = Object.values(curr.sizes)[0];
      // Single-select per shirt: tapping the already-selected size clears it;
      // tapping another size switches straight to that size (keeping quantity).
      if (curr.sizes[saiz]) {
        return {
          ...prev,
          [shirtName]: {
            checked: true,
            sizes: {},
          },
        };
      }
      const autoPrice = lookupShirtPrice(shirtName, saiz, catalogItems);
      return {
        ...prev,
        [shirtName]: {
          checked: true,
          sizes: {
            [saiz]: {
              saiz,
              kuantitiStr: existingSelected?.kuantitiStr ?? '1',
              hargaStr: autoPrice !== null ? String(roundRm(autoPrice)) : '',
              autoPriced: autoPrice !== null,
            },
          },
        },
      };
    });
  };

  const handleSizeFieldChange = (
    shirtName: string,
    saiz: string,
    field: 'kuantitiStr' | 'hargaStr',
    value: string
  ) => {
    setShirtSelections((prev) => {
      const curr = prev[shirtName];
      const sz = curr?.sizes?.[saiz];
      if (!curr || !sz) return prev;
      return {
        ...prev,
        [shirtName]: {
          ...curr,
          sizes: {
            ...curr.sizes,
            [saiz]: {
              ...sz,
              [field]: value,
              ...(field === 'hargaStr' ? { autoPriced: false } : {}),
            },
          },
        },
      };
    });
  };

  const selectedLineItems = React.useMemo(() => {
    const lines: {
      id: string;
      jenisBaju: string;
      saiz: string;
      kuantitiStr: string;
      hargaStr: string;
      autoPriced: boolean;
      qty: number;
      price: number;
      lineTotal: number;
    }[] = [];

    for (const shirtName of modalShirtTypes) {
      const sel = shirtSelections[shirtName];
      if (!sel?.checked) continue;
      const sizeKeys = [
        ...ALL_SHIRT_SIZES,
        ...Object.keys(sel.sizes).filter((k) => !ALL_SHIRT_SIZES.includes(k)),
      ];
      for (const saiz of sizeKeys) {
        const szDraft = sel.sizes[saiz];
        if (!szDraft) continue;
        const liveCatalogPrice = lookupShirtPrice(shirtName, saiz, catalogItems);
        const price =
          liveCatalogPrice !== null
            ? liveCatalogPrice
            : parsePrice(szDraft.hargaStr);
        const qty = parseQty(szDraft.kuantitiStr);
        lines.push({
          id: `${normalizeShirtKey(shirtName)}_${saiz}`,
          jenisBaju: shirtName,
          saiz,
          kuantitiStr: szDraft.kuantitiStr,
          hargaStr: liveCatalogPrice !== null ? String(liveCatalogPrice) : szDraft.hargaStr,
          autoPriced: liveCatalogPrice !== null,
          qty,
          price,
          lineTotal: roundRm(qty * price),
        });
      }
    }
    return lines;
  }, [modalShirtTypes, shirtSelections, catalogItems]);

  const invoiceTotal = React.useMemo(
    () => roundRm(selectedLineItems.reduce((sum, it) => sum + it.lineTotal, 0)),
    [selectedLineItems]
  );

  const invoiceTotalPieces = React.useMemo(
    () => selectedLineItems.reduce((sum, it) => sum + it.qty, 0),
    [selectedLineItems]
  );

  const handleSubmitOrder = async (
    e: React.FormEvent,
    autoDownload?: 'png' | 'jpeg'
  ) => {
    e.preventDefault();
    if (!editingOrder && isOrderClosed) {
      onToast('Tempahan Baju telah ditutup (Tarikh akhir: 28/1/2027).', 'error');
      setOrderModalOpen(false);
      return;
    }
    if (editingOrder && (standalone || !isAdmin)) {
      onToast('Hanya Owner sahaja dibenarkan mengedit tempahan baju.', 'error');
      return;
    }
    if (namaMurid.trim().length < 2) {
      onToast(isEn ? 'Please enter student name.' : 'Sila masukkan nama murid.', 'error');
      return;
    }
    if (namaWaris.trim().length < 2) {
      onToast(isEn ? 'Please enter parent name.' : 'Sila masukkan nama waris.', 'error');
      return;
    }
    if (noTelefon.trim().length < 6) {
      onToast(
        isEn ? 'Please enter a valid phone number.' : 'Sila masukkan nombor telefon yang sah.',
        'error'
      );
      return;
    }

    // Ensure every ticked shirt has at least one size ticked
    for (const shirtName of modalShirtTypes) {
      const sel = shirtSelections[shirtName];
      if (sel?.checked && Object.keys(sel.sizes).length === 0) {
        onToast(`Sila tick saiz (S hingga 7XL) bagi ${shirtName}.`, 'error');
        return;
      }
    }

    if (selectedLineItems.length === 0) {
      onToast(
        isEn
          ? 'Please tick at least one shirt type and size.'
          : 'Sila tick sekurang-kurangnya satu jenis baju dan saiz.',
        'error'
      );
      return;
    }

    if (selectedLineItems.length > 25) {
      onToast('Maksimum 25 pilihan jenis baju & saiz bagi satu invois.', 'error');
      return;
    }

    const builtItems: BajuOrderItem[] = [];
    for (const it of selectedLineItems) {
      if (it.qty < 1) {
        onToast(
          isEn
            ? `Please enter quantity (at least 1) for ${it.jenisBaju} (${it.saiz}).`
            : `Sila isi kuantiti (sekurang-kurangnya 1) bagi ${it.jenisBaju} (${it.saiz}).`,
          'error'
        );
        return;
      }
      builtItems.push({
        id: makeOrderItemId(),
        jenisBaju: it.jenisBaju,
        saiz: it.saiz,
        kuantiti: it.qty,
        harga: it.price,
        jumlah: roundRm(it.qty * it.price),
      });
    }

    setSavingOrder(true);
    try {
      if (editingOrder) {
        const updated = await updateBajuOrder(editingOrder, {
          namaMurid,
          namaWaris,
          noTelefon,
          items: builtItems,
          catatan,
          status: orderStatus,
        });
        setMySubmittedPhones((prev) => ({ ...prev, [updated.id]: updated.noTelefon }));
        onOrdersChanged(orders.map((o) => (o.id === updated.id ? updated : o)));
        setEditingOrder(updated);
        if (activeInvoice?.id === updated.id) {
          setActiveInvoice(updated);
        }
        if (autoDownload) {
          downloadBajuInvoiceImage(updated, autoDownload, true);
          onToast(
            isEn
              ? `Order updated & ${autoDownload.toUpperCase()} invoice downloaded!`
              : `Tempahan dikemas kini & invois ${autoDownload.toUpperCase()} dimuat turun!`
          );
        } else {
          onToast(
            isEn
              ? 'Shirt order changes saved.'
              : 'Perubahan tempahan baju berjaya disimpan.'
          );
        }
      } else {
        const created = await createBajuOrder({
          noInvois,
          tarikh,
          namaMurid,
          namaWaris,
          noTelefon,
          items: builtItems,
          catatan,
        });
        setMySubmittedPhones((prev) => ({ ...prev, [created.id]: created.noTelefon }));
        // Store without phone in public view state unless teacher/owner
        const stateRecord = canViewPhones ? created : { ...created, noTelefon: '' };
        onOrdersChanged([stateRecord, ...orders]);
        setOrderModalOpen(false);
        setActiveInvoice(created);

        if (autoDownload) {
          downloadBajuInvoiceImage(created, autoDownload, true);
          onToast(
            `Pesanan disimpan & invois ${autoDownload.toUpperCase()} dimuat turun!`
          );
        } else {
          onToast('Pesanan baju berjaya disimpan dan invois dijana.');
        }
      }
    } catch (err) {
      onToast(
        err instanceof Error
          ? err.message
          : editingOrder
          ? 'Gagal mengemas kini pesanan baju.'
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
      onToast('Status pesanan dikemas kini.');
    } catch (err) {
      onToast(
        err instanceof Error ? err.message : 'Gagal mengemas kini status.',
        'error'
      );
    }
  };

  const handleDeleteOrder = async (orderId: string) => {
    if (!isAdmin) {
      onToast('Hanya Owner sahaja dibenarkan memadam rekod pesanan.', 'error');
      return;
    }
    try {
      await deleteBajuOrder(orderId);
      onOrdersChanged(orders.filter((o) => o.id !== orderId));
      if (activeInvoice?.id === orderId) setActiveInvoice(null);
      onToast('Rekod pesanan telah dipadam.');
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
      onToast('Pautan khas Waris disalin! Orang awam boleh mengisi tanpa log masuk.');
    } catch {
      onToast(url);
    }
  };

  const getDisplayPhone = (order: BajuOrderRecord): string => {
    if (canViewPhones && order.noTelefon) return order.noTelefon;
    if (mySubmittedPhones[order.id]) return mySubmittedPhones[order.id];
    return '';
  };

  const q = search.trim().toLowerCase();
  const filteredOrders = React.useMemo(() => {
    if (!q) return orders;
    return orders.filter(
      (o) =>
        o.namaMurid.toLowerCase().includes(q) ||
        o.namaWaris.toLowerCase().includes(q) ||
        o.noInvois.toLowerCase().includes(q) ||
        (canViewPhones && o.noTelefon.toLowerCase().includes(q)) ||
        o.items.some((it) => it.jenisBaju.toLowerCase().includes(q))
    );
  }, [orders, q, canViewPhones]);

  const summary = React.useMemo(() => {
    const byShirt = new Map<
      string,
      { jenisBaju: string; saiz: string; harga: number; kuantiti: number; jumlah: number }
    >();
    let totalPieces = 0;
    let totalAmount = 0;

    for (const o of orders) {
      totalAmount = roundRm(totalAmount + (Number(o.jumlahBayaran) || 0));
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
          byShirt.set(key, { jenisBaju, saiz, harga, kuantiti: qty, jumlah: lineTotal });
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
      breakdown,
      groupedByType: Array.from(byType.values()),
    };
  }, [orders]);

  const handleCopySupplierSummary = async () => {
    const today = formatTarikhPendek(toDateStr(new Date()));
    const lines: string[] = [
      'RUMUSAN TEMPAHAN BAJU PPKI',
      SCHOOL_INFO.nama,
      `Tarikh: ${today}`,
      '------------------------',
    ];
    for (const grp of summary.groupedByType) {
      lines.push(`\n*${grp.jenisBaju}*`);
      for (const r of grp.rows) {
        lines.push(
          `• Saiz ${r.saiz} | RM ${formatRm(r.harga)}/helai | ${r.kuantiti} helai = RM ${formatRm(r.jumlah)}`
        );
      }
      lines.push(`  Subtotal: ${grp.totalKuantiti} helai (RM ${formatRm(grp.totalJumlah)})`);
    }
    lines.push('\n------------------------');
    lines.push(`JUMLAH PEMBELI: ${summary.orderCount} murid`);
    lines.push(`JUMLAH HELAI: ${summary.totalPieces} helai`);
    lines.push(`JUMLAH HARGA: RM ${formatRm(summary.totalAmount)}`);

    const text = lines.join('\n');
    try {
      await navigator.clipboard.writeText(text);
      setCopiedSupplier(true);
      setTimeout(() => setCopiedSupplier(false), 2500);
      onToast('Rumusan pengedar disalin! Sedia ditampal ke WhatsApp.');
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
      <div className="min-h-[75vh] flex items-center justify-center p-3">
        <div className="w-full max-w-md bg-white rounded-3xl border border-pink-200 shadow-lg overflow-hidden text-center">
          <div className="h-1.5 w-full grid grid-cols-3">
            <div className="bg-[#0E5A36]" />
            <div className="bg-[#FACC15]" />
            <div className="bg-[#C81E1E]" />
          </div>
          <div className="p-6 space-y-3.5">
            <div className="flex justify-center">
              <LencanaSekolah size={50} />
            </div>
            <div>
              <div className="text-[11px] font-bold text-slate-900">{SCHOOL_INFO.nama}</div>
              <div className="text-[10px] font-semibold text-pink-800">
                {isEn ? 'Special Education Integrated Programme (PPKI)' : SCHOOL_INFO.program}
              </div>
            </div>
            <div className="mx-auto w-12 h-12 rounded-2xl bg-red-50 border border-red-200 flex items-center justify-center">
              <Lock className="w-6 h-6 text-red-700" />
            </div>
            <div className="space-y-1">
              <div className="text-[11px] font-bold text-pink-900">
                {isEn
                  ? "MBPK Shirt Order — SMK Dato' Wan Mohd Saman"
                  : "Tempahan Baju MBPK SMK Dato' Wan Mohd Saman"}
              </div>
              <h1 className="text-lg font-bold text-slate-900">
                {isEn ? 'Shirt Orders are closed.' : 'Tempahan Baju telah ditutup.'}
              </h1>
              <p className="text-xs text-slate-600 leading-relaxed">
                {isEn
                  ? 'The shirt order deadline was 28/1/2027. This link no longer accepts new orders.'
                  : 'Tarikh akhir tempahan baju ialah pada 28/1/2027. Pautan ini tidak lagi berfungsi untuk menghantar tempahan baharu.'}
              </p>
            </div>
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/80 px-3 py-2 text-[11px] text-emerald-950 leading-relaxed">
              {isEn ? (
                <>
                  <strong>Note:</strong> For any inquiries, please contact{' '}
                  <strong>Cikgu Afiqah</strong> at{' '}
                </>
              ) : (
                <>
                  <strong>Nota:</strong> Sebarang pertanyaan boleh berhubung dengan{' '}
                  <strong>Cikgu Afiqah</strong> di talian{' '}
                </>
              )}
              <a
                href={WHATSAPP_AFIQAH_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-bold text-emerald-700 underline underline-offset-2 whitespace-nowrap"
              >
                <MessageCircle className="w-3 h-3 shrink-0" />
                0174689769
              </a>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-3 sm:space-y-4 w-full max-w-full overflow-x-clip">
      {/* Standalone Header Banner (no navigation links at all) */}
      {standalone && (
        <div className="no-print bg-white rounded-2xl border border-pink-200/80 shadow-xs overflow-hidden">
          <div className="h-1.5 w-full grid grid-cols-3">
            <div className="bg-[#0E5A36]" />
            <div className="bg-[#FACC15]" />
            <div className="bg-[#C81E1E]" />
          </div>
          <div className="px-3 py-2.5 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <LencanaSekolah size={36} />
              <div className="min-w-0">
                <div className="text-[11px] sm:text-sm font-bold text-slate-900 leading-tight truncate">
                  {SCHOOL_INFO.nama}
                </div>
                <div className="text-[10px] sm:text-[11px] font-semibold text-pink-800 truncate">
                  {isEn ? 'Special Education Integrated Programme (PPKI)' : SCHOOL_INFO.program}
                </div>
              </div>
            </div>
            {!isSignedIn && (
              <button
                type="button"
                onClick={onRequestLogin}
                className="inline-flex items-center gap-1 h-7 px-2.5 text-[10px] font-semibold text-pink-900 bg-pink-50 hover:bg-pink-100 border border-pink-200 rounded-lg whitespace-nowrap shrink-0"
                title={isEn ? 'For Teachers / Owner only' : 'Untuk Guru / Owner sahaja'}
              >
                <LogIn className="w-3 h-3 shrink-0" />
                Admin
              </button>
            )}
          </div>
        </div>
      )}

      {/* Title + Admin Actions + WhatsApp Note */}
      <div className="no-print space-y-2">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <h1 className="text-base sm:text-2xl font-bold text-pink-950 tracking-tight leading-snug">
            {isEn
              ? "MBPK Shirt Order — SMK Dato' Wan Mohd Saman"
              : "Tempahan Baju MBPK SMK Dato' Wan Mohd Saman"}
          </h1>

          {!standalone && canEdit && (
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => void handleCopyWarisLink()}
                className="inline-flex items-center gap-1 h-8 px-2.5 text-[11px] font-semibold text-pink-900 bg-white hover:bg-pink-50 border border-pink-200 rounded-lg shadow-xs whitespace-nowrap"
              >
                {copiedLink ? (
                  <Check className="w-3 h-3 text-emerald-700 shrink-0" />
                ) : (
                  <Copy className="w-3 h-3 text-pink-700 shrink-0" />
                )}
                {copiedLink
                  ? isEn
                    ? 'Copied'
                    : 'Disalin'
                  : isEn
                  ? 'Copy Parent Link'
                  : 'Salin Pautan Waris'}
              </button>
              <button
                type="button"
                onClick={openCatalogModal}
                className="inline-flex items-center gap-1 h-8 px-2.5 text-[11px] font-semibold text-white bg-[#9D174D] hover:bg-[#831843] rounded-lg shadow-xs whitespace-nowrap"
              >
                <PencilLine className="w-3 h-3 shrink-0" />
                {isEn ? 'Manage Shirt List' : 'Urus Senarai Baju'}
              </button>
            </div>
          )}
        </div>

        {/* Nota WhatsApp Cikgu Afiqah */}
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/85 px-3 py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[11px] sm:text-xs text-emerald-950">
          <p className="leading-snug">
            {isEn ? (
              <>
                <strong>Note:</strong> For any inquiries, please contact{' '}
                <strong>Cikgu Afiqah</strong> at{' '}
              </>
            ) : (
              <>
                <strong>Nota :</strong> Sebarang pertanyaan boleh berhubung dengan{' '}
                <strong>Cikgu Afiqah</strong> di talian{' '}
              </>
            )}
            <a
              href={WHATSAPP_AFIQAH_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="font-bold font-mono text-emerald-800 underline underline-offset-2 whitespace-nowrap"
            >
              0174689769
            </a>
            .
          </p>
          <a
            href={WHATSAPP_AFIQAH_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center gap-1.5 h-7 sm:h-8 px-2.5 rounded-lg bg-[#16A34A] hover:bg-[#15803D] text-white font-bold text-[11px] shadow-xs whitespace-nowrap shrink-0 self-start sm:self-center"
          >
            <MessageCircle className="w-3.5 h-3.5 shrink-0" />
            WhatsApp Cikgu Afiqah
          </a>
        </div>
      </div>

      {/* Countdown Banner — 28/1/2027 */}
      {isOrderClosed ? (
        <section className="no-print rounded-2xl border border-red-200 bg-red-50/90 px-3 py-2.5 shadow-xs flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-red-600 text-white flex items-center justify-center shrink-0">
            <Lock className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="text-xs font-bold text-red-950">
              {isEn ? 'Shirt Orders are closed.' : 'Tempahan Baju telah ditutup.'}
            </div>
            <div className="text-[10px] sm:text-[11px] text-red-800">
              {isEn
                ? 'The order deadline was 28/1/2027 (11:59 PM).'
                : 'Tarikh akhir tempahan ialah pada 28/1/2027 (11:59 malam).'}
            </div>
          </div>
        </section>
      ) : (
        <section className="no-print rounded-2xl border border-pink-200 bg-gradient-to-r from-[#9D174D] via-[#BE185D] to-[#DB2777] text-white px-3 py-2.5 sm:px-4 sm:py-3 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-lg bg-white/20 flex items-center justify-center shrink-0">
              <Clock className="w-4 h-4 text-white" />
            </div>
            <div className="min-w-0">
              <div className="text-[11px] sm:text-sm font-bold leading-tight">
                {isEn ? 'Shirt Order Deadline: 28/1/2027' : 'Tarikh Akhir Tempahan Baju: 28/1/2027'}
              </div>
              <div className="text-[10px] text-pink-100 leading-tight">
                {isEn
                  ? '11:59 PM · Open without signing in'
                  : '11:59 malam · Tempahan dibuka tanpa perlu log masuk'}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-4 gap-1.5 shrink-0">
            {[
              { value: countdown.days, label: isEn ? 'Days' : 'Hari' },
              { value: countdown.hours, label: isEn ? 'Hours' : 'Jam' },
              { value: countdown.minutes, label: isEn ? 'Mins' : 'Minit' },
              { value: countdown.seconds, label: isEn ? 'Secs' : 'Saat' },
            ].map((unit) => (
              <div
                key={unit.label}
                className="rounded-lg bg-white/18 border border-white/25 px-1.5 py-1 text-center"
              >
                <div className="text-sm sm:text-base font-extrabold font-mono tabular-nums leading-none">
                  {String(unit.value).padStart(2, '0')}
                </div>
                <div className="text-[8.5px] sm:text-[9.5px] font-semibold text-pink-100 mt-0.5 uppercase">
                  {unit.label}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* 1. Senarai Baju */}
      <section className="no-print bg-white rounded-2xl border border-pink-200/80 shadow-xs overflow-hidden">
        <div className="px-3 py-2.5 bg-gradient-to-r from-[#9D174D] to-[#DB2777] text-white flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <Shirt className="w-4 h-4 shrink-0" />
            <h2 className="text-xs sm:text-sm font-bold tracking-tight truncate">
              {isEn ? 'Shirt List, Sizes & Prices' : 'Senarai Baju, Saiz & Harga'}
            </h2>
          </div>
          {!standalone && canEdit && (
            <button
              type="button"
              onClick={openCatalogModal}
              className="text-[10px] font-semibold bg-white/20 hover:bg-white/30 px-2 py-1 rounded-lg whitespace-nowrap shrink-0"
            >
              {isEn ? 'Update' : 'Kemaskini'}
            </button>
          )}
        </div>

        <div className="p-2.5 sm:p-4 space-y-2.5">
          {(() => {
            const displayItems: BajuCatalogItem[] =
              catalogItems.length > 0
                ? catalogItems
                : PRESET_SHIRT_TYPES.map((name, i) => ({
                    id: `preset_${i}`,
                    namaBaju: name,
                    saiz: '',
                    harga: 0,
                    variants: [],
                    senaraiHarga: '',
                    catatan: '',
                  }));

            return (
              <>
                {catalogItems.length === 0 && !standalone && canEdit && (
                  <div className="rounded-xl border border-dashed border-pink-300 bg-pink-50/70 px-3 py-2 text-[11px] text-pink-950 flex flex-wrap items-center justify-between gap-2">
                    <span>
                      {isEn
                        ? 'Prices have not been set yet. Click to enter prices by size for each shirt.'
                        : 'Harga belum ditetapkan. Klik untuk masukkan harga mengikut saiz bagi setiap baju.'}
                    </span>
                    <button
                      type="button"
                      onClick={openCatalogModal}
                      className="inline-flex items-center gap-1 h-7 px-2.5 rounded-lg bg-[#9D174D] hover:bg-[#831843] text-white font-bold text-[10.5px] whitespace-nowrap"
                    >
                      <PencilLine className="w-3 h-3" />
                      {isEn ? 'Set Prices' : 'Tetapkan Harga'}
                    </button>
                  </div>
                )}

                <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2 sm:gap-3">
                  {displayItems.map((item, idx) => {
                    const vars = getItemVariants(item);
                    const theme = getShirtCardTheme(item.namaBaju);
                    const isLong = item.namaBaju.toLowerCase().includes('panjang');
                    const isShort = item.namaBaju.toLowerCase().includes('pendek');

                    return (
                      <div
                        key={item.id}
                        role={isOrderClosed ? undefined : 'button'}
                        tabIndex={isOrderClosed ? undefined : 0}
                        onClick={() => {
                          if (!isOrderClosed) openOrderModal(item.namaBaju);
                        }}
                        onKeyDown={(e) => {
                          if (!isOrderClosed && (e.key === 'Enter' || e.key === ' ')) {
                            e.preventDefault();
                            openOrderModal(item.namaBaju);
                          }
                        }}
                        className={`group rounded-2xl border shadow-xs overflow-hidden flex flex-col transition-all ${theme.card} ${
                          isOrderClosed
                            ? 'opacity-90'
                            : 'cursor-pointer hover:shadow-md hover:-translate-y-0.5 active:scale-[0.98]'
                        }`}
                      >
                        <div className={`h-1.5 w-full bg-gradient-to-r ${theme.bar}`} />

                        <div className="p-2 sm:p-3 flex-1 flex flex-col gap-2">
                          {/* Icon + Number + Sleeve tag */}
                          <div className="flex items-start justify-between gap-1.5">
                            <div
                              className={`w-7 h-7 sm:w-8 sm:h-8 rounded-xl flex items-center justify-center shadow-2xs shrink-0 ${theme.iconBox}`}
                            >
                              <Shirt className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                            </div>
                            <div className="flex flex-col items-end gap-0.5 min-w-0">
                              <span
                                className={`text-[9px] sm:text-[10px] font-mono font-bold px-1.5 py-0.5 rounded-md leading-none ${theme.num}`}
                              >
                                {String(idx + 1).padStart(2, '0')}
                              </span>
                              {(isLong || isShort) && (
                                <span
                                  className={`text-[8.5px] sm:text-[9px] font-bold px-1.5 py-0.5 rounded-md leading-none whitespace-nowrap ${theme.badge}`}
                                >
                                  {isLong
                                    ? isEn
                                      ? 'Long Sleeve'
                                      : 'L. Panjang'
                                    : isEn
                                    ? 'Short Sleeve'
                                    : 'L. Pendek'}
                                </span>
                              )}
                            </div>
                          </div>

                          {/* Nama Baju */}
                          <h3 className="text-[11px] sm:text-xs font-extrabold text-slate-900 leading-snug line-clamp-2 min-h-[2.2em]">
                            {item.namaBaju}
                          </h3>

                          {/* Saiz & Harga Mengikut Saiz */}
                          <div className="space-y-1 flex-1">
                            {vars.length > 0 ? (
                              vars.map((v) => (
                                <div
                                  key={v.id}
                                  className={`flex items-center justify-between gap-1 rounded-lg border px-1.5 sm:px-2 py-1 text-[9.5px] sm:text-[11px] ${theme.row}`}
                                >
                                  <span className="font-semibold text-slate-700 truncate">
                                    {v.saiz}
                                  </span>
                                  <span
                                    className={`font-mono font-extrabold tabular-nums shrink-0 ${theme.price}`}
                                  >
                                    {v.harga > 0 ? `RM${formatRm(v.harga)}` : '-'}
                                  </span>
                                </div>
                              ))
                            ) : item.harga > 0 ? (
                              <div
                                className={`flex items-center justify-between gap-1 rounded-lg border px-1.5 sm:px-2 py-1 text-[9.5px] sm:text-[11px] ${theme.row}`}
                              >
                                <span className="font-semibold text-slate-700 truncate">
                                  {item.saiz || 'S – 7XL'}
                                </span>
                                <span
                                  className={`font-mono font-extrabold tabular-nums shrink-0 ${theme.price}`}
                                >
                                  RM{formatRm(item.harga)}
                                </span>
                              </div>
                            ) : (
                              <div
                                className={`rounded-lg border border-dashed px-1.5 sm:px-2 py-1.5 text-center text-[9.5px] sm:text-[10px] text-slate-500 ${theme.row}`}
                              >
                                {isEn ? 'Size: S – 7XL' : 'Saiz: S – 7XL'}
                                <div className="text-[9px] text-slate-400">
                                  {isEn ? 'Price to be updated' : 'Harga akan dikemas kini'}
                                </div>
                              </div>
                            )}
                          </div>

                          {/* Catatan (if any) */}
                          {item.catatan && (
                            <p className="text-[9.5px] sm:text-[10px] text-slate-500 italic leading-snug line-clamp-2 pt-0.5">
                              {item.catatan}
                            </p>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            );
          })()}
        </div>
      </section>

      {/* 2. Prominent Button: Pembelian Baju */}
      <div className="no-print flex justify-center py-0.5">
        <button
          type="button"
          disabled={isOrderClosed}
          onClick={() => openOrderModal()}
          className={`w-full sm:w-auto inline-flex items-center justify-center gap-2 h-11 sm:h-12 px-6 text-xs sm:text-base font-bold rounded-2xl transition-all ${
            isOrderClosed
              ? 'bg-slate-200 text-slate-500 cursor-not-allowed border border-slate-300'
              : 'text-white bg-gradient-to-r from-[#BE185D] to-[#DB2777] hover:from-[#9D174D] hover:to-[#BE185D] shadow-md hover:shadow-lg active:scale-[0.99]'
          }`}
        >
          {isOrderClosed ? (
            <Lock className="w-4 h-4 sm:w-5 sm:h-5 shrink-0" />
          ) : (
            <ShoppingBag className="w-4 h-4 sm:w-5 sm:h-5 shrink-0" />
          )}
          {isOrderClosed
            ? isEn
              ? 'Shirt Orders are closed.'
              : 'Tempahan Baju telah ditutup.'
            : isEn
            ? 'Order Shirts'
            : 'Pembelian Baju'}
        </button>
      </div>

      {/* 3. Senarai Nama Murid */}
      <section className="no-print bg-white rounded-2xl border border-pink-200/80 shadow-xs overflow-hidden">
        <div className="px-3 py-2.5 border-b border-pink-100 bg-pink-50/50 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ReceiptText className="w-4 h-4 text-pink-700 shrink-0" />
            <h2 className="text-xs sm:text-sm font-bold text-pink-950">
              {isEn ? 'Student Order List' : 'Senarai Nama Murid'}
            </h2>
            <span className="text-[10px] font-mono font-bold text-pink-700 bg-pink-100 px-1.5 py-0.5 rounded-md">
              {orders.length}
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <div className="relative flex-1 sm:w-48">
              <Search className="w-3.5 h-3.5 text-pink-500 absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={isEn ? 'Search student / invoice...' : 'Cari murid / invois...'}
                className="w-full h-8 pl-7 pr-6 text-[11px] bg-white border border-pink-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-pink-400/40"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 text-slate-400"
                  aria-label={isEn ? 'Clear search' : 'Kosongkan carian'}
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>

            {!standalone && canEdit && orders.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  exportBajuOrdersExcel(orders, isAdmin);
                  onToast(
                    isEn
                      ? 'Shirt Orders Excel file downloaded.'
                      : 'Fail Excel Senarai Pembelian Baju dimuat turun.'
                  );
                }}
                className="inline-flex items-center gap-1 h-8 px-2.5 text-[11px] font-semibold text-emerald-900 bg-white hover:bg-emerald-50 border border-emerald-200 rounded-lg whitespace-nowrap shrink-0"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                Excel
              </button>
            )}
          </div>
        </div>

        {/* Mobile Cards (iPhone & Android optimized) */}
        <div className="md:hidden divide-y divide-slate-100">
          {filteredOrders.length === 0 ? (
            <div className="py-6 px-3 text-center text-[11px] text-slate-500">
              {isEn ? 'No shirt orders yet.' : 'Belum ada rekod pembelian baju.'}
            </div>
          ) : (
            filteredOrders.map((order, idx) => {
              const displayPhone = getDisplayPhone(order);
              const waUrl = displayPhone ? buildWhatsAppUrl(displayPhone, order.namaMurid) : null;
              return (
                <div key={order.id} className="p-3 space-y-1.5 text-[11px]">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-bold text-slate-900 leading-tight">
                        <span className="font-mono text-pink-700 mr-1">{idx + 1}.</span>
                        {order.namaMurid}
                      </div>
                      <div className="text-[10px] text-slate-500 font-mono mt-0.5">
                        {order.noInvois} · {formatTarikhPendek(order.tarikh)}
                      </div>
                    </div>
                    <span
                      className={`px-1.5 py-0.5 rounded border text-[9.5px] font-bold whitespace-nowrap shrink-0 ${statusBadgeClass(
                        order.status
                      )}`}
                    >
                      {order.status}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-1 text-[10.5px] text-slate-700">
                    <span className="truncate">
                      {isEn ? 'Parent: ' : 'Waris: '}
                      <strong className="text-slate-900">{order.namaWaris}</strong>
                    </span>
                    {displayPhone ? (
                      waUrl ? (
                        <a
                          href={waUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-0.5 font-mono font-bold text-emerald-700 underline underline-offset-2"
                        >
                          <MessageCircle className="w-3 h-3 shrink-0" />
                          {displayPhone}
                        </a>
                      ) : (
                        <span className="font-mono text-slate-600">{displayPhone}</span>
                      )
                    ) : (
                      <span className="inline-flex items-center gap-0.5 text-[10px] text-slate-400">
                        <Lock className="w-2.5 h-2.5" />
                        {isEn ? 'Phone hidden' : 'No. tel disorok'}
                      </span>
                    )}
                  </div>

                  <div className="rounded-lg bg-slate-50 border border-slate-100 px-2 py-1 space-y-0.5 text-[10.5px]">
                    {order.items.map((it) => (
                      <div key={it.id} className="flex items-center justify-between gap-2">
                        <span className="text-slate-800 truncate">
                          <strong>{it.jenisBaju}</strong>
                          {it.saiz ? ` (${it.saiz})` : ''} × {it.kuantiti}
                        </span>
                        <span className="font-mono text-slate-700 tabular-nums shrink-0">
                          RM{formatRm(it.jumlah)}
                        </span>
                      </div>
                    ))}
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-0.5">
                    <div className="font-mono font-extrabold text-xs text-pink-950 tabular-nums">
                      RM {formatRm(order.jumlahBayaran)}
                    </div>
                    <div className="flex items-center gap-1">
                      {!standalone && canEdit && (
                        <select
                          value={order.status}
                          onChange={(e) =>
                            void handleStatusChange(order.id, e.target.value as BajuOrderStatus)
                          }
                          className="h-7 text-[10px] font-semibold px-1.5 rounded-md border border-slate-200 bg-white"
                        >
                          {BAJU_ORDER_STATUSES.map((st) => (
                            <option key={st} value={st}>
                              {st}
                            </option>
                          ))}
                        </select>
                      )}
                      <button
                        type="button"
                        onClick={() => setActiveInvoice(order)}
                        className="inline-flex items-center gap-1 h-7 px-2 text-[10px] font-bold text-pink-800 bg-pink-50 border border-pink-200 rounded-md"
                      >
                        <ImageIcon className="w-3 h-3" />
                        {isEn ? 'Invoice' : 'Invois'}
                      </button>
                      {!standalone && isAdmin && (
                        <>
                          <button
                            type="button"
                            onClick={() => openEditOrderModal(order)}
                            className="h-7 w-7 inline-flex items-center justify-center text-amber-800 bg-amber-50 border border-amber-200 rounded-md"
                            aria-label={isEn ? 'Edit order' : 'Edit tempahan'}
                            title={isEn ? 'Edit (Owner only)' : 'Edit (Owner sahaja)'}
                          >
                            <PencilLine className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDeleteOrder(order.id)}
                            className="h-7 w-7 inline-flex items-center justify-center text-red-600 bg-red-50 border border-red-100 rounded-md"
                            aria-label={isEn ? 'Delete' : 'Padam'}
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Desktop Table */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full min-w-[700px] border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 text-slate-700 border-b border-slate-200">
                <th className="py-2 px-2.5 text-center font-bold w-10">{isEn ? 'No.' : 'Bil'}</th>
                <th className="py-2 px-2.5 text-left font-bold w-32">
                  {isEn ? 'Invoice / Date' : 'No. Invois / Tarikh'}
                </th>
                <th className="py-2 px-2.5 text-left font-bold">
                  {isEn ? 'Student Name' : 'Nama Murid'}
                </th>
                <th className="py-2 px-2.5 text-left font-bold">
                  {isEn ? 'Parent / Phone' : 'Waris / No. Tel'}
                </th>
                <th className="py-2 px-2.5 text-left font-bold">
                  {isEn ? 'Shirt Details' : 'Butiran Baju'}
                </th>
                <th className="py-2 px-2.5 text-right font-bold w-24">
                  {isEn ? 'Total (RM)' : 'Jumlah (RM)'}
                </th>
                <th className="py-2 px-2.5 text-center font-bold w-28">Status</th>
                <th className="py-2 px-2.5 text-center font-bold w-28">
                  {isEn ? 'Action' : 'Tindakan'}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredOrders.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-slate-500">
                    {isEn ? 'No shirt orders yet.' : 'Belum ada rekod pembelian baju.'}
                  </td>
                </tr>
              ) : (
                filteredOrders.map((order, idx) => {
                  const displayPhone = getDisplayPhone(order);
                  const waUrl = displayPhone
                    ? buildWhatsAppUrl(displayPhone, order.namaMurid)
                    : null;
                  return (
                    <tr key={order.id} className="hover:bg-pink-50/30 align-top">
                      <td className="py-2.5 px-2.5 text-center font-mono text-slate-500">
                        {idx + 1}
                      </td>
                      <td className="py-2.5 px-2.5">
                        <div className="font-mono font-bold text-pink-900">{order.noInvois}</div>
                        <div className="text-[11px] font-mono text-slate-500">
                          {formatTarikhPendek(order.tarikh)}
                        </div>
                      </td>
                      <td className="py-2.5 px-2.5 font-bold text-slate-900">{order.namaMurid}</td>
                      <td className="py-2.5 px-2.5">
                        <div className="font-medium text-slate-800">{order.namaWaris}</div>
                        {displayPhone ? (
                          waUrl ? (
                            <a
                              href={waUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-[11px] font-mono font-bold text-emerald-700 hover:text-emerald-900 underline underline-offset-2"
                            >
                              <MessageCircle className="w-3 h-3 shrink-0" />
                              {displayPhone}
                            </a>
                          ) : (
                            <div className="text-[11px] font-mono text-slate-500">
                              {displayPhone}
                            </div>
                          )
                        ) : (
                          <div className="inline-flex items-center gap-1 text-[10.5px] text-slate-400">
                            <Lock className="w-3 h-3 shrink-0" />
                            {isEn ? 'Hidden (Admin only)' : 'Disorok (Admin sahaja)'}
                          </div>
                        )}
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
                            className={`text-[11px] font-semibold px-2 py-1 rounded-lg border ${statusBadgeClass(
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
                            className="p-1.5 text-pink-700 hover:bg-pink-100 rounded-lg"
                            title="Lihat / Jana PNG / JPEG / Cetak Invois"
                          >
                            <Printer className="w-3.5 h-3.5" />
                          </button>
                          {!standalone && isAdmin && (
                            <>
                              <button
                                type="button"
                                onClick={() => openEditOrderModal(order)}
                                className="p-1.5 text-amber-800 hover:bg-amber-50 rounded-lg"
                                title={isEn ? 'Edit order (Owner only)' : 'Edit tempahan (Owner sahaja)'}
                                aria-label={isEn ? 'Edit order' : 'Edit tempahan'}
                              >
                                <PencilLine className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleDeleteOrder(order.id)}
                                className="p-1.5 text-red-600 hover:bg-red-50 rounded-lg"
                                title="Padam (Owner sahaja)"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </>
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
      </section>

      {/* 4. Rumusan Pembelian — Owner Sahaja */}
      {isAdmin && (
        <section className="no-print bg-white rounded-2xl border border-pink-200/80 shadow-xs p-3 sm:p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <h2 className="text-xs sm:text-sm font-bold text-pink-950">
                {isEn ? 'Purchase Summary' : 'Rumusan Pembelian'}
              </h2>
              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-pink-100 text-pink-900 text-[9.5px] font-bold">
                <Lock className="w-2.5 h-2.5" />
                {isEn ? 'Owner Only' : 'Owner Sahaja'}
              </span>
            </div>

            {summary.breakdown.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => void handleCopySupplierSummary()}
                  className="inline-flex items-center gap-1 h-7 px-2.5 text-[11px] font-semibold text-pink-900 bg-pink-50 hover:bg-pink-100 border border-pink-200 rounded-lg"
                >
                  {copiedSupplier ? (
                    <Check className="w-3 h-3 text-emerald-700" />
                  ) : (
                    <Copy className="w-3 h-3 text-pink-700" />
                  )}
                  {copiedSupplier
                    ? isEn
                      ? 'Copied'
                      : 'Disalin'
                    : isEn
                    ? 'Copy Supplier'
                    : 'Salin Pengedar'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    exportBajuSupplierSummaryExcel(orders);
                    onToast(
                      isEn
                        ? 'Supplier Summary Excel file downloaded.'
                        : 'Fail Excel Rumusan Pengedar dimuat turun.'
                    );
                  }}
                  className="inline-flex items-center gap-1 h-7 px-2.5 text-[11px] font-semibold text-emerald-900 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg"
                >
                  <FileSpreadsheet className="w-3 h-3 text-emerald-700" />
                  Excel
                </button>
                <button
                  type="button"
                  onClick={() => setSupplierPrintOpen(true)}
                  className="inline-flex items-center gap-1 h-7 px-2.5 text-[11px] font-bold text-white bg-[#9D174D] hover:bg-[#831843] rounded-lg"
                >
                  <Printer className="w-3 h-3" />
                  {isEn ? 'Print' : 'Cetak'}
                </button>
              </div>
            )}
          </div>

          <div className="grid grid-cols-3 gap-2">
            <div className="rounded-xl bg-pink-50/70 border border-pink-200/70 px-2.5 py-2">
              <div className="text-[10px] font-semibold text-pink-800 truncate">
                {isEn ? 'Buyers' : 'Pembeli'}
              </div>
              <div className="text-base sm:text-xl font-bold font-mono tabular-nums text-pink-950">
                {summary.orderCount}
              </div>
            </div>
            <div className="rounded-xl bg-fuchsia-50/70 border border-fuchsia-200/70 px-2.5 py-2">
              <div className="text-[10px] font-semibold text-fuchsia-800 truncate">
                {isEn ? 'Pieces' : 'Helai'}
              </div>
              <div className="text-base sm:text-xl font-bold font-mono tabular-nums text-fuchsia-950">
                {summary.totalPieces}
              </div>
            </div>
            <div className="rounded-xl bg-emerald-50/70 border border-emerald-200/70 px-2.5 py-2">
              <div className="text-[10px] font-semibold text-emerald-800 truncate">
                {isEn ? 'Total' : 'Jumlah'}
              </div>
              <div className="text-sm sm:text-xl font-bold font-mono tabular-nums text-emerald-950">
                RM{formatRm(summary.totalAmount)}
              </div>
            </div>
          </div>

          {summary.breakdown.length > 0 && (
            <div className="overflow-x-auto border border-pink-100 rounded-xl">
              <table className="w-full min-w-[460px] border-collapse text-[11px] sm:text-xs">
                <thead>
                  <tr className="bg-pink-50 text-pink-950 border-b border-pink-100">
                    <th className="py-2 px-2 text-center font-bold w-8">{isEn ? 'No.' : 'Bil'}</th>
                    <th className="py-2 px-2 text-left font-bold">
                      {isEn ? 'Shirt Type' : 'Jenis Baju'}
                    </th>
                    <th className="py-2 px-2 text-center font-bold w-16">
                      {isEn ? 'Size' : 'Saiz'}
                    </th>
                    <th className="py-2 px-2 text-right font-bold w-24">
                      {isEn ? 'Unit Price' : 'Harga/Unit'}
                    </th>
                    <th className="py-2 px-2 text-center font-bold w-16">Qty</th>
                    <th className="py-2 px-2 text-right font-bold w-24">
                      {isEn ? 'Total' : 'Jumlah'}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-pink-100">
                  {summary.breakdown.map((row, idx) => (
                    <tr key={`${row.jenisBaju}_${row.saiz}_${row.harga.toFixed(2)}`}>
                      <td className="py-1.5 px-2 text-center font-mono text-slate-500">
                        {idx + 1}
                      </td>
                      <td className="py-1.5 px-2 font-semibold text-slate-900">{row.jenisBaju}</td>
                      <td className="py-1.5 px-2 text-center text-slate-700">{row.saiz}</td>
                      <td className="py-1.5 px-2 text-right font-mono tabular-nums text-slate-700">
                        RM{formatRm(row.harga)}
                      </td>
                      <td className="py-1.5 px-2 text-center font-mono font-bold text-pink-900 tabular-nums">
                        {row.kuantiti}
                      </td>
                      <td className="py-1.5 px-2 text-right font-mono font-bold text-slate-900 tabular-nums">
                        RM{formatRm(row.jumlah)}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="bg-pink-50/90 border-t-2 border-pink-200 font-bold text-pink-950">
                    <td colSpan={4} className="py-2 px-2 text-right uppercase">
                      {isEn ? 'Grand Total' : 'Jumlah Keseluruhan'}
                    </td>
                    <td className="py-2 px-2 text-center font-mono tabular-nums">
                      {summary.totalPieces}
                    </td>
                    <td className="py-2 px-2 text-right font-mono tabular-nums">
                      RM{formatRm(summary.totalAmount)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
        </section>
      )}

      {/* Autocomplete datalist */}
      <datalist id="baju-student-list">
        {studentNames.map((n) => (
          <option key={n} value={n} />
        ))}
      </datalist>

      {/* MODAL 1: Borang Pembelian Baju (Format Invois — Tiada Kelas, Kuantiti Boleh Dikosongkan, Simpan & Jana PNG/JPEG) */}
      {orderModalOpen && (
        <div className="no-print fixed inset-0 z-50 bg-black/55 backdrop-blur-xs p-2 sm:p-4 overflow-y-auto flex items-start justify-center">
          <form
            onSubmit={(e) => void handleSubmitOrder(e)}
            className="w-full max-w-2xl bg-white rounded-2xl shadow-2xl border border-pink-200 overflow-hidden my-auto max-h-[94dvh] flex flex-col"
          >
            <div className="h-1.5 w-full grid grid-cols-3 shrink-0">
              <div className="bg-[#0E5A36]" />
              <div className="bg-[#FACC15]" />
              <div className="bg-[#C81E1E]" />
            </div>

            {/* Header */}
            <div className="px-3.5 py-3 border-b border-slate-200 flex items-start justify-between gap-2 bg-slate-50/70 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <LencanaSekolah size={38} />
                <div className="min-w-0">
                  <div className="text-[11px] sm:text-sm font-bold text-slate-900 leading-tight truncate">
                    {editingOrder
                      ? isEn
                        ? 'EDIT SHIRT ORDER'
                        : 'EDIT TEMPAHAN BAJU'
                      : isEn
                      ? 'MBPK SHIRT ORDER INVOICE'
                      : 'INVOIS TEMPAHAN BAJU MBPK'}
                  </div>
                  <div className="text-[10px] sm:text-[11px] text-pink-800 font-semibold truncate">
                    {editingOrder
                      ? `${isEn ? 'Owner edit mode' : 'Mod kemaskini Owner'} · ${SCHOOL_INFO.namaRingkas}`
                      : SCHOOL_INFO.namaRingkas}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setOrderModalOpen(false);
                  setEditingOrder(null);
                }}
                className="p-1 text-slate-400 hover:text-slate-700 rounded-lg shrink-0"
                aria-label={isEn ? 'Close form' : 'Tutup borang'}
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Scrollable Body */}
            <div className="p-3.5 sm:p-5 space-y-3 overflow-y-auto text-[11px] sm:text-xs">
              <div className="grid grid-cols-2 gap-2 text-[10.5px] bg-pink-50/70 border border-pink-100 rounded-xl p-2.5">
                <div>
                  <span className="text-slate-500">{isEn ? 'Invoice No.: ' : 'No. Invois: '}</span>
                  <span className="font-mono font-bold text-pink-900">{noInvois}</span>
                </div>
                <div className="text-right">
                  <span className="text-slate-500">{isEn ? 'Date: ' : 'Tarikh: '}</span>
                  <span className="font-mono font-semibold text-slate-800">
                    {formatTarikhPendek(tarikh)}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div className="sm:col-span-2">
                  <label className="block font-bold text-slate-700 mb-1">
                    {isEn ? 'Student Name' : 'Nama Murid'} <span className="text-red-600">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    list="baju-student-list"
                    value={namaMurid}
                    onChange={(e) => setNamaMurid(e.target.value)}
                    placeholder={isEn ? 'Student full name' : 'Nama penuh murid'}
                    className="w-full h-9 px-3 border border-slate-300 rounded-xl uppercase text-xs focus:outline-none focus:ring-2 focus:ring-pink-400/50"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    {isEn ? 'Parent / Guardian Name' : 'Nama Waris'}{' '}
                    <span className="text-red-600">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={namaWaris}
                    onChange={(e) => setNamaWaris(e.target.value)}
                    placeholder={isEn ? 'Mother / father / guardian name' : 'Nama ibu / ayah / penjaga'}
                    className="w-full h-9 px-3 border border-slate-300 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-pink-400/50"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    {isEn ? 'Parent Phone No.' : 'No. Telefon Waris'}{' '}
                    <span className="text-red-600">*</span>
                  </label>
                  <input
                    type="tel"
                    required
                    value={noTelefon}
                    onChange={(e) => setNoTelefon(e.target.value)}
                    placeholder={isEn ? 'Example: 0123456789' : 'Contoh: 0123456789'}
                    className="w-full h-9 px-3 border border-slate-300 rounded-xl font-mono text-xs focus:outline-none focus:ring-2 focus:ring-pink-400/50"
                  />
                  <div className="text-[9.5px] text-slate-500 mt-0.5 flex items-center gap-1">
                    <Lock className="w-2.5 h-2.5" />
                    {isEn
                      ? 'Phone number is hidden on the public view.'
                      : 'No. telefon disorokkan pada paparan umum.'}
                  </div>
                </div>
              </div>

              {/* Butiran Pembelian Baju */}
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <div>
                    <span className="font-bold text-pink-950">
                      {isEn ? 'Shirt Order Details' : 'Butiran Pembelian Baju'}
                    </span>
                    <p className="text-[10px] text-slate-500">
                      {isEn
                        ? 'Tick shirt types & size (S to 7XL). Price is calculated automatically by shirt, size & quantity.'
                        : 'Tick jenis baju & saiz (S hingga 7XL). Harga dikira automatik mengikut jenis baju, saiz & kuantiti.'}
                    </p>
                  </div>
                  {selectedLineItems.length > 0 && (
                    <span className="px-2 py-0.5 rounded-lg bg-pink-100 text-pink-900 font-bold text-[10px] font-mono">
                      {invoiceTotalPieces} {isEn ? 'pcs selected' : 'helai dipilih'}
                    </span>
                  )}
                </div>

                <div className="space-y-2">
                  {modalShirtTypes.map((shirtName, idx) => {
                    const sel = shirtSelections[shirtName];
                    const isChecked = Boolean(sel?.checked);
                    const rowSizeKeys = [
                      ...ALL_SHIRT_SIZES,
                      ...Object.keys(sel?.sizes || {}).filter((k) => !ALL_SHIRT_SIZES.includes(k)),
                    ];
                    const pickedSizes = isChecked
                      ? rowSizeKeys.filter((sz) => Boolean(sel?.sizes?.[sz]))
                      : [];
                    const shirtSubtotal = pickedSizes.reduce((sum, sz) => {
                      const d = sel.sizes[sz];
                      const liveP = lookupShirtPrice(shirtName, sz, catalogItems);
                      const p = liveP !== null ? liveP : parsePrice(d.hargaStr);
                      return roundRm(sum + parseQty(d.kuantitiStr) * p);
                    }, 0);

                    return (
                      <div
                        key={shirtName}
                        className={`rounded-xl border transition-all overflow-hidden ${
                          isChecked
                            ? 'border-pink-400 bg-pink-50/60 shadow-2xs'
                            : 'border-slate-200 bg-white hover:border-pink-200'
                        }`}
                      >
                        {/* Shirt Checkbox Row */}
                        <button
                          type="button"
                          onClick={() => handleToggleShirt(shirtName)}
                          className="w-full px-2.5 py-2 flex items-center justify-between gap-2 text-left"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              className={`w-4.5 h-4.5 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                                isChecked
                                  ? 'bg-[#BE185D] border-[#BE185D] text-white'
                                  : 'bg-white border-slate-300'
                              }`}
                            >
                              {isChecked && <Check className="w-3 h-3 stroke-[3]" />}
                            </span>
                            <span className="text-[11px] sm:text-xs font-bold text-slate-900 leading-tight">
                              <span className="font-mono text-pink-700 mr-1">{idx + 1}.</span>
                              {shirtName}
                            </span>
                          </div>
                          {isChecked && pickedSizes.length > 0 && (
                            <span className="font-mono font-bold text-[10.5px] text-pink-900 tabular-nums shrink-0">
                              RM{formatRm(shirtSubtotal)}
                            </span>
                          )}
                        </button>

                        {/* Expanded S–7XL Tick Grid & Quantities */}
                        {isChecked && (
                          <div className="px-2.5 pb-2.5 pt-1 border-t border-pink-200/70 space-y-2 bg-white/70">
                            <div className="text-[10px] font-bold text-pink-900">
                              {isEn
                                ? 'Select 1 Size Only (S to 7XL):'
                                : 'Pilih 1 Saiz Sahaja (S hingga 7XL):'}
                            </div>
                            <div className="grid grid-cols-5 gap-1">
                              {ALL_SHIRT_SIZES.map((sz) => {
                                const szActive = Boolean(sel?.sizes?.[sz]);
                                const szCatalogPrice = lookupShirtPrice(
                                  shirtName,
                                  sz,
                                  catalogItems
                                );
                                return (
                                  <button
                                    key={sz}
                                    type="button"
                                    onClick={() => handleToggleShirtSize(shirtName, sz)}
                                    className={`py-1 px-1 rounded-lg border text-center transition-all flex flex-col items-center justify-center leading-tight ${
                                      szActive
                                        ? 'bg-[#9D174D] border-[#9D174D] text-white shadow-2xs'
                                        : 'bg-white border-slate-200 text-slate-700 hover:border-pink-300'
                                    }`}
                                  >
                                    <span className="inline-flex items-center gap-0.5 text-[10.5px] font-bold">
                                      {szActive && <Check className="w-2.5 h-2.5 stroke-[3] shrink-0" />}
                                      {sz}
                                    </span>
                                    {szCatalogPrice !== null && (
                                      <span
                                        className={`text-[8.5px] font-mono tabular-nums ${
                                          szActive ? 'text-pink-100' : 'text-slate-400'
                                        }`}
                                      >
                                        RM{formatRm(szCatalogPrice)}
                                      </span>
                                    )}
                                  </button>
                                );
                              })}
                            </div>

                            {/* Selected Sizes: Quantity & Auto Price */}
                            {pickedSizes.length === 0 ? (
                              <div className="text-[10px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2 py-1">
                                {isEn ? 'Please select 1 size above.' : 'Sila pilih 1 saiz di atas.'}
                              </div>
                            ) : (
                              <div className="space-y-1.5 pt-0.5">
                                {pickedSizes.map((sz) => {
                                  const szDraft = sel.sizes[sz];
                                  const liveCatalogPrice = lookupShirtPrice(
                                    shirtName,
                                    sz,
                                    catalogItems
                                  );
                                  const unitPrice =
                                    liveCatalogPrice !== null
                                      ? liveCatalogPrice
                                      : parsePrice(szDraft.hargaStr);
                                  const qty = parseQty(szDraft.kuantitiStr);
                                  const lineAmt = roundRm(qty * unitPrice);

                                  return (
                                    <div
                                      key={sz}
                                      className="flex flex-wrap items-center justify-between gap-1.5 rounded-lg bg-pink-50/80 border border-pink-200/80 px-2 py-1.5"
                                    >
                                      <div className="flex items-center gap-1.5 min-w-0">
                                        <span className="px-1.5 py-0.5 rounded bg-[#9D174D] text-white font-bold text-[10px] font-mono shrink-0">
                                          {sz}
                                        </span>
                                        <span className="text-[10px] text-slate-600">Qty:</span>
                                        <input
                                          type="text"
                                          inputMode="numeric"
                                          pattern="[0-9]*"
                                          value={szDraft.kuantitiStr}
                                          onChange={(e) => {
                                            const cleaned = e.target.value.replace(/[^0-9]/g, '');
                                            handleSizeFieldChange(
                                              shirtName,
                                              sz,
                                              'kuantitiStr',
                                              cleaned
                                            );
                                          }}
                                          placeholder="Qty"
                                          className="w-12 h-7 px-1 text-center font-mono font-bold bg-white border border-slate-300 rounded-md text-[11px]"
                                        />
                                        {liveCatalogPrice !== null ? (
                                          <span className="text-[10px] font-mono text-slate-600 tabular-nums whitespace-nowrap">
                                            × RM{formatRm(liveCatalogPrice)}
                                          </span>
                                        ) : (
                                          <div className="inline-flex items-center gap-0.5">
                                            <span className="text-[9.5px] text-slate-500">× RM</span>
                                            <input
                                              type="text"
                                              inputMode="decimal"
                                              value={szDraft.hargaStr}
                                              onChange={(e) => {
                                                const cleaned = e.target.value.replace(
                                                  /[^0-9.]/g,
                                                  ''
                                                );
                                                handleSizeFieldChange(
                                                  shirtName,
                                                  sz,
                                                  'hargaStr',
                                                  cleaned
                                                );
                                              }}
                                              placeholder="0.00"
                                              className="w-14 h-7 px-1 text-right font-mono bg-white border border-amber-300 rounded-md text-[10.5px]"
                                            />
                                          </div>
                                        )}
                                      </div>

                                      <div className="flex items-center gap-1.5 ml-auto">
                                        <span className="font-mono font-bold text-[11px] text-pink-950 tabular-nums">
                                          RM {formatRm(lineAmt)}
                                        </span>
                                        <button
                                          type="button"
                                          onClick={() => handleToggleShirtSize(shirtName, sz)}
                                          className="p-0.5 text-slate-400 hover:text-red-600 rounded"
                                          aria-label={`Buang saiz ${sz}`}
                                        >
                                          <X className="w-3.5 h-3.5" />
                                        </button>
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* Live Summary of Ticked Items */}
                {selectedLineItems.length > 0 && (
                  <div className="rounded-xl border border-pink-200 bg-pink-50/60 p-2.5 space-y-1">
                    <div className="text-[10px] font-bold uppercase text-pink-900">
                      {isEn
                        ? `Selection Summary (${selectedLineItems.length} item · ${invoiceTotalPieces} pcs)`
                        : `Ringkasan Pilihan (${selectedLineItems.length} item · ${invoiceTotalPieces} helai)`}
                    </div>
                    <div className="space-y-0.5 text-[10.5px]">
                      {selectedLineItems.map((it) => (
                        <div key={it.id} className="flex items-center justify-between gap-2">
                          <span className="text-slate-800 truncate">
                            {it.jenisBaju} (<strong>{it.saiz}</strong>) × {it.qty}
                          </span>
                          <span className="font-mono font-semibold text-pink-950 tabular-nums shrink-0">
                            RM {formatRm(it.lineTotal)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Status (Owner edit mode only) */}
              {editingOrder && (
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    {isEn ? 'Order Status' : 'Status Pesanan'}
                  </label>
                  <select
                    value={orderStatus}
                    onChange={(e) => setOrderStatus(e.target.value as BajuOrderStatus)}
                    className="w-full sm:w-56 h-9 px-3 border border-slate-300 rounded-xl bg-white text-xs font-semibold"
                  >
                    {BAJU_ORDER_STATUSES.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* Catatan & Jumlah */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 items-end">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    {isEn ? 'Notes (Optional)' : 'Catatan (Pilihan)'}
                  </label>
                  <input
                    type="text"
                    value={catatan}
                    onChange={(e) => setCatatan(e.target.value)}
                    placeholder={
                      isEn
                        ? 'Example: Sports house colour / other notes'
                        : 'Contoh: Warna rumah sukan / catatan lain'
                    }
                    className="w-full h-9 px-3 border border-slate-300 rounded-xl text-xs"
                  />
                </div>
                <div className="rounded-xl bg-slate-900 text-white px-3.5 py-2.5 flex items-center justify-between gap-2">
                  <div>
                    <div className="text-[10px] font-bold uppercase tracking-wide text-slate-300">
                      {isEn ? 'Total Payment' : 'Jumlah Bayaran'}
                    </div>
                    <div className="text-[9.5px] text-slate-400 font-mono">
                      {invoiceTotalPieces} {isEn ? 'pcs' : 'helai'}
                    </div>
                  </div>
                  <span className="text-lg font-extrabold font-mono text-amber-300 tabular-nums">
                    RM {formatRm(invoiceTotal)}
                  </span>
                </div>
              </div>
            </div>

            {/* Footer Action Buttons */}
            <div className="px-3.5 py-3 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-end gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setOrderModalOpen(false);
                  setEditingOrder(null);
                }}
                className="h-9 px-3 text-[11px] font-semibold text-slate-700 bg-white border border-slate-300 rounded-xl"
              >
                {editingOrder
                  ? isEn
                    ? 'Close'
                    : 'Tutup'
                  : isEn
                  ? 'Cancel'
                  : 'Batal'}
              </button>
              <button
                type="button"
                disabled={savingOrder}
                onClick={(e) => void handleSubmitOrder(e, 'png')}
                className="inline-flex items-center gap-1 h-9 px-3 text-[11px] font-bold text-white bg-sky-700 hover:bg-sky-800 rounded-xl disabled:opacity-60"
              >
                <Download className="w-3.5 h-3.5" />
                {savingOrder ? '...' : isEn ? 'Save & PNG' : 'Simpan & PNG'}
              </button>
              <button
                type="button"
                disabled={savingOrder}
                onClick={(e) => void handleSubmitOrder(e, 'jpeg')}
                className="inline-flex items-center gap-1 h-9 px-3 text-[11px] font-bold text-white bg-emerald-700 hover:bg-emerald-800 rounded-xl disabled:opacity-60"
              >
                <ImageIcon className="w-3.5 h-3.5" />
                {savingOrder ? '...' : isEn ? 'Save & JPEG' : 'Simpan & JPEG'}
              </button>
              <button
                type="submit"
                disabled={savingOrder}
                className="inline-flex items-center gap-1 h-9 px-4 text-[11px] font-bold text-white bg-[#9D174D] hover:bg-[#831843] rounded-xl shadow-xs disabled:opacity-60"
              >
                <Save className="w-3.5 h-3.5" />
                {savingOrder
                  ? isEn
                    ? 'Saving...'
                    : 'Menyimpan...'
                  : editingOrder
                  ? isEn
                    ? 'Save Changes'
                    : 'Simpan Perubahan'
                  : isEn
                  ? 'Save Invoice'
                  : 'Simpan Invois'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL 2: Urus Senarai Baju (Pelbagai Saiz Mengikut Harga!) */}
      {catalogModalOpen && (
        <div className="no-print fixed inset-0 z-50 bg-black/55 backdrop-blur-xs p-2 sm:p-4 overflow-y-auto flex items-start justify-center">
          <div className="w-full max-w-2xl bg-white rounded-2xl shadow-2xl border border-pink-200 overflow-hidden my-auto max-h-[94dvh] flex flex-col">
            <div className="px-4 py-3 bg-gradient-to-r from-[#9D174D] to-[#DB2777] text-white flex items-center justify-between shrink-0">
              <h3 className="text-xs sm:text-sm font-bold">
                Urus Senarai Baju, Pelbagai Saiz &amp; Harga
              </h3>
              <button
                type="button"
                onClick={() => setCatalogModalOpen(false)}
                className="p-1 hover:bg-white/20 rounded-lg"
                aria-label="Tutup"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3.5 sm:p-4 space-y-3 overflow-y-auto text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-pink-50 border border-pink-200 px-3 py-2 text-[10.5px] text-pink-950">
                <span>
                  Tip: Masukkan julat saiz seperti <strong>S - XL</strong>, <strong>2XL - 4XL</strong>, <strong>5XL - 7XL</strong> supaya harga naik automatik bila waris tick saiz.
                </span>
                <button
                  type="button"
                  onClick={handleLoadPresetCatalog}
                  className="inline-flex items-center gap-1 h-7 px-2.5 rounded-lg bg-[#9D174D] hover:bg-[#831843] text-white font-bold text-[10.5px] whitespace-nowrap shrink-0"
                >
                  <Plus className="w-3 h-3" />
                  Muatkan 6 Jenis Baju Asal
                </button>
              </div>
              {draftCatalog.map((row, idx) => (
                <div
                  key={row.id}
                  className="rounded-xl border border-pink-200 bg-pink-50/35 p-3 space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex-1 space-y-2">
                      <div>
                        <label className="block text-[10px] font-bold text-pink-900 mb-0.5">
                          Nama Baju #{idx + 1}
                        </label>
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
                          className="w-full h-8 px-2.5 bg-white border border-slate-300 rounded-lg text-xs font-semibold"
                        />
                      </div>

                      {/* Saiz + Harga pairs */}
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[10px] font-bold text-slate-700">
                            Saiz &amp; Harga (RM)
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              setDraftCatalog((prev) =>
                                prev.map((r) =>
                                  r.id === row.id
                                    ? {
                                        ...r,
                                        variants: [
                                          ...(r.variants || []),
                                          { id: makeVariantId(), saiz: '', harga: 0 },
                                        ],
                                      }
                                    : r
                                )
                              )
                            }
                            className="inline-flex items-center gap-1 h-6 px-2 rounded-md bg-pink-100 hover:bg-pink-200 text-pink-900 text-[10px] font-bold"
                          >
                            <Plus className="w-3 h-3" />
                            Tambah Saiz
                          </button>
                        </div>

                        {(row.variants || []).map((v) => (
                          <div key={v.id} className="grid grid-cols-12 gap-1.5 items-center">
                            <input
                              type="text"
                              value={v.saiz}
                              onChange={(e) =>
                                setDraftCatalog((prev) =>
                                  prev.map((r) =>
                                    r.id === row.id
                                      ? {
                                          ...r,
                                          variants: (r.variants || []).map((vr) =>
                                            vr.id === v.id ? { ...vr, saiz: e.target.value } : vr
                                          ),
                                        }
                                      : r
                                  )
                                )
                              }
                              placeholder="Contoh: XS – L"
                              className="col-span-6 h-8 px-2 bg-white border border-slate-300 rounded-lg text-[11px]"
                            />
                            <input
                              type="number"
                              min={0}
                              step="0.01"
                              value={v.harga === 0 ? '' : v.harga}
                              onChange={(e) =>
                                setDraftCatalog((prev) =>
                                  prev.map((r) =>
                                    r.id === row.id
                                      ? {
                                          ...r,
                                          variants: (r.variants || []).map((vr) =>
                                            vr.id === v.id
                                              ? {
                                                  ...vr,
                                                  harga:
                                                    e.target.value === ''
                                                      ? 0
                                                      : Math.max(0, Number(e.target.value) || 0),
                                                }
                                              : vr
                                          ),
                                        }
                                      : r
                                  )
                                )
                              }
                              placeholder="RM"
                              className="col-span-4 h-8 px-2 bg-white border border-slate-300 rounded-lg text-right font-mono text-[11px]"
                            />
                            {isAdmin && (
                              <button
                                type="button"
                                onClick={() =>
                                  setDraftCatalog((prev) =>
                                    prev.map((r) =>
                                      r.id === row.id
                                        ? {
                                            ...r,
                                            variants: (r.variants || []).filter(
                                              (vr) => vr.id !== v.id
                                            ),
                                          }
                                        : r
                                    )
                                  )
                                }
                                className="col-span-2 h-8 inline-flex items-center justify-center text-red-500 hover:bg-red-50 rounded-lg"
                                aria-label="Padam saiz"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        ))}
                      </div>

                      <div>
                        <label className="block text-[10px] font-bold text-slate-600 mb-0.5">
                          Catatan
                        </label>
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
                          placeholder="Contoh: Kain cotton / lengan panjang"
                          className="w-full h-8 px-2 bg-white border border-slate-300 rounded-lg text-[11px]"
                        />
                      </div>
                    </div>

                    {isAdmin && (
                      <button
                        type="button"
                        onClick={() =>
                          setDraftCatalog((prev) => prev.filter((r) => r.id !== row.id))
                        }
                        className="p-1.5 text-red-600 hover:bg-red-50 rounded-lg shrink-0"
                        title="Padam baju (Owner sahaja)"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              ))}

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
                      variants: [{ id: makeVariantId(), saiz: '', harga: 0 }],
                      senaraiHarga: '',
                      catatan: '',
                    },
                  ])
                }
                className="w-full inline-flex items-center justify-center gap-1.5 h-9 text-xs font-bold text-pink-900 bg-pink-50 hover:bg-pink-100 border border-dashed border-pink-300 rounded-xl"
              >
                <Plus className="w-3.5 h-3.5" />
                Tambah Jenis Baju Baharu
              </button>
            </div>

            <div className="px-4 py-3 border-t border-slate-200 bg-slate-50 flex items-center justify-end gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setCatalogModalOpen(false)}
                className="h-9 px-4 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-xl"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={savingCatalog}
                onClick={() => void handleSaveCatalog()}
                className="inline-flex items-center gap-1.5 h-9 px-4 text-xs font-bold text-white bg-[#9D174D] hover:bg-[#831843] rounded-xl disabled:opacity-60"
              >
                <Save className="w-3.5 h-3.5" />
                {savingCatalog ? 'Menyimpan...' : 'Simpan Senarai'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 3: Paparan / Cetak / Muat Turun PNG & JPEG Invois Rasmi */}
      {activeInvoice && (
        <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs p-2 sm:p-4 overflow-y-auto flex items-start justify-center print:static print:bg-transparent print:p-0">
          <div className="w-full max-w-xl bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden my-auto print:shadow-none print:border-0 print:rounded-none print:max-w-none">
            <div className="h-1.5 w-full grid grid-cols-3 print:hidden">
              <div className="bg-[#0E5A36]" />
              <div className="bg-[#FACC15]" />
              <div className="bg-[#C81E1E]" />
            </div>

            <div className="p-4 sm:p-6 space-y-3 text-xs">
              <div className="flex items-start justify-between gap-2 border-b-2 border-slate-900 pb-2.5">
                <div className="flex items-center gap-2.5 min-w-0">
                  <LencanaSekolah size={42} />
                  <div className="min-w-0">
                    <div className="text-xs sm:text-sm font-bold text-slate-900 leading-tight">
                      {SCHOOL_INFO.nama}
                    </div>
                    <div className="text-[10px] text-slate-600">{SCHOOL_INFO.program}</div>
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="text-xs font-extrabold uppercase text-[#9D174D]">Invois</div>
                  <div className="text-[10.5px] font-mono font-bold text-slate-800">
                    {activeInvoice.noInvois}
                  </div>
                  <div className="text-[10px] font-mono text-slate-500">
                    {formatTarikhPendek(activeInvoice.tarikh)}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 rounded-xl bg-pink-50/70 border border-pink-100 p-2.5 text-[11px]">
                <div>
                  <div className="text-[9.5px] font-bold uppercase text-pink-800">Nama Murid</div>
                  <div className="font-bold text-slate-900">{activeInvoice.namaMurid}</div>
                </div>
                <div>
                  <div className="text-[9.5px] font-bold uppercase text-pink-800">Nama Waris</div>
                  <div className="font-semibold text-slate-900">{activeInvoice.namaWaris}</div>
                </div>
                <div>
                  <div className="text-[9.5px] font-bold uppercase text-pink-800">Status</div>
                  <div className="font-semibold text-slate-800">{activeInvoice.status}</div>
                </div>
                <div>
                  <div className="text-[9.5px] font-bold uppercase text-pink-800">No. Telefon</div>
                  <div className="font-mono font-semibold text-slate-800">
                    {getDisplayPhone(activeInvoice) || 'Disorok (Admin sahaja)'}
                  </div>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-[11px]">
                  <thead>
                    <tr className="bg-pink-50 text-pink-950">
                      <th className="border border-slate-300 py-1.5 px-1.5 text-center font-bold w-8">
                        Bil
                      </th>
                      <th className="border border-slate-300 py-1.5 px-2 text-left font-bold">
                        Jenis Baju
                      </th>
                      <th className="border border-slate-300 py-1.5 px-1.5 text-center font-bold">
                        Saiz
                      </th>
                      <th className="border border-slate-300 py-1.5 px-1.5 text-center font-bold w-10">
                        Qty
                      </th>
                      <th className="border border-slate-300 py-1.5 px-2 text-right font-bold">
                        Jumlah
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {activeInvoice.items.map((it, idx) => (
                      <tr key={it.id}>
                        <td className="border border-slate-300 py-1.5 px-1.5 text-center font-mono">
                          {idx + 1}
                        </td>
                        <td className="border border-slate-300 py-1.5 px-2 font-medium text-slate-900">
                          {it.jenisBaju}
                        </td>
                        <td className="border border-slate-300 py-1.5 px-1.5 text-center">
                          {it.saiz || '-'}
                        </td>
                        <td className="border border-slate-300 py-1.5 px-1.5 text-center font-mono">
                          {it.kuantiti}
                        </td>
                        <td className="border border-slate-300 py-1.5 px-2 text-right font-mono font-bold tabular-nums">
                          RM{formatRm(it.jumlah)}
                        </td>
                      </tr>
                    ))}
                    <tr className="bg-slate-900 text-white font-bold">
                      <td
                        colSpan={4}
                        className="border border-slate-900 py-2 px-2 text-right uppercase text-[10.5px]"
                      >
                        Jumlah Bayaran
                      </td>
                      <td className="border border-slate-900 py-2 px-2 text-right font-mono text-sm text-amber-300 tabular-nums">
                        RM{formatRm(activeInvoice.jumlahBayaran)}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              {activeInvoice.catatan && (
                <div className="text-[11px] text-slate-600">
                  <strong>Catatan:</strong> {activeInvoice.catatan}
                </div>
              )}

              <div className="no-print flex flex-wrap items-center justify-end gap-1.5 pt-2">
                <button
                  type="button"
                  onClick={() => setActiveInvoice(null)}
                  className="h-8 px-3 text-[11px] font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg"
                >
                  Tutup
                </button>
                <button
                  type="button"
                  onClick={() => {
                    downloadBajuInvoiceImage(
                      activeInvoice,
                      'png',
                      Boolean(getDisplayPhone(activeInvoice))
                    );
                    onToast('Invois PNG telah dimuat turun.');
                  }}
                  className="inline-flex items-center gap-1 h-8 px-3 text-[11px] font-bold text-white bg-sky-700 hover:bg-sky-800 rounded-lg"
                >
                  <Download className="w-3.5 h-3.5" />
                  Muat Turun PNG
                </button>
                <button
                  type="button"
                  onClick={() => {
                    downloadBajuInvoiceImage(
                      activeInvoice,
                      'jpeg',
                      Boolean(getDisplayPhone(activeInvoice))
                    );
                    onToast('Invois JPEG telah dimuat turun.');
                  }}
                  className="inline-flex items-center gap-1 h-8 px-3 text-[11px] font-bold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg"
                >
                  <ImageIcon className="w-3.5 h-3.5" />
                  Muat Turun JPEG
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1 h-8 px-3 text-[11px] font-bold text-white bg-slate-900 hover:bg-slate-800 rounded-lg"
                >
                  <Printer className="w-3.5 h-3.5" />
                  Cetak
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 4: Cetak Rumusan Pengedar Baju (Owner Sahaja) */}
      {isAdmin && supplierPrintOpen && (
        <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs p-2 sm:p-4 overflow-y-auto flex items-start justify-center print:static print:bg-transparent print:p-0">
          <div className="w-full max-w-2xl bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden my-auto print:shadow-none print:border-0 print:rounded-none print:max-w-none">
            <div className="h-1.5 w-full grid grid-cols-3 print:hidden">
              <div className="bg-[#0E5A36]" />
              <div className="bg-[#FACC15]" />
              <div className="bg-[#C81E1E]" />
            </div>

            <div className="p-5 sm:p-7 space-y-4">
              <div className="flex items-start justify-between gap-3 border-b-2 border-slate-900 pb-3">
                <div className="flex items-center gap-3 min-w-0">
                  <LencanaSekolah size={46} />
                  <div className="min-w-0">
                    <div className="text-xs sm:text-sm font-bold text-slate-900">
                      {SCHOOL_INFO.nama}
                    </div>
                    <div className="text-[11px] text-slate-600">{SCHOOL_INFO.program}</div>
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="text-xs font-extrabold uppercase text-[#9D174D]">
                    Rumusan Pengedar
                  </div>
                  <div className="text-[11px] font-mono text-slate-600 mt-0.5">
                    {formatTarikhPendek(toDateStr(new Date()))}
                  </div>
                </div>
              </div>

              <table className="w-full border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-100 text-slate-900">
                    <th className="border border-slate-300 py-2 px-2 text-center font-bold w-10">
                      Bil
                    </th>
                    <th className="border border-slate-300 py-2 px-2 text-left font-bold">
                      Jenis Baju
                    </th>
                    <th className="border border-slate-300 py-2 px-2 text-center font-bold w-18">
                      Saiz
                    </th>
                    <th className="border border-slate-300 py-2 px-2 text-right font-bold w-24">
                      Harga Seunit
                    </th>
                    <th className="border border-slate-300 py-2 px-2 text-center font-bold w-18">
                      Kuantiti
                    </th>
                    <th className="border border-slate-300 py-2 px-2 text-right font-bold w-28">
                      Jumlah (RM)
                    </th>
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
                  Tutup
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 h-9 px-4 text-xs font-bold text-white bg-slate-900 hover:bg-slate-800 rounded-xl"
                >
                  <Printer className="w-3.5 h-3.5" />
                  Cetak Rumusan
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
