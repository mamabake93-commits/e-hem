import React from 'react';
import {
  Check,
  Clock,
  Copy,
  ExternalLink,
  FileSpreadsheet,
  Lock,
  LogIn,
  Megaphone,
  MessageCircle,
  Save,
  Search,
  Send,
  Shirt,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { SCHOOL_INFO, type NewStudentRegistrationRecord, type StudentRecord } from '../types';
import {
  createNewStudentRegistration,
  deleteNewStudentRegistration,
  inferGenderFromName,
  makeRegistrationStudentId,
} from '../lib/dataService';
import { exportNewStudentRegistrationsExcel } from '../lib/exportExcel';
import { toDateStr } from '../lib/dateUtils';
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
  onStudentAutoAdded?: (student: StudentRecord) => void;
  onToast: (msg: string, tone?: 'success' | 'error') => void;
}

const SUBMISSION_DEADLINE_MS = new Date('2027-01-04T23:59:59+08:00').getTime();

const WHATSAPP_AFIQAH_URL =
  "https://wa.me/60174689769?text=Assalamualaikum%20Cikgu%20Afiqah%2C%20saya%20ingin%20bertanya%20mengenai%20Pendaftaran%20Murid%20Baharu%20PPKI%20SMK%20Dato%27%20Wan%20Mohd%20Saman.";
const WHATSAPP_JAMILAH_URL =
  "https://wa.me/60164943727?text=Assalamualaikum%20Cikgu%20Jamilah%20(PKPK)%2C%20saya%20ingin%20bertanya%20mengenai%20Pendaftaran%20Murid%20Baharu%20PPKI%20SMK%20Dato%27%20Wan%20Mohd%20Saman.";
const TEMPAHAN_BAJU_LINK =
  'https://e-hem-ppki-samanan.ai.studio/?mod=pembelian-baju';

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

function normalizePhoneForWhatsApp(phone: string): string | null {
  const digits = phone.replace(/\D/g, '');
  if (digits.length < 6) return null;
  let normalized = digits;
  if (normalized.startsWith('0')) {
    normalized = `60${normalized.slice(1)}`;
  } else if (!normalized.startsWith('60') && normalized.length <= 10) {
    normalized = `60${normalized}`;
  }
  return normalized;
}

function buildWhatsAppUrl(phone: string, studentName?: string): string | null {
  const normalized = normalizePhoneForWhatsApp(phone);
  if (!normalized) return null;
  const text = studentName
    ? `Assalamualaikum waris kepada ${studentName} (PPKI SMK Dato' Wan Mohd Saman).`
    : `Assalamualaikum (PPKI SMK Dato' Wan Mohd Saman).`;
  return `https://wa.me/${normalized}?text=${encodeURIComponent(text)}`;
}

function buildMaklumanWhatsAppUrl(phone: string, message: string): string | null {
  const normalized = normalizePhoneForWhatsApp(phone);
  if (!normalized) return null;
  const trimmed = message.trim();
  if (!trimmed) return `https://wa.me/${normalized}`;
  return `https://wa.me/${normalized}?text=${encodeURIComponent(trimmed)}`;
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
  onStudentAutoAdded,
  onToast,
}) => {
  const isEn = lang === 'en';
  const canViewPhones = !standalone && canEdit;

  // Live 1-second clock for countdown
  const [nowMs, setNowMs] = React.useState(() => Date.now());
  React.useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const submissionCountdown = React.useMemo(
    () => getCountdown(SUBMISSION_DEADLINE_MS, nowMs),
    [nowMs]
  );
  const isRegistrationClosed = submissionCountdown.closed;

  // Form Modal
  const [formOpen, setFormOpen] = React.useState(false);
  const [namaWaris, setNamaWaris] = React.useState('');
  const [noTelIbu, setNoTelIbu] = React.useState('');
  const [noTelAyah, setNoTelAyah] = React.useState('');
  const [namaMurid, setNamaMurid] = React.useState('');
  const [sekolahRendah, setSekolahRendah] = React.useState('');
  const [saving, setSaving] = React.useState(false);

  // Filter / Copy link
  const [search, setSearch] = React.useState('');
  const [copiedLink, setCopiedLink] = React.useState(false);

  // Makluman Modal (Owner / Teachers only — uses protected parent phone numbers)
  const [maklumanOpen, setMaklumanOpen] = React.useState(false);
  const [maklumanText, setMaklumanText] = React.useState('');
  const [selectedRecipients, setSelectedRecipients] = React.useState<Record<string, boolean>>({});
  const [sentRecipients, setSentRecipients] = React.useState<Record<string, boolean>>({});

  const warisRecipients = React.useMemo(() => {
    const list: {
      key: string;
      namaMurid: string;
      namaWaris: string;
      label: 'Ibu' | 'Ayah';
      phone: string;
    }[] = [];
    if (!canViewPhones) return list;
    for (const rec of records) {
      if (rec.noTelIbu?.trim()) {
        list.push({
          key: `${rec.id}_ibu`,
          namaMurid: rec.namaMurid,
          namaWaris: rec.namaWaris,
          label: 'Ibu',
          phone: rec.noTelIbu.trim(),
        });
      }
      if (rec.noTelAyah?.trim()) {
        list.push({
          key: `${rec.id}_ayah`,
          namaMurid: rec.namaMurid,
          namaWaris: rec.namaWaris,
          label: 'Ayah',
          phone: rec.noTelAyah.trim(),
        });
      }
    }
    return list;
  }, [records, canViewPhones]);

  const selectedRecipientList = React.useMemo(
    () => warisRecipients.filter((r) => Boolean(selectedRecipients[r.key])),
    [warisRecipients, selectedRecipients]
  );

  const openMaklumanModal = () => {
    setSentRecipients({});
    setMaklumanOpen(true);
  };

  const toggleAllRecipients = () => {
    if (selectedRecipientList.length === warisRecipients.length) {
      setSelectedRecipients({});
    } else {
      const next: Record<string, boolean> = {};
      for (const r of warisRecipients) next[r.key] = true;
      setSelectedRecipients(next);
    }
  };

  const handleCopyMaklumanMessage = async () => {
    const msg = maklumanText.trim();
    if (!msg) {
      onToast(
        isEn
          ? 'Please write the announcement message first.'
          : 'Sila tulis perkara yang ingin disampaikan terlebih dahulu.',
        'error'
      );
      return;
    }
    try {
      await navigator.clipboard.writeText(msg);
      onToast(isEn ? 'Announcement message copied.' : 'Mesej makluman telah disalin.');
    } catch {
      onToast(isEn ? 'Failed to copy announcement message.' : 'Gagal menyalin mesej makluman.', 'error');
    }
  };

  const handleCopySelectedPhones = async () => {
    if (selectedRecipientList.length === 0) {
      onToast(
        isEn
          ? 'Please tick at least one parent phone number.'
          : 'Sila tick sekurang-kurangnya satu No. Telefon Waris.',
        'error'
      );
      return;
    }
    const uniquePhones = Array.from(new Set(selectedRecipientList.map((r) => r.phone)));
    try {
      await navigator.clipboard.writeText(uniquePhones.join(', '));
      onToast(
        isEn
          ? `${uniquePhones.length} parent phone number(s) copied.`
          : `${uniquePhones.length} No. Telefon Waris telah disalin.`
      );
    } catch {
      onToast(isEn ? 'Failed to copy phone numbers.' : 'Gagal menyalin nombor telefon.', 'error');
    }
  };

  const openForm = () => {
    if (isRegistrationClosed) {
      onToast(
        isEn
          ? 'New Student Registration is closed (Deadline: 4/1/2027).'
          : 'Pendaftaran Murid Baharu telah ditutup (Tarikh akhir: 4/1/2027).',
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
          ? 'New Student Registration is closed (Deadline: 4/1/2027).'
          : 'Pendaftaran Murid Baharu telah ditutup (Tarikh akhir: 4/1/2027).',
        'error'
      );
      setFormOpen(false);
      return;
    }
    if (namaWaris.trim().length < 2) {
      onToast(
        isEn ? 'Please enter Parent / Guardian Full Name.' : 'Sila masukkan Nama Penuh Waris.',
        'error'
      );
      return;
    }
    if (noTelIbu.trim().length < 6 && noTelAyah.trim().length < 6) {
      onToast(
        isEn
          ? 'Please enter at least one active parent phone number (Mother or Father).'
          : 'Sila masukkan sekurang-kurangnya satu No. Telefon Waris yang aktif (Ibu atau Ayah).',
        'error'
      );
      return;
    }
    if (namaMurid.trim().length < 2) {
      onToast(
        isEn ? 'Please enter Student Full Name.' : 'Sila masukkan Nama Penuh Murid.',
        'error'
      );
      return;
    }
    if (sekolahRendah.trim().length < 2) {
      onToast(
        isEn ? 'Please enter Previous Primary School.' : 'Sila masukkan Sekolah Rendah Anak.',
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
      // Mask phone in public view state unless Owner/Teacher
      const stateRec = canViewPhones
        ? created
        : { ...created, noTelIbu: '', noTelAyah: '' };
      onRecordsChanged([stateRec, ...records]);
      if (onStudentAutoAdded) {
        onStudentAutoAdded({
          id: makeRegistrationStudentId(created.id),
          nama: created.namaMurid,
          kelas: 'Saujana 1',
          jantina: inferGenderFromName(created.namaMurid),
          kategoriOku: '',
          statusAktif: true,
          schoolCode: created.schoolCode,
          ownerId: created.ownerId,
        });
      }
      setNamaWaris('');
      setNoTelIbu('');
      setNoTelAyah('');
      setNamaMurid('');
      setSekolahRendah('');
      onToast(
        isEn
          ? 'Registration saved & student automatically added to Saujana 1! Please complete the MBPK Shirt Order next.'
          : 'Pendaftaran berjaya disimpan & murid dimasukkan automatik ke kelas Saujana 1! Sila lengkapkan Tempahan Baju MBPK di sebelah.'
      );
    } catch (err) {
      onToast(
        err instanceof Error
          ? err.message
          : isEn
          ? 'Failed to save student registration.'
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
          ? 'Only the Owner is allowed to delete registration records.'
          : 'Hanya Owner sahaja dibenarkan memadam rekod pendaftaran.',
        'error'
      );
      return;
    }
    try {
      await deleteNewStudentRegistration(id);
      onRecordsChanged(records.filter((r) => r.id !== id));
      onToast(isEn ? 'Registration record deleted.' : 'Rekod pendaftaran telah dipadam.');
    } catch (err) {
      onToast(
        err instanceof Error
          ? err.message
          : isEn
          ? 'Failed to delete registration record.'
          : 'Gagal memadam rekod pendaftaran.',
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
          ? 'Parent link copied! Public users can fill it in without signing in.'
          : 'Pautan khas Waris disalin! Orang awam boleh mengisi tanpa log masuk.'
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
        (canViewPhones &&
          (r.noTelIbu.toLowerCase().includes(q) || r.noTelAyah.toLowerCase().includes(q)))
    );
  }, [records, q, canViewPhones]);

  const renderCountdownCard = (
    title: string,
    dateLabel: string,
    closedNote: string,
    data: ReturnType<typeof getCountdown>,
    gradientClass: string
  ) =>
    data.closed ? (
      <div className="rounded-2xl border border-red-200 bg-red-50/90 px-3 py-2.5 shadow-xs flex items-center gap-2.5">
        <div className="w-8 h-8 rounded-lg bg-red-600 text-white flex items-center justify-center shrink-0">
          <Lock className="w-4 h-4" />
        </div>
        <div className="min-w-0">
          <div className="text-[11px] sm:text-xs font-bold text-red-950 leading-tight">
            {closedNote}
          </div>
          <div className="text-[10px] text-red-800 mt-0.5">
            {title}: <strong className="font-mono">{dateLabel}</strong>
          </div>
        </div>
      </div>
    ) : (
      <div
        className={`rounded-2xl border border-sky-200/80 ${gradientClass} text-white px-3 py-2.5 sm:px-4 sm:py-3 shadow-sm flex flex-col gap-2`}
      >
        <div className="flex items-start gap-2">
          <div className="w-8 h-8 rounded-lg bg-white/20 flex items-center justify-center shrink-0 mt-0.5">
            <Clock className="w-4 h-4 text-white" />
          </div>
          <div className="min-w-0">
            <div className="text-[11px] sm:text-xs font-bold leading-snug">{title}</div>
            <div className="text-[10px] text-sky-100 font-mono font-semibold">
              {dateLabel} · {isEn ? '11:59 PM' : '11:59 malam'}
            </div>
          </div>
        </div>
        <div className="grid grid-cols-4 gap-1.5">
          {[
            { value: data.days, label: isEn ? 'Days' : 'Hari' },
            { value: data.hours, label: isEn ? 'Hours' : 'Jam' },
            { value: data.minutes, label: isEn ? 'Mins' : 'Minit' },
            { value: data.seconds, label: isEn ? 'Secs' : 'Saat' },
          ].map((unit) => (
            <div
              key={unit.label}
              className="rounded-lg bg-white/18 border border-white/25 px-1 py-1 text-center"
            >
              <div className="text-sm sm:text-lg font-extrabold font-mono tabular-nums leading-none">
                {String(unit.value).padStart(2, '0')}
              </div>
              <div className="text-[8.5px] sm:text-[9.5px] font-semibold text-sky-100 mt-0.5 uppercase">
                {unit.label}
              </div>
            </div>
          ))}
        </div>
      </div>
    );

  return (
    <div className="space-y-3 sm:space-y-4 w-full max-w-full overflow-x-clip">
      {/* Standalone Official Header (no menu links) */}
      {standalone && (
        <div className="no-print bg-white rounded-2xl border border-sky-200/80 shadow-xs overflow-hidden">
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
                <div className="text-[10px] sm:text-[11px] font-semibold text-sky-800 truncate">
                  {isEn ? 'Special Education Integrated Programme (PPKI)' : SCHOOL_INFO.program}
                </div>
              </div>
            </div>
            {!isSignedIn && (
              <button
                type="button"
                onClick={onRequestLogin}
                className="inline-flex items-center gap-1 h-7 px-2.5 text-[10px] font-semibold text-sky-900 bg-sky-50 hover:bg-sky-100 border border-sky-200 rounded-lg whitespace-nowrap shrink-0"
                title={isEn ? 'For Teachers / Owner only' : 'Untuk Guru / Owner sahaja'}
              >
                <LogIn className="w-3 h-3 shrink-0" />
                Admin
              </button>
            )}
          </div>
        </div>
      )}

      {/* Heading & Copy Parent Link */}
      <div className="no-print flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <h1 className="text-base sm:text-2xl font-bold text-sky-950 tracking-tight leading-snug">
          {isEn
            ? "New Student Registration, SMK Dato' Wan Mohd Saman"
            : 'Pendaftaran Murid Baharu, SMK Dato Wan Mohd Saman'}
        </h1>

        {!standalone && canEdit && (
          <div className="flex flex-wrap items-center gap-1.5 self-start sm:self-center">
            <button
              type="button"
              onClick={openMaklumanModal}
              className="inline-flex items-center justify-center gap-1 h-8 px-3 text-[11px] font-bold text-white bg-[#047857] hover:bg-[#065F46] rounded-lg shadow-xs whitespace-nowrap shrink-0"
            >
              <Megaphone className="w-3.5 h-3.5 shrink-0" />
              {isEn ? 'Announcement' : 'Makluman'}
            </button>
            <button
              type="button"
              onClick={() => void handleCopyWarisLink()}
              className="inline-flex items-center justify-center gap-1 h-8 px-3 text-[11px] font-semibold text-sky-900 bg-white hover:bg-sky-50 border border-sky-200 rounded-lg shadow-xs whitespace-nowrap shrink-0"
            >
              {copiedLink ? (
                <Check className="w-3 h-3 text-emerald-700 shrink-0" />
              ) : (
                <Copy className="w-3 h-3 text-sky-700 shrink-0" />
              )}
              {copiedLink
                ? isEn
                  ? 'Link Copied'
                  : 'Pautan Disalin'
                : isEn
                ? 'Copy Parent Link'
                : 'Salin Pautan Waris'}
            </button>
          </div>
        )}
      </div>

      {/* Nota Aluan & Pertanyaan WhatsApp */}
      <section className="no-print bg-white rounded-2xl border border-sky-200/80 shadow-xs overflow-hidden">
        <div className="h-1 bg-gradient-to-r from-[#0284C7] via-[#0EA5E9] to-[#16A34A]" />
        <div className="p-3 sm:p-4 space-y-2.5">
          <p className="text-[11px] sm:text-sm text-slate-800 leading-relaxed">
            {isEn ? (
              <>
                <strong>Note:</strong> Assalamualaikum and warm greetings. Welcome to all parents,
                guardians, and new students. Welcome to the PPKI SMK Dato&apos; Wan Mohd Saman
                community. May we work together to build excellence, noble character, and student
                success here.
              </>
            ) : (
              <>
                <strong>Nota :</strong> Assalamualaikum dan Salam Sejahtera. Selamat datang
                diucapkan kepada waris dan murid baharu. Selamat menjadi warga PPKI SMK Dato&apos;
                Wan Mohd Saman. Semoga sama-sama kita bekerjasama membina kecemerlangan, sahsiah
                terpuji dan kejayaan murid di sini.
              </>
            )}
          </p>

          <div className="rounded-xl border border-emerald-200 bg-emerald-50/80 px-3 py-2.5 space-y-2">
            <p className="text-[11px] sm:text-xs text-emerald-950 leading-relaxed">
              {isEn ? (
                <>
                  For any inquiries, please contact <strong>Cikgu Afiqah</strong> at{' '}
                  <a
                    href={WHATSAPP_AFIQAH_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-bold font-mono text-emerald-800 underline underline-offset-2 whitespace-nowrap"
                  >
                    0174689769
                  </a>{' '}
                  or <strong>Cikgu Jamilah (PKPK)</strong> at{' '}
                  <a
                    href={WHATSAPP_JAMILAH_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-bold font-mono text-emerald-800 underline underline-offset-2 whitespace-nowrap"
                  >
                    0164943727
                  </a>
                  .
                </>
              ) : (
                <>
                  Sebarang pertanyaan boleh berhubung dengan saya{' '}
                  <strong>Cikgu Afiqah</strong> di talian{' '}
                  <a
                    href={WHATSAPP_AFIQAH_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-bold font-mono text-emerald-800 underline underline-offset-2 whitespace-nowrap"
                  >
                    0174689769
                  </a>{' '}
                  atau <strong>Cikgu Jamilah (PKPK)</strong> di talian{' '}
                  <a
                    href={WHATSAPP_JAMILAH_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-bold font-mono text-emerald-800 underline underline-offset-2 whitespace-nowrap"
                  >
                    0164943727
                  </a>
                  .
                </>
              )}
            </p>
            <div className="grid grid-cols-2 sm:flex sm:flex-wrap gap-1.5">
              <a
                href={WHATSAPP_AFIQAH_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-1 h-8 px-2 rounded-lg bg-[#16A34A] hover:bg-[#15803D] text-white font-bold text-[10px] sm:text-xs shadow-xs whitespace-nowrap"
              >
                <MessageCircle className="w-3.5 h-3.5 shrink-0" />
                Cikgu Afiqah
              </a>
              <a
                href={WHATSAPP_JAMILAH_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-1 h-8 px-2 rounded-lg bg-[#047857] hover:bg-[#065F46] text-white font-bold text-[10px] sm:text-xs shadow-xs whitespace-nowrap"
              >
                <MessageCircle className="w-3.5 h-3.5 shrink-0" />
                Cikgu Jamilah (PKPK)
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* Countdown — 4/1/2027 */}
      <section className="no-print">
        {renderCountdownCard(
          isEn
            ? 'New Student Registration Form Submission Deadline'
            : 'Tarikh Penghantaran Borang Pendaftaran Murid Baharu',
          '4/1/2027',
          isEn
            ? 'The registration form submission period has ended.'
            : 'Tempoh penghantaran borang pendaftaran telah tamat.',
          submissionCountdown,
          'bg-gradient-to-br from-[#0369A1] via-[#0284C7] to-[#0EA5E9]'
        )}
      </section>

      {/* 2 Side-by-Side Action Buttons */}
      <section className="no-print grid grid-cols-1 sm:grid-cols-2 gap-2.5 py-0.5">
        <button
          type="button"
          disabled={isRegistrationClosed}
          onClick={openForm}
          className={`flex flex-col items-center justify-center gap-1 min-h-[64px] sm:min-h-[76px] px-4 py-3 rounded-2xl text-center transition-all ${
            isRegistrationClosed
              ? 'bg-slate-200 text-slate-500 border border-slate-300 cursor-not-allowed'
              : 'text-white bg-gradient-to-r from-[#0369A1] to-[#0284C7] hover:from-[#075985] hover:to-[#0369A1] shadow-md active:scale-[0.99]'
          }`}
        >
          <span className="inline-flex items-center gap-1.5 text-xs sm:text-base font-bold">
            {isRegistrationClosed ? (
              <Lock className="w-4 h-4 shrink-0" />
            ) : (
              <UserPlus className="w-4 h-4 sm:w-5 sm:h-5 shrink-0" />
            )}
            {isRegistrationClosed
              ? isEn
                ? 'New Student Registration is closed.'
                : 'Pendaftaran Murid Baharu telah ditutup.'
              : isEn
              ? 'New Student Registration'
              : 'Pendaftaran Murid Baharu'}
          </span>
          {!isRegistrationClosed && (
            <span className="text-[10px] sm:text-[11px] font-medium text-sky-100">
              {isEn ? 'Fill in without signing in' : 'Isi tanpa perlu log masuk'}
            </span>
          )}
        </button>

        <a
          href={TEMPAHAN_BAJU_LINK}
          target="_blank"
          rel="noopener noreferrer"
          className="flex flex-col items-center justify-center gap-1 min-h-[64px] sm:min-h-[76px] px-4 py-3 rounded-2xl text-center text-white bg-gradient-to-r from-[#9D174D] via-[#BE185D] to-[#DB2777] hover:from-[#831843] hover:to-[#BE185D] shadow-md active:scale-[0.99] transition-all"
        >
          <span className="inline-flex items-center justify-center gap-1.5 text-xs sm:text-sm font-bold leading-tight">
            <Shirt className="w-4 h-4 shrink-0" />
            <span>
              {isEn
                ? "MBPK Shirt Order — SMK Dato' Wan Mohd Saman"
                : "Tempahan Baju MBPK SMK Dato' Wan Mohd Saman"}
            </span>
            <ExternalLink className="w-3.5 h-3.5 shrink-0 opacity-90" />
          </span>
          <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-white/20 text-[10px] font-bold text-white">
            {isEn ? 'Compulsory for parents/guardians' : 'Wajib diisi oleh waris'}
          </span>
        </a>
      </section>

      {/* Senarai Nama Murid Berdaftar (Phone strictly hidden on public view!) */}
      <section className="no-print bg-white rounded-2xl border border-sky-200/80 shadow-xs overflow-hidden">
        <div className="px-3 py-2.5 border-b border-sky-100 bg-sky-50/60 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Users className="w-4 h-4 text-sky-700 shrink-0" />
            <h2 className="text-xs sm:text-sm font-bold text-sky-950 truncate">
              {isEn ? 'Registered Student List' : 'Senarai Nama Murid Berdaftar'}
            </h2>
            <span className="text-[10px] font-mono font-bold text-sky-800 bg-sky-100 px-1.5 py-0.5 rounded-md shrink-0">
              {records.length}
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <div className="relative flex-1 sm:w-48">
              <Search className="w-3.5 h-3.5 text-sky-600 absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={isEn ? 'Search student / school...' : 'Cari murid / sekolah...'}
                className="w-full h-8 pl-7 pr-6 text-[11px] bg-white border border-sky-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-400/40"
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

            {!standalone && canEdit && records.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  exportNewStudentRegistrationsExcel(records);
                  onToast(
                    isEn
                      ? 'New Student Registration Excel file downloaded.'
                      : 'Fail Excel Senarai Pendaftaran Murid Baharu dimuat turun.'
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

        {/* Neat 5-Column Table */}
        <div className="overflow-x-auto">
          <table className="w-full min-w-[540px] md:min-w-full border-collapse text-[10px] sm:text-xs">
            <thead>
              <tr className="bg-sky-100/80 text-sky-950 border-b-2 border-sky-200">
                <th className="py-2 px-1.5 sm:px-2.5 text-center font-bold border-r border-sky-200/70 w-9 sm:w-12">
                  {isEn ? 'No.' : 'Bil'}
                </th>
                <th className="py-2 px-2 sm:px-3 text-left font-bold border-r border-sky-200/70">
                  {isEn ? 'Student Full Name' : 'Nama Penuh Murid'}
                </th>
                <th className="py-2 px-2 sm:px-3 text-left font-bold border-r border-sky-200/70">
                  {isEn ? 'Primary School' : 'Sek Rendah Anak'}
                </th>
                <th className="py-2 px-2 sm:px-3 text-left font-bold border-r border-sky-200/70">
                  {isEn ? 'Parent Full Name' : 'Nama Penuh Waris'}
                </th>
                <th className="py-2 px-2 sm:px-3 text-left font-bold w-36 sm:w-52">
                  {isEn ? 'Parent Phone No.' : 'No Telefon Waris'}
                </th>
                {!standalone && isAdmin && (
                  <th className="py-2 px-1.5 sm:px-2 text-center font-bold border-l border-sky-200/70 w-12 sm:w-16">
                    {isEn ? 'Delete' : 'Padam'}
                  </th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {filteredRecords.length === 0 ? (
                <tr>
                  <td
                    colSpan={!standalone && isAdmin ? 6 : 5}
                    className="py-8 px-3 text-center text-slate-500 text-[11px] sm:text-xs"
                  >
                    {isEn
                      ? 'No new student registration records yet.'
                      : 'Belum ada rekod pendaftaran murid baharu.'}
                  </td>
                </tr>
              ) : (
                filteredRecords.map((rec, idx) => {
                  const waIbu =
                    canViewPhones && rec.noTelIbu
                      ? buildWhatsAppUrl(rec.noTelIbu, rec.namaMurid)
                      : null;
                  const waAyah =
                    canViewPhones && rec.noTelAyah
                      ? buildWhatsAppUrl(rec.noTelAyah, rec.namaMurid)
                      : null;
                  return (
                    <tr
                      key={rec.id}
                      className={`${
                        idx % 2 === 1 ? 'bg-slate-50/50' : 'bg-white'
                      } hover:bg-sky-50/50 align-top`}
                    >
                      <td className="py-2 px-1.5 sm:px-2.5 text-center font-mono font-semibold text-slate-600 border-r border-slate-100">
                        {idx + 1}
                      </td>
                      <td className="py-2 px-2 sm:px-3 font-bold text-slate-900 border-r border-slate-100 leading-snug">
                        {rec.namaMurid}
                      </td>
                      <td className="py-2 px-2 sm:px-3 text-slate-700 border-r border-slate-100 leading-snug">
                        {rec.sekolahRendah}
                      </td>
                      <td className="py-2 px-2 sm:px-3 font-medium text-slate-800 border-r border-slate-100 leading-snug">
                        {rec.namaWaris}
                      </td>
                      <td className="py-2 px-2 sm:px-3 space-y-1">
                        {!canViewPhones ? (
                          <span className="inline-flex items-center gap-1 text-[9.5px] sm:text-[10.5px] text-slate-400">
                            <Lock className="w-2.5 h-2.5 sm:w-3 sm:h-3 shrink-0" />
                            {isEn ? 'Hidden (Admin only)' : 'Disorok (Admin sahaja)'}
                          </span>
                        ) : (
                          <>
                            {rec.noTelIbu && (
                              <div className="flex items-center gap-1 flex-wrap">
                                <span className="text-[8.5px] sm:text-[9.5px] font-bold uppercase text-pink-700 bg-pink-50 border border-pink-200 px-1 py-0.5 rounded leading-none">
                                  {isEn ? 'Mother' : 'Ibu'}
                                </span>
                                {waIbu ? (
                                  <a
                                    href={waIbu}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-0.5 font-mono font-bold text-emerald-700 hover:text-emerald-900 underline underline-offset-2 whitespace-nowrap"
                                  >
                                    <MessageCircle className="w-2.5 h-2.5 sm:w-3 sm:h-3 shrink-0" />
                                    {rec.noTelIbu}
                                  </a>
                                ) : (
                                  <span className="font-mono text-slate-700 whitespace-nowrap">
                                    {rec.noTelIbu}
                                  </span>
                                )}
                              </div>
                            )}
                            {rec.noTelAyah && (
                              <div className="flex items-center gap-1 flex-wrap">
                                <span className="text-[8.5px] sm:text-[9.5px] font-bold uppercase text-blue-700 bg-blue-50 border border-blue-200 px-1 py-0.5 rounded leading-none">
                                  {isEn ? 'Father' : 'Ayah'}
                                </span>
                                {waAyah ? (
                                  <a
                                    href={waAyah}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-0.5 font-mono font-bold text-emerald-700 hover:text-emerald-900 underline underline-offset-2 whitespace-nowrap"
                                  >
                                    <MessageCircle className="w-2.5 h-2.5 sm:w-3 sm:h-3 shrink-0" />
                                    {rec.noTelAyah}
                                  </a>
                                ) : (
                                  <span className="font-mono text-slate-700 whitespace-nowrap">
                                    {rec.noTelAyah}
                                  </span>
                                )}
                              </div>
                            )}
                          </>
                        )}
                      </td>
                      {!standalone && isAdmin && (
                        <td className="py-2 px-1.5 sm:px-2 text-center border-l border-slate-100">
                          <button
                            type="button"
                            onClick={() => void handleDelete(rec.id)}
                            className="p-1 sm:p-1.5 text-red-600 hover:bg-red-50 rounded-lg"
                            title={isEn ? 'Delete (Owner only)' : 'Padam (Owner sahaja)'}
                            aria-label={isEn ? 'Delete' : 'Padam'}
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
      </section>

      {/* MODAL: Borang Pendaftaran Murid Baharu */}
      {formOpen && (
        <div className="no-print fixed inset-0 z-50 bg-black/55 backdrop-blur-xs p-2 sm:p-4 overflow-y-auto flex items-start justify-center">
          <form
            onSubmit={(e) => void handleSubmit(e)}
            className="w-full max-w-lg bg-white rounded-2xl shadow-2xl border border-sky-200 overflow-hidden my-auto max-h-[94dvh] flex flex-col"
          >
            <div className="h-1.5 w-full grid grid-cols-3 shrink-0">
              <div className="bg-[#0E5A36]" />
              <div className="bg-[#FACC15]" />
              <div className="bg-[#C81E1E]" />
            </div>

            <div className="px-4 py-3 border-b border-slate-200 flex items-start justify-between gap-2 bg-sky-50/70 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <LencanaSekolah size={38} />
                <div className="min-w-0">
                  <div className="text-xs font-bold text-slate-900 leading-tight">
                    {isEn ? 'New Student Registration Form' : 'Borang Pendaftaran Murid Baharu'}
                  </div>
                  <div className="text-[10.5px] font-semibold text-sky-800 leading-tight">
                    {SCHOOL_INFO.namaRingkas}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700 rounded-lg shrink-0"
                aria-label={isEn ? 'Close form' : 'Tutup borang'}
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 space-y-3 overflow-y-auto text-[11px] sm:text-xs">
              <div>
                <label className="block font-bold text-slate-800 mb-1">
                  {isEn ? '1. Parent / Guardian Full Name' : '1. Nama Penuh Waris'}{' '}
                  <span className="text-red-600">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={namaWaris}
                  onChange={(e) => setNamaWaris(e.target.value)}
                  placeholder={isEn ? 'Example: Ahmad bin Ismail' : 'Contoh: Ahmad bin Ismail'}
                  className="w-full h-9 px-3 border border-slate-300 rounded-xl text-xs"
                />
              </div>

              <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-3 space-y-2">
                <div className="font-bold text-emerald-950">
                  {isEn
                    ? '2. Active Parent Phone No. (Mother / Father — Optional)'
                    : '2. No. Telefon Waris Aktif (Ibu / Ayah — Pilihan)'}
                </div>
                <div className="text-[10px] text-emerald-800 flex items-center gap-1">
                  <Lock className="w-3 h-3 shrink-0" />
                  {isEn
                    ? 'Phone numbers are hidden on the public view & visible only to Admin/Teachers.'
                    : 'No. telefon disorokkan pada paparan umum & hanya dilihat oleh Admin/Guru.'}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[10.5px] font-semibold text-slate-700 mb-0.5">
                      {isEn ? "Mother's Phone No. (Optional)" : 'No. Telefon Ibu (Pilihan)'}
                    </label>
                    <input
                      type="tel"
                      value={noTelIbu}
                      onChange={(e) => setNoTelIbu(e.target.value)}
                      placeholder={isEn ? 'Example: 0123456789' : 'Contoh: 0123456789'}
                      className="w-full h-9 px-3 bg-white border border-slate-300 rounded-xl font-mono text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[10.5px] font-semibold text-slate-700 mb-0.5">
                      {isEn ? "Father's Phone No. (Optional)" : 'No. Telefon Ayah (Pilihan)'}
                    </label>
                    <input
                      type="tel"
                      value={noTelAyah}
                      onChange={(e) => setNoTelAyah(e.target.value)}
                      placeholder={isEn ? 'Example: 0198765432' : 'Contoh: 0198765432'}
                      className="w-full h-9 px-3 bg-white border border-slate-300 rounded-xl font-mono text-xs"
                    />
                  </div>
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-800 mb-1">
                  {isEn ? '3. Student Full Name' : '3. Nama Penuh Murid'}{' '}
                  <span className="text-red-600">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={namaMurid}
                  onChange={(e) => setNamaMurid(e.target.value)}
                  placeholder={
                    isEn ? 'Example: Muhammad Adam bin Ahmad' : 'Contoh: Muhammad Adam bin Ahmad'
                  }
                  className="w-full h-9 px-3 border border-slate-300 rounded-xl uppercase text-xs"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-800 mb-1">
                  {isEn ? "4. Child's Previous Primary School" : '4. Sekolah Rendah Anak'}{' '}
                  <span className="text-red-600">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={sekolahRendah}
                  onChange={(e) => setSekolahRendah(e.target.value)}
                  placeholder={
                    isEn
                      ? "Example: SK Dato' Wan Mohd Saman"
                      : "Contoh: SK Dato' Wan Mohd Saman"
                  }
                  className="w-full h-9 px-3 border border-slate-300 rounded-xl text-xs"
                />
              </div>
            </div>

            <div className="px-4 py-3 border-t border-slate-200 bg-slate-50 flex items-center justify-end gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="h-9 px-4 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-xl"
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
                  ? 'Save Registration'
                  : 'Simpan Pendaftaran'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: Makluman */}
      {maklumanOpen && (
        <div className="no-print fixed inset-0 z-50 bg-black/55 backdrop-blur-xs p-2 sm:p-4 overflow-y-auto flex items-start justify-center">
          <div className="w-full max-w-lg bg-white rounded-2xl shadow-2xl border border-emerald-200 overflow-hidden my-auto max-h-[94dvh] flex flex-col">
            <div className="px-4 py-3 bg-gradient-to-r from-[#047857] to-[#16A34A] text-white flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2 min-w-0">
                <Megaphone className="w-4 h-4 shrink-0" />
                <h3 className="text-xs sm:text-sm font-bold truncate">
                  {isEn ? 'Announcement' : 'Makluman'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setMaklumanOpen(false)}
                className="p-1 hover:bg-white/20 rounded-lg shrink-0"
                aria-label={isEn ? 'Close announcement' : 'Tutup makluman'}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3.5 sm:p-4 space-y-3.5 overflow-y-auto text-[11px] sm:text-xs">
              {/* 1. Perkara yang ingin disampaikan */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="makluman-textarea" className="font-bold text-slate-900">
                    {isEn ? 'Message to send' : 'Perkara yang ingin disampaikan'}
                  </label>
                  <button
                    type="button"
                    onClick={() => void handleCopyMaklumanMessage()}
                    className="inline-flex items-center gap-1 h-6 px-2 rounded-md bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-[10px]"
                  >
                    <Copy className="w-3 h-3" />
                    {isEn ? 'Copy Message' : 'Salin Mesej'}
                  </button>
                </div>
                <textarea
                  id="makluman-textarea"
                  rows={5}
                  value={maklumanText}
                  onChange={(e) => setMaklumanText(e.target.value)}
                  placeholder={
                    isEn
                      ? 'Write the announcement message to send to parents/guardians...'
                      : 'Tulis perkara / makluman yang ingin disampaikan kepada waris...'
                  }
                  className="w-full p-3 border border-slate-300 rounded-xl text-xs leading-relaxed focus:outline-none focus:ring-2 focus:ring-emerald-400/50 resize-y"
                />
              </div>

              {/* 2. Hantar kepada No. Telefon Waris (tick) */}
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold text-emerald-950">
                    {isEn ? 'Send to Parent Phone No.' : 'Hantar kepada No. Telefon Waris'}
                    <span className="ml-1.5 font-mono text-[10px] font-bold text-emerald-800 bg-emerald-100 px-1.5 py-0.5 rounded-md">
                      {selectedRecipientList.length}/{warisRecipients.length}
                    </span>
                  </span>
                  {warisRecipients.length > 0 && (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={toggleAllRecipients}
                        className="h-6 px-2 rounded-md bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-900 font-bold text-[10px]"
                      >
                        {selectedRecipientList.length === warisRecipients.length
                          ? isEn
                            ? 'Clear'
                            : 'Kosongkan'
                          : isEn
                          ? 'Select All'
                          : 'Pilih Semua'}
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleCopySelectedPhones()}
                        className="h-6 px-2 rounded-md bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-[10px]"
                      >
                        {isEn ? 'Copy No.' : 'Salin No.'}
                      </button>
                    </div>
                  )}
                </div>

                {warisRecipients.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 px-3 py-5 text-center text-[11px] text-slate-500">
                    {isEn
                      ? 'No parent phone numbers in the registration list yet.'
                      : 'Belum ada No. Telefon Waris dalam senarai pendaftaran.'}
                  </div>
                ) : (
                  <div className="max-h-60 overflow-y-auto divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
                    {warisRecipients.map((r) => {
                      const checked = Boolean(selectedRecipients[r.key]);
                      const sent = Boolean(sentRecipients[r.key]);
                      const waHref = buildMaklumanWhatsAppUrl(r.phone, maklumanText);

                      return (
                        <div
                          key={r.key}
                          className={`px-2.5 py-2 flex items-center justify-between gap-2 transition-colors ${
                            checked ? 'bg-emerald-50/70' : 'hover:bg-slate-50'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() =>
                              setSelectedRecipients((prev) => ({
                                ...prev,
                                [r.key]: !prev[r.key],
                              }))
                            }
                            className="flex items-center gap-2 min-w-0 flex-1 text-left"
                          >
                            <span
                              className={`w-4.5 h-4.5 rounded-md border flex items-center justify-center shrink-0 ${
                                checked
                                  ? 'bg-[#047857] border-[#047857] text-white'
                                  : 'bg-white border-slate-300'
                              }`}
                            >
                              {checked && <Check className="w-3 h-3 stroke-[3]" />}
                            </span>
                            <div className="min-w-0">
                              <div className="text-[11px] font-bold text-slate-900 truncate">
                                {r.namaMurid}
                              </div>
                              <div className="text-[10px] text-slate-600 flex flex-wrap items-center gap-1">
                                <span
                                  className={`px-1 py-0.2 rounded text-[9px] font-bold uppercase ${
                                    r.label === 'Ibu'
                                      ? 'bg-pink-100 text-pink-800'
                                      : 'bg-blue-100 text-blue-800'
                                  }`}
                                >
                                  {isEn ? (r.label === 'Ibu' ? 'Mother' : 'Father') : r.label}
                                </span>
                                <span className="font-mono font-semibold text-slate-800">
                                  {r.phone}
                                </span>
                                <span className="truncate text-slate-500">· {r.namaWaris}</span>
                              </div>
                            </div>
                          </button>

                          {checked && waHref && maklumanText.trim().length > 0 && (
                            <a
                              href={waHref}
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={() =>
                                setSentRecipients((prev) => ({ ...prev, [r.key]: true }))
                              }
                              className={`inline-flex items-center gap-1 h-7 px-2 rounded-lg text-[10px] font-bold whitespace-nowrap shrink-0 transition-colors ${
                                sent
                                  ? 'bg-emerald-100 text-emerald-900 border border-emerald-300'
                                  : 'bg-[#16A34A] hover:bg-[#15803D] text-white shadow-2xs'
                              }`}
                            >
                              {sent ? (
                                <>
                                  <Check className="w-3 h-3" />
                                  {isEn ? 'Sent' : 'Dihantar'}
                                </>
                              ) : (
                                <>
                                  <Send className="w-3 h-3" />
                                  {isEn ? 'Send' : 'Hantar'}
                                </>
                              )}
                            </a>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}

                {selectedRecipientList.length > 0 && maklumanText.trim().length === 0 && (
                  <div className="text-[10px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5">
                    {isEn
                      ? 'Write a message above to activate the Send WhatsApp buttons.'
                      : 'Tulis perkara yang ingin disampaikan di atas untuk mengaktifkan butang Hantar WhatsApp.'}
                  </div>
                )}
              </div>
            </div>

            <div className="px-4 py-3 border-t border-slate-200 bg-slate-50 flex items-center justify-end gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setMaklumanOpen(false)}
                className="h-9 px-4 text-xs font-bold text-white bg-[#047857] hover:bg-[#065F46] rounded-xl"
              >
                {isEn ? 'Close' : 'Tutup'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
