import React from 'react';
import {
  Check,
  Clock,
  Copy,
  ExternalLink,
  FileSpreadsheet,
  Lock,
  LogIn,
  MessageCircle,
  Save,
  Search,
  Shirt,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  SCHOOL_INFO,
  type NewStudentRegistrationRecord,
} from '../types';
import {
  createNewStudentRegistration,
  deleteNewStudentRegistration,
} from '../lib/dataService';
import { exportNewStudentRegistrationsExcel } from '../lib/exportExcel';
import { formatTarikhPendek, toDateStr } from '../lib/dateUtils';
import { LencanaSekolah } from './OfficialCrests';

interface PendaftaranMuridViewProps {
  records: NewStudentRegistrationRecord[];
  lang: 'bm' | 'en';
  canEdit: boolean;
  isAdmin: boolean;
  isSignedIn: boolean;
  standalone?: boolean;
  onRequestLogin: () => void;
  onRecordsChanged: (records: NewStudentRegistrationRecord[]) => void;
  onToast: (msg: string, tone?: 'success' | 'error') => void;
}

const SUBMISSION_DEADLINE_MS = new Date('2027-01-04T23:59:59+08:00').getTime();
const REGISTRATION_DEADLINE_MS = new Date('2027-01-28T23:59:59+08:00').getTime();

const WHATSAPP_AFIQAH_URL =
  'https://wa.me/60174689769?text=Assalamualaikum%20Cikgu%20Afiqah%2C%20saya%20ingin%20bertanya%20mengenai%20Pendaftaran%20Murid%20Baharu%20PPKI%20SMK%20Dato%27%20Wan%20Mohd%20Saman.';
const WHATSAPP_JAMILAH_URL =
  'https://wa.me/60164943727?text=Assalamualaikum%20Cikgu%20Jamilah%20(PKPK)%2C%20saya%20ingin%20bertanya%20mengenai%20Pendaftaran%20Murid%20Baharu%20PPKI%20SMK%20Dato%27%20Wan%20Mohd%20Saman.';
const TEMPAHAN_BAJU_LINK =
  'https://ais-dev-srqjmdgpy3xf4lc76yvjgl-926510278080.asia-northeast1.run.app/?mod=pembelian-baju';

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
    ? `Assalamualaikum waris kepada ${studentName} (PPKI SMK Dato' Wan Mohd Saman).`
    : `Assalamualaikum (PPKI SMK Dato' Wan Mohd Saman).`;
  return `https://wa.me/${normalized}?text=${encodeURIComponent(text)}`;
}

export const PendaftaranMuridView: React.FC<PendaftaranMuridViewProps> = ({
  records,
  lang,
  canEdit,
  isAdmin,
  isSignedIn,
  standalone = false,
  onRequestLogin,
  onRecordsChanged,
  onToast,
}) => {
  const isEn = lang === 'en';

  // Live 1-second clock for both countdowns
  const [nowMs, setNowMs] = React.useState(() => Date.now());
  React.useEffect(() => {
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  const submissionCountdown = React.useMemo(
    () => getCountdown(SUBMISSION_DEADLINE_MS, nowMs),
    [nowMs]
  );
  const registrationCountdown = React.useMemo(
    () => getCountdown(REGISTRATION_DEADLINE_MS, nowMs),
    [nowMs]
  );
  const isRegistrationClosed = registrationCountdown.closed;

  // Registration Form Modal State
  const [formOpen, setFormOpen] = React.useState(false);
  const [namaWaris, setNamaWaris] = React.useState('');
  const [noTelIbu, setNoTelIbu] = React.useState('');
  const [noTelAyah, setNoTelAyah] = React.useState('');
  const [namaMurid, setNamaMurid] = React.useState('');
  const [sekolahRendah, setSekolahRendah] = React.useState('');
  const [saving, setSaving] = React.useState(false);

  // Filter / Copy link state
  const [search, setSearch] = React.useState('');
  const [copiedLink, setCopiedLink] = React.useState(false);

  const openForm = () => {
    if (isRegistrationClosed) {
      onToast(
        isEn
          ? 'New student registration is closed (Deadline: 28/1/2027).'
          : 'Pendaftaran Murid Baharu telah ditutup (Tarikh akhir: 28/1/2027).',
        'error'
      );
      return;
    }
    setNamaWaris('');
    setNoTelIbu('');
    setNoTelAyah('');
    setNamaMurid('');
    setSekolahRendah('');
    setFormOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isRegistrationClosed) {
      onToast(
        isEn
          ? 'New student registration is closed (Deadline: 28/1/2027).'
          : 'Pendaftaran Murid Baharu telah ditutup (Tarikh akhir: 28/1/2027).',
        'error'
      );
      setFormOpen(false);
      return;
    }
    if (!isSignedIn) {
      onRequestLogin();
      return;
    }
    if (namaWaris.trim().length < 2) {
      onToast(
        isEn ? 'Please enter parent/guardian full name.' : 'Sila masukkan Nama Penuh Waris.',
        'error'
      );
      return;
    }
    if (noTelIbu.trim().length < 6 && noTelAyah.trim().length < 6) {
      onToast(
        isEn
          ? 'Please enter at least one active phone number (Mother or Father).'
          : 'Sila masukkan sekurang-kurangnya satu No. Telefon Waris yang aktif (Ibu atau Ayah).',
        'error'
      );
      return;
    }
    if (namaMurid.trim().length < 2) {
      onToast(
        isEn ? 'Please enter student full name.' : 'Sila masukkan Nama Penuh Murid.',
        'error'
      );
      return;
    }
    if (sekolahRendah.trim().length < 2) {
      onToast(
        isEn ? 'Please enter primary school name.' : 'Sila masukkan Sekolah Rendah Anak.',
        'error'
      );
      return;
    }

    setSaving(true);
    try {
      const created = await createNewStudentRegistration({
        tarikhDaftar: toDateStr(new Date()),
        namaWaris: namaWaris.trim(),
        noTelIbu: noTelIbu.trim(),
        noTelAyah: noTelAyah.trim(),
        namaMurid: namaMurid.trim(),
        sekolahRendah: sekolahRendah.trim(),
      });
      onRecordsChanged([created, ...records]);
      setFormOpen(false);
      onToast(
        isEn
          ? 'New student registration saved!'
          : 'Pendaftaran murid baharu berjaya disimpan! Sila lengkapkan Tempahan Baju MBPK.'
      );
    } catch (err) {
      onToast(
        err instanceof Error
          ? err.message
          : isEn
          ? 'Failed to save registration.'
          : 'Gagal menyimpan pendaftaran murid baharu.',
        'error'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!isAdmin) {
      onToast(
        isEn
          ? 'Only the Owner can delete registration records.'
          : 'Hanya Owner sahaja dibenarkan memadam rekod pendaftaran.',
        'error'
      );
      return;
    }
    try {
      await deleteNewStudentRegistration(id);
      onRecordsChanged(records.filter((r) => r.id !== id));
      onToast(isEn ? 'Registration deleted.' : 'Rekod pendaftaran telah dipadam.');
    } catch (err) {
      onToast(
        err instanceof Error ? err.message : 'Gagal memadam rekod pendaftaran.',
        'error'
      );
    }
  };

  const handleCopyWarisLink = async () => {
    const url = `${window.location.origin}${window.location.pathname}?mod=pendaftaran-murid`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2500);
      onToast(
        isEn
          ? 'Parent-only registration link copied!'
          : 'Pautan khas Waris disalin! Waris hanya boleh mengakses halaman Pendaftaran Murid Baharu ini sahaja.'
      );
    } catch {
      onToast(url);
    }
  };

  const q = search.trim().toLowerCase();
  const filteredRecords = React.useMemo(() => {
    if (!q) return records;
    return records.filter(
      (r) =>
        r.namaMurid.toLowerCase().includes(q) ||
        r.namaWaris.toLowerCase().includes(q) ||
        r.sekolahRendah.toLowerCase().includes(q) ||
        r.noTelIbu.toLowerCase().includes(q) ||
        r.noTelAyah.toLowerCase().includes(q)
    );
  }, [records, q]);

  const renderCountdownCard = (
    title: string,
    dateLabel: string,
    closedNote: string,
    data: ReturnType<typeof getCountdown>,
    gradientClass: string
  ) =>
    data.closed ? (
      <div className="rounded-2xl border border-red-200 bg-red-50/90 px-4 py-3.5 shadow-xs flex items-center gap-3">
        <div className="w-10 h-10 rounded-xl bg-red-600 text-white flex items-center justify-center shrink-0">
          <Lock className="w-5 h-5" />
        </div>
        <div className="min-w-0">
          <div className="text-xs sm:text-sm font-bold text-red-950 leading-snug">
            {closedNote}
          </div>
          <div className="text-[11px] text-red-800 mt-0.5">
            {title}: <strong className="font-mono">{dateLabel}</strong>
          </div>
        </div>
      </div>
    ) : (
      <div
        className={`rounded-2xl border border-sky-200/80 ${gradientClass} text-white px-4 py-3.5 shadow-sm flex flex-col gap-3`}
      >
        <div className="flex items-start gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-white/20 backdrop-blur-xs flex items-center justify-center shrink-0 mt-0.5">
            <Clock className="w-4.5 h-4.5 text-white" />
          </div>
          <div className="min-w-0">
            <div className="text-xs font-bold leading-snug">{title}</div>
            <div className="text-[11px] text-sky-100 font-mono font-semibold mt-0.5">
              {dateLabel} · 11:59 malam
            </div>
          </div>
        </div>
        <div className="grid grid-cols-4 gap-1.5">
          {[
            { value: data.days, label: isEn ? 'Days' : 'Hari' },
            { value: data.hours, label: isEn ? 'Hrs' : 'Jam' },
            { value: data.minutes, label: isEn ? 'Min' : 'Minit' },
            { value: data.seconds, label: isEn ? 'Sec' : 'Saat' },
          ].map((unit) => (
            <div
              key={unit.label}
              className="rounded-xl bg-white/18 border border-white/25 px-1.5 py-1.5 text-center backdrop-blur-xs"
            >
              <div className="text-base sm:text-lg font-extrabold font-mono tabular-nums leading-none">
                {String(unit.value).padStart(2, '0')}
              </div>
              <div className="text-[9.5px] font-semibold text-sky-100 mt-1 uppercase tracking-wide">
                {unit.label}
              </div>
            </div>
          ))}
        </div>
      </div>
    );

  return (
    <div className="space-y-4">
      {/* Standalone Parent Official Header Banner (no navigation links at all) */}
      {standalone && (
        <div className="no-print bg-white rounded-2xl border border-sky-200/80 shadow-xs overflow-hidden">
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
                <div className="text-[11px] font-semibold text-sky-800 truncate">
                  {SCHOOL_INFO.program}
                </div>
              </div>
            </div>
            {!isSignedIn && (
              <button
                type="button"
                onClick={onRequestLogin}
                className="inline-flex items-center gap-1.5 h-8 px-3 text-xs font-bold text-white bg-[#0369A1] hover:bg-[#075985] rounded-xl shadow-xs whitespace-nowrap shrink-0"
              >
                <LogIn className="w-3.5 h-3.5 shrink-0" />
                {isEn ? 'Sign In' : 'Log Masuk'}
              </button>
            )}
          </div>
        </div>
      )}

      {/* Heading & Copy Parent Link */}
      <div className="no-print flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <h1 className="text-xl sm:text-2xl font-bold text-sky-950 tracking-tight">
          Pendaftaran Murid Baharu, SMK Dato Wan Mohd Saman
        </h1>

        {!standalone && canEdit && (
          <button
            type="button"
            onClick={() => void handleCopyWarisLink()}
            className="inline-flex items-center justify-center gap-1.5 h-9 px-3.5 text-xs font-semibold text-sky-900 bg-white hover:bg-sky-50 border border-sky-200 rounded-xl shadow-xs transition-colors whitespace-nowrap shrink-0 self-start sm:self-center"
          >
            {copiedLink ? (
              <Check className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
            ) : (
              <Copy className="w-3.5 h-3.5 text-sky-700 shrink-0" />
            )}
            {copiedLink
              ? isEn
                ? 'Link Copied'
                : 'Pautan Disalin'
              : isEn
              ? 'Copy Parent Link'
              : 'Salin Pautan Waris'}
          </button>
        )}
      </div>

      {/* Nota Aluan & Pertanyaan WhatsApp */}
      <section className="no-print bg-white rounded-2xl border border-sky-200/80 shadow-xs overflow-hidden">
        <div className="h-1 bg-gradient-to-r from-[#0284C7] via-[#0EA5E9] to-[#16A34A]" />
        <div className="p-4 sm:p-5 space-y-3">
          <p className="text-xs sm:text-sm text-slate-800 leading-relaxed">
            <strong>Nota :</strong> Assalamualaikum dan Salam Sejahtera. Selamat datang
            diucapkan kepada waris dan murid baharu. Selamat menjadi warga PPKI SMK Dato&apos;
            Wan Mohd Saman. Semoga sama-sama kita bekerjasama membina kecemerlangan, sahsiah
            terpuji dan kejayaan murid di sini.
          </p>

          <div className="rounded-xl border border-emerald-200 bg-emerald-50/80 px-3.5 py-3 space-y-2.5">
            <p className="text-xs text-emerald-950 leading-relaxed">
              Sebarang pertanyaan boleh berhubung dengan saya{' '}
              <strong>Cikgu Afiqah</strong> di talian{' '}
              <a
                href={WHATSAPP_AFIQAH_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="font-bold font-mono text-emerald-800 hover:text-emerald-950 underline underline-offset-2 whitespace-nowrap"
              >
                0174689769
              </a>{' '}
              atau <strong>Cikgu Jamilah (PKPK)</strong> di talian{' '}
              <a
                href={WHATSAPP_JAMILAH_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="font-bold font-mono text-emerald-800 hover:text-emerald-950 underline underline-offset-2 whitespace-nowrap"
              >
                0164943727
              </a>
              .
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <a
                href={WHATSAPP_AFIQAH_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-[#16A34A] hover:bg-[#15803D] text-white font-bold text-xs shadow-xs transition-colors whitespace-nowrap"
              >
                <MessageCircle className="w-3.5 h-3.5 shrink-0" />
                WhatsApp Cikgu Afiqah
              </a>
              <a
                href={WHATSAPP_JAMILAH_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-[#047857] hover:bg-[#065F46] text-white font-bold text-xs shadow-xs transition-colors whitespace-nowrap"
              >
                <MessageCircle className="w-3.5 h-3.5 shrink-0" />
                WhatsApp Cikgu Jamilah (PKPK)
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* 2 Countdowns */}
      <section className="no-print grid grid-cols-1 md:grid-cols-2 gap-3">
        {renderCountdownCard(
          'Tarikh Penghantaran Borang Pendaftaran Murid Baharu',
          '4/1/2027',
          'Tempoh penghantaran borang pendaftaran telah tamat.',
          submissionCountdown,
          'bg-gradient-to-br from-[#0369A1] via-[#0284C7] to-[#0EA5E9]'
        )}
        {renderCountdownCard(
          'Tarikh Akhir Pendaftaran Murid Baharu',
          '28/1/2027',
          'Pendaftaran Murid Baharu telah ditutup.',
          registrationCountdown,
          'bg-gradient-to-br from-[#1E3A8A] via-[#1D4ED8] to-[#0284C7]'
        )}
      </section>

      {/* 2 Side-by-Side Action Buttons */}
      <section className="no-print grid grid-cols-1 sm:grid-cols-2 gap-3 py-1">
        <button
          type="button"
          disabled={isRegistrationClosed}
          onClick={openForm}
          className={`flex flex-col items-center justify-center gap-1.5 min-h-[76px] px-5 py-3.5 rounded-2xl text-center transition-all ${
            isRegistrationClosed
              ? 'bg-slate-200 text-slate-500 border border-slate-300 cursor-not-allowed'
              : 'text-white bg-gradient-to-r from-[#0369A1] to-[#0284C7] hover:from-[#075985] hover:to-[#0369A1] shadow-md hover:shadow-lg active:scale-[0.99]'
          }`}
        >
          <span className="inline-flex items-center gap-2 text-sm sm:text-base font-bold">
            {isRegistrationClosed ? (
              <Lock className="w-5 h-5 shrink-0" />
            ) : (
              <UserPlus className="w-5 h-5 shrink-0" />
            )}
            {isRegistrationClosed
              ? 'Pendaftaran Murid Baharu telah ditutup.'
              : 'Pendaftaran Murid Baharu'}
          </span>
          {!isRegistrationClosed && (
            <span className="text-[11px] font-medium text-sky-100">
              {isEn ? 'Fill out new student registration form' : 'Klik untuk isi borang maklumat murid & waris'}
            </span>
          )}
        </button>

        <a
          href={TEMPAHAN_BAJU_LINK}
          target="_blank"
          rel="noopener noreferrer"
          className="flex flex-col items-center justify-center gap-1.5 min-h-[76px] px-5 py-3.5 rounded-2xl text-center text-white bg-gradient-to-r from-[#9D174D] via-[#BE185D] to-[#DB2777] hover:from-[#831843] hover:to-[#BE185D] shadow-md hover:shadow-lg active:scale-[0.99] transition-all"
        >
          <span className="inline-flex items-center gap-2 text-sm sm:text-base font-bold leading-tight">
            <Shirt className="w-5 h-5 shrink-0" />
            Tempahan Baju MBPK SMK Dato&apos; Wan Mohd Saman
            <ExternalLink className="w-4 h-4 shrink-0 opacity-90" />
          </span>
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-white/20 text-[11px] font-bold text-white">
            Wajib diisi oleh waris
          </span>
        </a>
      </section>

      {/* Senarai Nama Murid Berdaftar */}
      <section className="no-print bg-white rounded-2xl border border-sky-200/80 shadow-xs overflow-hidden">
        <div className="px-4 py-3 border-b border-sky-100 bg-sky-50/60 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2">
            <Users className="w-4.5 h-4.5 text-sky-700 shrink-0" />
            <h2 className="text-sm font-bold text-sky-950">
              {isEn
                ? 'Registered New Students'
                : 'Senarai Nama Murid yang Telah Mengisi Borang'}
            </h2>
            <span className="text-xs font-mono font-bold text-sky-800 bg-sky-100 px-2 py-0.5 rounded-lg">
              {records.length}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-[180px]">
              <Search className="w-3.5 h-3.5 text-sky-600 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={isEn ? 'Search student / school...' : 'Cari murid / sekolah...'}
                className="w-full h-8 pl-8 pr-7 text-xs bg-white border border-sky-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-400/40"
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

            {!standalone && canEdit && records.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  exportNewStudentRegistrationsExcel(records);
                  onToast(
                    isEn
                      ? 'Excel file downloaded.'
                      : 'Fail Excel Senarai Pendaftaran Murid Baharu dimuat turun.'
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
                ? 'Sign in with Google to submit the registration form and view registered students.'
                : 'Log masuk Google untuk menghantar borang pendaftaran murid baharu dan melihat senarai nama murid berdaftar.'}
            </p>
            <button
              type="button"
              onClick={onRequestLogin}
              className="inline-flex items-center gap-1.5 h-9 px-4 text-xs font-bold text-white bg-[#0369A1] hover:bg-[#075985] rounded-xl shadow-xs"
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
                  <th className="py-2.5 px-2.5 text-center font-bold w-10">Bil</th>
                  <th className="py-2.5 px-2.5 text-center font-bold w-24">Tarikh</th>
                  <th className="py-2.5 px-2.5 text-left font-bold">Nama Penuh Murid</th>
                  <th className="py-2.5 px-2.5 text-left font-bold">Sekolah Rendah Anak</th>
                  <th className="py-2.5 px-2.5 text-left font-bold">Nama Penuh Waris</th>
                  <th className="py-2.5 px-2.5 text-left font-bold w-56">
                    No. Telefon Waris (WhatsApp)
                  </th>
                  {!standalone && isAdmin && (
                    <th className="py-2.5 px-2.5 text-center font-bold w-18">Padam</th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredRecords.length === 0 ? (
                  <tr>
                    <td
                      colSpan={!standalone && isAdmin ? 7 : 6}
                      className="py-8 text-center text-slate-500"
                    >
                      {isEn
                        ? 'No new student registrations yet.'
                        : 'Belum ada rekod pendaftaran murid baharu.'}
                    </td>
                  </tr>
                ) : (
                  filteredRecords.map((rec, idx) => {
                    const waIbu = rec.noTelIbu
                      ? buildWhatsAppUrl(rec.noTelIbu, rec.namaMurid)
                      : null;
                    const waAyah = rec.noTelAyah
                      ? buildWhatsAppUrl(rec.noTelAyah, rec.namaMurid)
                      : null;
                    return (
                      <tr key={rec.id} className="hover:bg-sky-50/40 align-top">
                        <td className="py-2.5 px-2.5 text-center font-mono tabular-nums text-slate-500">
                          {idx + 1}
                        </td>
                        <td className="py-2.5 px-2.5 text-center font-mono text-[11px] text-slate-600 whitespace-nowrap">
                          {formatTarikhPendek(rec.tarikhDaftar)}
                        </td>
                        <td className="py-2.5 px-2.5 font-bold text-slate-900">
                          {rec.namaMurid}
                        </td>
                        <td className="py-2.5 px-2.5 text-slate-700">{rec.sekolahRendah}</td>
                        <td className="py-2.5 px-2.5 font-medium text-slate-800">
                          {rec.namaWaris}
                        </td>
                        <td className="py-2.5 px-2.5 space-y-1">
                          {rec.noTelIbu && (
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="text-[10px] font-bold uppercase text-pink-700 bg-pink-50 border border-pink-200 px-1.5 py-0.5 rounded">
                                Ibu
                              </span>
                              {waIbu ? (
                                <a
                                  href={waIbu}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 font-mono font-bold text-emerald-700 hover:text-emerald-900 underline underline-offset-2"
                                >
                                  <MessageCircle className="w-3.5 h-3.5 shrink-0" />
                                  {rec.noTelIbu}
                                </a>
                              ) : (
                                <span className="font-mono text-slate-700">{rec.noTelIbu}</span>
                              )}
                            </div>
                          )}
                          {rec.noTelAyah && (
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="text-[10px] font-bold uppercase text-blue-700 bg-blue-50 border border-blue-200 px-1.5 py-0.5 rounded">
                                Ayah
                              </span>
                              {waAyah ? (
                                <a
                                  href={waAyah}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 font-mono font-bold text-emerald-700 hover:text-emerald-900 underline underline-offset-2"
                                >
                                  <MessageCircle className="w-3.5 h-3.5 shrink-0" />
                                  {rec.noTelAyah}
                                </a>
                              ) : (
                                <span className="font-mono text-slate-700">{rec.noTelAyah}</span>
                              )}
                            </div>
                          )}
                        </td>
                        {!standalone && isAdmin && (
                          <td className="py-2.5 px-2.5 text-center">
                            <button
                              type="button"
                              onClick={() => void handleDelete(rec.id)}
                              className="p-1.5 text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                              title="Padam (Owner sahaja)"
                              aria-label="Padam rekod pendaftaran"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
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
        )}
      </section>

      {/* MODAL: Borang Pendaftaran Murid Baharu */}
      {formOpen && (
        <div className="no-print fixed inset-0 z-50 bg-black/50 backdrop-blur-xs p-3 sm:p-5 overflow-y-auto flex items-start justify-center">
          <form
            onSubmit={(e) => void handleSubmit(e)}
            className="w-full max-w-lg bg-white rounded-2xl shadow-2xl border border-sky-200 overflow-hidden my-auto"
          >
            <div className="h-1.5 w-full grid grid-cols-3">
              <div className="bg-[#0E5A36]" />
              <div className="bg-[#FACC15]" />
              <div className="bg-[#C81E1E]" />
            </div>

            <div className="px-5 py-4 border-b border-slate-200 flex items-start justify-between gap-3 bg-sky-50/70">
              <div className="flex items-center gap-3 min-w-0">
                <LencanaSekolah size={42} />
                <div className="min-w-0">
                  <div className="text-xs font-bold text-slate-900 leading-tight">
                    Borang Pendaftaran Murid Baharu
                  </div>
                  <div className="text-[11px] font-semibold text-sky-800 leading-tight">
                    PPKI SMK Dato&apos; Wan Mohd Saman
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-black/5 shrink-0"
                aria-label="Tutup borang"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-3.5 text-xs">
              <div>
                <label className="block font-bold text-slate-800 mb-1">
                  1. Nama Penuh Waris <span className="text-red-600">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={namaWaris}
                  onChange={(e) => setNamaWaris(e.target.value)}
                  placeholder="Contoh: Ahmad bin Ismail"
                  className="w-full h-9 px-3 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-sky-500/40"
                />
              </div>

              <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-3 space-y-2.5">
                <div className="font-bold text-emerald-950">
                  2. No. Telefon Waris Yang Aktif (Ibu / Ayah — Pilihan)
                </div>
                <div className="text-[11px] text-emerald-800">
                  Sila isi sekurang-kurangnya satu nombor WhatsApp yang aktif.
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                      No. Telefon Ibu (Pilihan)
                    </label>
                    <input
                      type="tel"
                      value={noTelIbu}
                      onChange={(e) => setNoTelIbu(e.target.value)}
                      placeholder="Contoh: 0123456789"
                      className="w-full h-9 px-3 bg-white border border-slate-300 rounded-xl font-mono focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                      No. Telefon Ayah (Pilihan)
                    </label>
                    <input
                      type="tel"
                      value={noTelAyah}
                      onChange={(e) => setNoTelAyah(e.target.value)}
                      placeholder="Contoh: 0198765432"
                      className="w-full h-9 px-3 bg-white border border-slate-300 rounded-xl font-mono focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
                    />
                  </div>
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-800 mb-1">
                  3. Nama Penuh Murid <span className="text-red-600">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={namaMurid}
                  onChange={(e) => setNamaMurid(e.target.value)}
                  placeholder="Contoh: Muhammad Adam bin Ahmad"
                  className="w-full h-9 px-3 border border-slate-300 rounded-xl uppercase focus:outline-none focus:ring-2 focus:ring-sky-500/40"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-800 mb-1">
                  4. Sekolah Rendah Anak <span className="text-red-600">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={sekolahRendah}
                  onChange={(e) => setSekolahRendah(e.target.value)}
                  placeholder="Contoh: SK Dato' Wan Mohd Saman"
                  className="w-full h-9 px-3 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-sky-500/40"
                />
              </div>

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setFormOpen(false)}
                  className="h-9 px-4 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl"
                >
                  {isEn ? 'Cancel' : 'Batal'}
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 h-9 px-5 text-xs font-bold text-white bg-[#0369A1] hover:bg-[#075985] rounded-xl shadow-xs disabled:opacity-60"
                >
                  <Save className="w-3.5 h-3.5" />
                  {saving
                    ? isEn
                      ? 'Saving...'
                      : 'Menyimpan...'
                    : isEn
                    ? 'Submit Registration'
                    : 'Simpan Pendaftaran'}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
