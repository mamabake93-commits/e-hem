import React from 'react';
import {
  ImagePlus,
  Plus,
  RotateCcw,
  Save,
  Trash2,
  UserPlus,
} from 'lucide-react';
import {
  MAX_LENGTHS,
  type SchoolMemberRecord,
  type SchoolSettingsRecord,
  type StaffMemberRecord,
  type UserRole,
} from '../types';
import {
  addOrUpdateSchoolMember,
  addStaffMember,
  deleteStaffMember,
  fetchSchoolMembers,
  saveSchoolSettings,
} from '../lib/dataService';
import {
  getCustomLogo,
  LencanaSekolah,
  LencanaTS25,
  setCustomLogo,
} from './OfficialCrests';
import { DieCutIconSticker } from './DieCutSticker';
import { BackToHomeButton } from './BackToHomeButton';

interface SettingsViewProps {
  settings: SchoolSettingsRecord | null;
  staff: StaffMemberRecord[];
  isAdmin: boolean;
  canEdit: boolean;
  currentUserUid: string;
  onRefresh: () => Promise<void>;
  lang?: 'bm' | 'en';
  onGoHome: () => void;
  onToast: (msg: string, tone?: 'success' | 'error') => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  settings,
  staff,
  isAdmin,
  canEdit,
  currentUserUid,
  onRefresh,
  lang = 'bm',
  onGoHome,
  onToast,
}) => {
  const isEn = lang === 'en';
  const [namaPengetua, setNamaPengetua] = React.useState(settings?.namaPengetua || '');
  const [namaPkPpki, setNamaPkPpki] = React.useState(settings?.namaPkPpki || '');
  const [namaPenyelarasHem, setNamaPenyelarasHem] = React.useState(
    settings?.namaPenyelarasHem || ''
  );
  const [tahunSesi, setTahunSesi] = React.useState(
    settings?.tahunSesi ?? new Date().getFullYear()
  );
  const [jumlahGuruDefault, setJumlahGuruDefault] = React.useState(
    settings?.jumlahGuruDefault ?? 10
  );
  const [jumlahPpmDefault, setJumlahPpmDefault] = React.useState(
    settings?.jumlahPpmDefault ?? 4
  );
  const [savingSettings, setSavingSettings] = React.useState(false);

  const [newStaffName, setNewStaffName] = React.useState('');
  const [newStaffRole, setNewStaffRole] = React.useState<'Guru' | 'PPM'>('Guru');
  const [addingStaff, setAddingStaff] = React.useState(false);

  const [members, setMembers] = React.useState<SchoolMemberRecord[]>([]);
  const [memberUid, setMemberUid] = React.useState('');
  const [memberName, setMemberName] = React.useState('');
  const [memberEmail, setMemberEmail] = React.useState('');
  const [memberRole, setMemberRole] = React.useState<UserRole>('viewer');

  const [hasCustomSchoolLogo, setHasCustomSchoolLogo] = React.useState(
    () => Boolean(getCustomLogo('school'))
  );
  const [hasCustomTs25Logo, setHasCustomTs25Logo] = React.useState(
    () => Boolean(getCustomLogo('ts25'))
  );

  React.useEffect(() => {
    setNamaPengetua(settings?.namaPengetua || '');
    setNamaPkPpki(settings?.namaPkPpki || '');
    setNamaPenyelarasHem(settings?.namaPenyelarasHem || '');
    setTahunSesi(settings?.tahunSesi ?? new Date().getFullYear());
    setJumlahGuruDefault(settings?.jumlahGuruDefault ?? 10);
    setJumlahPpmDefault(settings?.jumlahPpmDefault ?? 4);
  }, [settings]);

  React.useEffect(() => {
    if (!isAdmin) return;
    fetchSchoolMembers()
      .then(setMembers)
      .catch(() => setMembers([]));
  }, [isAdmin]);

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin) {
      onToast('Hanya pentadbir boleh mengemaskini tetapan rasmi sekolah.', 'error');
      return;
    }
    setSavingSettings(true);
    try {
      await saveSchoolSettings({
        namaPengetua,
        namaPkPpki,
        namaPenyelarasHem,
        tahunSesi,
        jumlahGuruDefault,
        jumlahPpmDefault,
      });
      await onRefresh();
      onToast('Tetapan sekolah berjaya disimpan.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal menyimpan tetapan.', 'error');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleAddStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newStaffName.trim().length < 2) return;
    setAddingStaff(true);
    try {
      await addStaffMember(newStaffName.toUpperCase(), newStaffRole);
      setNewStaffName('');
      await onRefresh();
      onToast('Rekod staf berjaya ditambah.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal menambah staf.', 'error');
    } finally {
      setAddingStaff(false);
    }
  };

  const handleDeleteStaff = async (id: string) => {
    try {
      await deleteStaffMember(id);
      await onRefresh();
      onToast('Staf telah dipadam.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal memadam staf.', 'error');
    }
  };

  const handleLogoUpload = (type: 'school' | 'ts25', file: File | undefined) => {
    if (!file) return;
    if (file.size > 1_500_000) {
      onToast('Saiz imej terlalu besar (had 1.5 MB).', 'error');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : null;
      if (!result) return;
      setCustomLogo(type, result);
      if (type === 'school') setHasCustomSchoolLogo(true);
      else setHasCustomTs25Logo(true);
      onToast(
        type === 'school'
          ? 'Lencana sekolah rasmi berjaya dikemaskini untuk cetakan.'
          : 'Lencana TS25 berjaya dikemaskini untuk cetakan.'
      );
    };
    reader.readAsDataURL(file);
  };

  const handleResetLogo = (type: 'school' | 'ts25') => {
    setCustomLogo(type, null);
    if (type === 'school') setHasCustomSchoolLogo(false);
    else setHasCustomTs25Logo(false);
    onToast('Lencana dikembalikan ke versi asal.');
  };

  const handleAddMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!memberUid.trim() || !memberName.trim()) return;
    try {
      await addOrUpdateSchoolMember({
        uid: memberUid,
        displayName: memberName,
        email: memberEmail,
        role: memberRole,
        active: true,
      });
      setMemberUid('');
      setMemberName('');
      setMemberEmail('');
      const updated = await fetchSchoolMembers();
      setMembers(updated);
      onToast(`Akses pengguna berjaya ditambah sebagai ${memberRole === 'viewer' ? 'Viewer' : memberRole === 'editor' ? 'Editor' : 'Admin'}.`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal mengemaskini akses staf.', 'error');
    }
  };

  const handleSwitchMemberRole = async (m: SchoolMemberRecord, nextRole: UserRole) => {
    try {
      await addOrUpdateSchoolMember({
        uid: m.uid,
        displayName: m.displayName,
        email: m.email || '',
        role: nextRole,
        active: m.active,
      });
      const updated = await fetchSchoolMembers();
      setMembers(updated);
      onToast(`Peranan ${m.displayName} ditukar kepada ${nextRole === 'viewer' ? 'Viewer' : nextRole === 'editor' ? 'Editor' : 'Admin'}.`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal menukar peranan.', 'error');
    }
  };

  const handleToggleMemberActive = async (m: SchoolMemberRecord) => {
    try {
      await addOrUpdateSchoolMember({
        uid: m.uid,
        displayName: m.displayName,
        email: m.email || '',
        role: m.role,
        active: !m.active,
      });
      const updated = await fetchSchoolMembers();
      setMembers(updated);
      onToast(`Akses ${m.displayName} kini ${!m.active ? 'Aktif' : 'Disekat'}.`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal mengemaskini status.', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <DieCutIconSticker variant="blue" icon="settings" size="sm" tilt={2.5} />
          <div>
            <h2 className="text-xl sm:text-2xl font-bold text-[#1E3A8A] tracking-tight">
              {isEn ? 'System Settings' : 'Tetapan Sistem'}
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
              {isEn
                ? 'Manage administrator details, official print crest, and PPKI teacher & PPM directory.'
                : 'Urus maklumat pentadbir, lencana rasmi cetakan, dan direktori guru serta PPM PPKI.'}
            </p>
          </div>
        </div>
        <BackToHomeButton
          label={isEn ? 'Back to Home' : 'Kembali ke Utama'}
          onClick={onGoHome}
        />
      </div>

      {/* Logo Upload Card */}
      <div className="apple-card rounded-3xl overflow-hidden">
        <div className="h-1.5 bg-gradient-to-r from-[#1E3A8A] via-blue-600 to-sky-500" />
        <div className="p-5 sm:p-6 space-y-4">
        <div>
          <h3 className="text-sm font-bold text-[#1E3A8A]">
            {isEn
              ? 'Official Print Crest (Document Header)'
              : 'Lencana Rasmi Cetakan (Header Dokumen)'}
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Muat naik imej PNG/JPG sebenar lencana sekolah dan TS25 untuk digunakan pada kepala surat cetakan (disimpan setempat pada pelayar ini).
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="border border-blue-100 bg-white/80 rounded-2xl p-4 flex items-center gap-4">
            <LencanaSekolah size={64} />
            <div className="flex-1 min-w-0">
              <div className="text-sm font-semibold text-slate-900">
                Lencana Sekolah (Kiri)
              </div>
              <div className="text-xs text-slate-500 mt-0.5">
                {hasCustomSchoolLogo ? 'Menggunakan imej tersuai' : 'Menggunakan lencana rasmi SMKDWMS'}
              </div>
              <div className="mt-2.5 flex flex-wrap items-center gap-2">
                <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-blue-900 bg-blue-50 hover:bg-blue-100 rounded-md cursor-pointer">
                  <ImagePlus className="w-3.5 h-3.5" />
                  Muat Naik
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="hidden"
                    onChange={(e) => handleLogoUpload('school', e.target.files?.[0])}
                  />
                </label>
                {hasCustomSchoolLogo && (
                  <button
                    type="button"
                    onClick={() => handleResetLogo('school')}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs text-slate-600 hover:text-slate-900 border border-slate-200 rounded-md"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Asal
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="border border-blue-100 bg-white/80 rounded-2xl p-4 flex items-center gap-4">
            <LencanaTS25 size={64} />
            <div className="flex-1 min-w-0">
              <div className="text-sm font-semibold text-slate-900">Lencana TS25 (Kanan)</div>
              <div className="text-xs text-slate-500 mt-0.5">
                {hasCustomTs25Logo ? 'Menggunakan imej tersuai' : 'Menggunakan lencana rasmi TS25'}
              </div>
              <div className="mt-2.5 flex flex-wrap items-center gap-2">
                <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-blue-900 bg-blue-50 hover:bg-blue-100 rounded-md cursor-pointer">
                  <ImagePlus className="w-3.5 h-3.5" />
                  Muat Naik
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="hidden"
                    onChange={(e) => handleLogoUpload('ts25', e.target.files?.[0])}
                  />
                </label>
                {hasCustomTs25Logo && (
                  <button
                    type="button"
                    onClick={() => handleResetLogo('ts25')}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs text-slate-600 hover:text-slate-900 border border-slate-200 rounded-md"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Asal
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
        </div>
      </div>

      {/* School Info + Staff Directory */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <form
          onSubmit={handleSaveSettings}
          className="apple-card rounded-3xl overflow-hidden"
        >
          <div className="h-1.5 bg-gradient-to-r from-[#1E3A8A] via-blue-600 to-sky-500" />
          <div className="p-5 sm:p-6 space-y-4">
          <h3 className="text-sm font-bold text-[#1E3A8A]">Maklumat Pentadbiran PPKI</h3>
          <div className="space-y-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Nama Pengetua
              </label>
              <input
                type="text"
                disabled={!isAdmin}
                maxLength={MAX_LENGTHS.nama}
                value={namaPengetua}
                onChange={(e) => setNamaPengetua(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg disabled:bg-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Nama Penolong Kanan PPKI (Penyemak Laporan)
              </label>
              <input
                type="text"
                disabled={!isAdmin}
                maxLength={MAX_LENGTHS.nama}
                value={namaPkPpki}
                onChange={(e) => setNamaPkPpki(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg disabled:bg-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Nama Penyelaras HEM PPKI
              </label>
              <input
                type="text"
                disabled={!isAdmin}
                maxLength={MAX_LENGTHS.nama}
                value={namaPenyelarasHem}
                onChange={(e) => setNamaPenyelarasHem(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg disabled:bg-slate-100"
              />
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Tahun Sesi</label>
                <input
                  type="number"
                  min={2020}
                  max={2040}
                  disabled={!isAdmin}
                  value={tahunSesi}
                  onChange={(e) => setTahunSesi(Number(e.target.value) || new Date().getFullYear())}
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg disabled:bg-slate-100"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Bil. Guru
                </label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  disabled={!isAdmin}
                  value={jumlahGuruDefault}
                  onChange={(e) => setJumlahGuruDefault(Number(e.target.value) || 0)}
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg disabled:bg-slate-100"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Bil. PPM</label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  disabled={!isAdmin}
                  value={jumlahPpmDefault}
                  onChange={(e) => setJumlahPpmDefault(Number(e.target.value) || 0)}
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg disabled:bg-slate-100"
                />
              </div>
            </div>
          </div>

          {isAdmin && (
            <div className="pt-2 flex justify-end">
              <button
                type="submit"
                disabled={savingSettings}
                className="h-9 inline-flex items-center justify-center gap-1.5 px-3 text-xs font-semibold text-white bg-[#1E3A8A] hover:bg-blue-800 rounded-xl shadow-sm whitespace-nowrap shrink-0 disabled:opacity-60"
              >
                <Save className="w-3.5 h-3.5 shrink-0" />
                {savingSettings ? '...' : 'Simpan Tetapan'}
              </button>
            </div>
          )}
          </div>
        </form>

        {/* Direktori Guru & PPM */}
        <div className="apple-card rounded-3xl overflow-hidden">
          <div className="h-1.5 bg-gradient-to-r from-[#1E3A8A] via-blue-600 to-sky-500" />
          <div className="p-5 sm:p-6 space-y-4">
          <h3 className="text-sm font-bold text-[#1E3A8A]">
            Direktori Nama Guru & PPM ({staff.length})
          </h3>
          {isAdmin && (
            <form onSubmit={handleAddStaff} className="flex flex-wrap gap-2">
              <input
                type="text"
                maxLength={MAX_LENGTHS.nama}
                value={newStaffName}
                onChange={(e) => setNewStaffName(e.target.value)}
                placeholder="Nama penuh guru / PPM"
                className="flex-1 min-w-[180px] px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
              <select
                value={newStaffRole}
                onChange={(e) => setNewStaffRole(e.target.value as 'Guru' | 'PPM')}
                className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="Guru">Guru</option>
                <option value="PPM">PPM</option>
              </select>
              <button
                type="submit"
                disabled={addingStaff}
                className="h-9 inline-flex items-center justify-center gap-1.5 px-3 text-xs font-semibold text-white bg-[#1E3A8A] hover:bg-blue-800 rounded-xl shadow-sm whitespace-nowrap shrink-0 disabled:opacity-60"
              >
                <Plus className="w-3.5 h-3.5 shrink-0" />
                Tambah
              </button>
            </form>
          )}

          <div className="border border-slate-200 rounded-lg divide-y divide-slate-100 max-h-64 overflow-y-auto">
            {staff.length === 0 ? (
              <div className="p-5 text-center text-xs text-slate-500">
                Belum ada nama guru atau PPM didaftarkan.
              </div>
            ) : (
              staff.map((st) => (
                <div
                  key={st.id}
                  className="px-3.5 py-2.5 flex items-center justify-between gap-2 text-sm"
                >
                  <div className="min-w-0">
                    <div className="font-medium text-slate-900 truncate">{st.nama}</div>
                    <div className="text-xs text-slate-500">{st.jawatan}</div>
                  </div>
                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => handleDeleteStaff(st.id)}
                      className="p-1.5 text-slate-400 hover:text-red-700 hover:bg-red-50 rounded-md"
                      title="Padam staf"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              ))
            )}
          </div>
          </div>
        </div>
      </div>

      {/* Admin Access Management: Viewer & Editor */}
      {isAdmin && (
        <div className="apple-card rounded-3xl overflow-hidden">
          <div className="h-1.5 bg-gradient-to-r from-[#1E3A8A] via-blue-600 to-sky-500" />
          <div className="p-5 sm:p-6 space-y-4">
          <div>
            <h3 className="text-sm font-bold text-[#1E3A8A]">
              Urus Akses Pengguna (Viewer & Editor)
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              <strong>Viewer</strong>: lihat dashboard, kehadiran, laporan, cetak A4 & eksport Excel (tanpa akses maklumat peribadi/PII).{' '}
              <strong>Editor</strong>: boleh tambah & kemaskini murid, kehadiran dan laporan. UID anda:{' '}
              <span className="font-mono text-slate-700 select-all">{currentUserUid}</span>
            </p>
          </div>

          <form onSubmit={handleAddMember} className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
            <input
              type="text"
              value={memberUid}
              onChange={(e) => setMemberUid(e.target.value)}
              placeholder="UID Pengguna Google"
              className="px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
            />
            <input
              type="text"
              value={memberName}
              onChange={(e) => setMemberName(e.target.value)}
              placeholder="Nama Pengguna"
              className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
            <input
              type="email"
              value={memberEmail}
              onChange={(e) => setMemberEmail(e.target.value)}
              placeholder="Emel (pilihan)"
              className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
            <div className="flex gap-2">
              <select
                value={memberRole}
                onChange={(e) => setMemberRole(e.target.value as UserRole)}
                className="flex-1 px-2.5 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="viewer">Viewer (Lihat)</option>
                <option value="editor">Editor (Ubah)</option>
                <option value="admin">Admin (Penuh)</option>
              </select>
              <button
                type="submit"
                className="h-9 inline-flex items-center justify-center gap-1.5 px-3 text-xs font-semibold text-white bg-[#1E3A8A] hover:bg-blue-800 rounded-xl shadow-sm whitespace-nowrap shrink-0"
              >
                <UserPlus className="w-3.5 h-3.5 shrink-0" />
                Beri Akses
              </button>
            </div>
          </form>

          {members.length > 0 && (
            <div className="border border-slate-200 rounded-lg divide-y divide-slate-100">
              {members.map((m) => (
                <div
                  key={m.uid}
                  className="px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-sm"
                >
                  <div className="min-w-0">
                    <div className="font-medium text-slate-900 truncate">{m.displayName}</div>
                    <div className="text-xs text-slate-500 font-mono truncate">
                      {m.uid} {m.email ? `· ${m.email}` : ''}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <select
                      value={m.role}
                      onChange={(e) => handleSwitchMemberRole(m, e.target.value as UserRole)}
                      className="px-2.5 py-1.5 text-xs font-medium border border-slate-300 rounded-md bg-white"
                    >
                      <option value="viewer">Viewer</option>
                      <option value="editor">Editor</option>
                      <option value="admin">Admin</option>
                    </select>
                    <button
                      type="button"
                      onClick={() => handleToggleMemberActive(m)}
                      className={`px-2.5 py-1.5 text-xs font-medium rounded-md border ${
                        m.active
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                          : 'border-red-200 bg-red-50 text-red-800 hover:bg-red-100'
                      }`}
                    >
                      {m.active ? 'Aktif' : 'Disekat'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
          </div>
        </div>
      )}

      <div className="pt-2 flex justify-start">
        <BackToHomeButton onClick={onGoHome} />
      </div>
    </div>
  );
};
