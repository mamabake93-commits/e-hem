import React from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  CalendarCheck,
  ClipboardList,
  Database,
  Eye,
  LayoutDashboard,
  LogIn,
  LogOut,
  Menu,
  PencilLine,
  Settings,
  X,
} from 'lucide-react';
import {
  ADMIN_EMAIL,
  KELAS_LIST,
  SCHOOL_INFO,
  type AppView,
  type DutyReportRecord,
  type KelasName,
  type SchoolSettingsRecord,
  type StaffMemberRecord,
  type StudentRecord,
  type UserRole,
  type WeekMetaRecord,
  type WeeklyAttendanceRecord,
} from './types';
import {
  getSchoolWeekDates,
  getSchoolWeekNumber,
  getWeekStartSunday,
  isHolidayWeekLabel,
} from './lib/dateUtils';
import { getKpm2027HolidayLabels, getKpm2027Week } from './lib/academicCalendar2027';
import {
  fetchAllWeekMeta,
  fetchAttendanceForWeek,
  fetchDutyReports,
  fetchMyMemberProfile,
  fetchSchoolSettings,
  fetchStaffDirectory,
  fetchStudents,
  saveWeekMeta,
} from './lib/dataService';
import { exportWeeklyAttendanceExcel } from './lib/exportExcel';
import { auth, logoutUser, signInWithGoogle } from './lib/firebase';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LencanaSekolah } from './components/OfficialCrests';
import { DashboardView } from './components/DashboardView';
import { AttendanceView } from './components/AttendanceView';
import { DutyReportView } from './components/DutyReportView';
import { StudentsView } from './components/StudentsView';
import { SettingsView } from './components/SettingsView';
import { BackToHomeButton } from './components/BackToHomeButton';

interface ModuleTheme {
  id: AppView;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string }>;
  activeNav: string;
  activeTab: string;
  iconTint: string;
  accentText: string;
  dotColor: string;
}

const NAV_ITEMS: ModuleTheme[] = [
  {
    id: 'dashboard',
    label: 'Dashboard',
    shortLabel: 'Utama',
    icon: LayoutDashboard,
    activeNav: 'bg-gradient-to-r from-[#0E5A36] to-[#157A4B] text-white shadow-sm',
    activeTab: 'text-[#0E5A36] bg-emerald-50',
    iconTint: 'text-[#0E5A36]',
    accentText: 'text-[#0E5A36]',
    dotColor: 'bg-[#0E5A36]',
  },
  {
    id: 'kehadiran',
    label: 'Kehadiran Mingguan',
    shortLabel: 'Hadir',
    icon: CalendarCheck,
    activeNav: 'bg-gradient-to-r from-[#047857] to-[#059669] text-white shadow-sm',
    activeTab: 'text-emerald-800 bg-emerald-50',
    iconTint: 'text-emerald-700',
    accentText: 'text-emerald-800',
    dotColor: 'bg-emerald-700',
  },
  {
    id: 'laporan',
    label: 'Laporan Bertugas',
    shortLabel: 'Laporan',
    icon: ClipboardList,
    activeNav: 'bg-gradient-to-r from-[#991B1B] to-[#C81E1E] text-white shadow-sm',
    activeTab: 'text-red-800 bg-red-50',
    iconTint: 'text-red-700',
    accentText: 'text-red-800',
    dotColor: 'bg-red-700',
  },
  {
    id: 'murid',
    label: 'Data Murid',
    shortLabel: 'Murid',
    icon: Database,
    activeNav: 'bg-gradient-to-r from-[#B45309] to-[#D97706] text-white shadow-sm',
    activeTab: 'text-amber-800 bg-amber-50',
    iconTint: 'text-amber-700',
    accentText: 'text-amber-800',
    dotColor: 'bg-amber-600',
  },
  {
    id: 'tetapan',
    label: 'Tetapan',
    shortLabel: 'Tetapan',
    icon: Settings,
    activeNav: 'bg-gradient-to-r from-[#1E3A8A] to-[#1D4ED8] text-white shadow-sm',
    activeTab: 'text-blue-800 bg-blue-50',
    iconTint: 'text-blue-700',
    accentText: 'text-blue-800',
    dotColor: 'bg-blue-700',
  },
];

const ROLE_LABELS: Record<UserRole, string> = {
  admin: 'Admin',
  editor: 'Editor',
  viewer: 'Viewer',
};

function MainApp() {
  const [user, setUser] = React.useState<User | null>(null);
  const [authReady, setAuthReady] = React.useState(false);
  const [signingIn, setSigningIn] = React.useState(false);

  const [actualRole, setActualRole] = React.useState<UserRole | null>(null);
  const [adminPreviewMode, setAdminPreviewMode] = React.useState<'editor' | 'viewer'>('editor');

  const [view, setView] = React.useState<AppView>('dashboard');
  const [sidebarOpen, setSidebarOpen] = React.useState(false);

  const [weekStartDate, setWeekStartDate] = React.useState<string>(() => getWeekStartSunday());
  const dayDates = React.useMemo(() => getSchoolWeekDates(weekStartDate), [weekStartDate]);
  const [weekNumberOverrides, setWeekNumberOverrides] = React.useState<Record<string, number>>(() => {
    try {
      const raw = localStorage.getItem('ppki_minggu_overrides');
      if (!raw) return {};
      const parsed = JSON.parse(raw) as Record<string, number>;
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
      return {};
    }
  });

  const [loading, setLoading] = React.useState(false);
  const [unregisteredUser, setUnregisteredUser] = React.useState(false);
  const [students, setStudents] = React.useState<StudentRecord[]>([]);
  const [attendanceDocs, setAttendanceDocs] = React.useState<WeeklyAttendanceRecord[]>([]);
  const [dutyReports, setDutyReports] = React.useState<DutyReportRecord[]>([]);
  const [staff, setStaff] = React.useState<StaffMemberRecord[]>([]);
  const [settings, setSettings] = React.useState<SchoolSettingsRecord | null>(null);
  const [weekMetaList, setWeekMetaList] = React.useState<WeekMetaRecord[]>([]);

  const [toast, setToast] = React.useState<{ msg: string; tone: 'success' | 'error' } | null>(null);

  const showToast = React.useCallback((msg: string, tone: 'success' | 'error' = 'success') => {
    setToast({ msg, tone });
  }, []);

  React.useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4500);
    return () => clearTimeout(t);
  }, [toast]);

  React.useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      setUser(u);
      setAuthReady(true);
      setUnregisteredUser(false);
      setActualRole(null);
      setAdminPreviewMode('editor');
    });
    return unsub;
  }, []);

  const isRealAdmin = React.useMemo(
    () => Boolean(user?.emailVerified && user?.email === ADMIN_EMAIL),
    [user]
  );

  const isAuthenticatedMember = Boolean(user && !unregisteredUser && (isRealAdmin || actualRole));

  const effectiveRole: UserRole = React.useMemo(() => {
    if (!isAuthenticatedMember) return 'viewer';
    if (isRealAdmin) {
      return adminPreviewMode === 'viewer' ? 'viewer' : 'admin';
    }
    return actualRole || 'viewer';
  }, [isAuthenticatedMember, isRealAdmin, adminPreviewMode, actualRole]);

  const isAdmin = effectiveRole === 'admin';
  const canEdit = effectiveRole === 'admin' || effectiveRole === 'editor';

  const attendanceMap = React.useMemo(() => {
    const map = {} as Record<KelasName, WeeklyAttendanceRecord | undefined>;
    for (const k of KELAS_LIST) {
      map[k] = attendanceDocs.find((d) => d.kelas === k);
    }
    return map;
  }, [attendanceDocs]);

  const savedWeekNumber = React.useMemo(
    () =>
      attendanceDocs.find(
        (d) => typeof d.minggu === 'number' && d.minggu >= 1 && d.minggu <= 53
      )?.minggu,
    [attendanceDocs]
  );

  const weekMetaMap = React.useMemo(() => {
    const map: Record<string, WeekMetaRecord> = {};
    for (const wm of weekMetaList) {
      map[wm.weekStartDate] = wm;
    }
    return map;
  }, [weekMetaList]);

  const currentWeekMeta = weekMetaMap[weekStartDate] || null;
  const currentKpmWeek = React.useMemo(
    () => getKpm2027Week(weekStartDate),
    [weekStartDate]
  );

  const minggu = React.useMemo(() => {
    if (
      currentWeekMeta &&
      !currentWeekMeta.isCuti &&
      typeof currentWeekMeta.minggu === 'number' &&
      currentWeekMeta.minggu >= 1 &&
      currentWeekMeta.minggu <= 53
    ) {
      return currentWeekMeta.minggu;
    }
    if (currentKpmWeek) {
      return currentKpmWeek.minggu;
    }
    if (currentWeekMeta && typeof currentWeekMeta.minggu === 'number' && currentWeekMeta.minggu >= 1 && currentWeekMeta.minggu <= 53) {
      return currentWeekMeta.minggu;
    }
    const local = weekNumberOverrides[weekStartDate];
    if (typeof local === 'number' && local >= 1 && local <= 53) return local;
    if (typeof savedWeekNumber === 'number') return savedWeekNumber;
    return getSchoolWeekNumber(weekStartDate);
  }, [currentWeekMeta, currentKpmWeek, weekNumberOverrides, weekStartDate, savedWeekNumber]);

  const isManualHoliday = Boolean(
    currentWeekMeta?.isCuti && isHolidayWeekLabel(currentWeekMeta.labelMinggu)
  );
  const isKpmFullHoliday = Boolean(currentKpmWeek?.isFullHolidayWeek);
  const isActiveWeekHoliday = isManualHoliday || isKpmFullHoliday;
  const activeWeekLabel = isKpmFullHoliday
    ? currentKpmWeek?.holidayLabel || ''
    : isManualHoliday
    ? currentWeekMeta?.labelMinggu || ''
    : '';

  const handleChangeMinggu = React.useCallback(
    (nextMinggu: number) => {
      const clamped = Math.max(1, Math.min(53, Math.round(nextMinggu)));
      setWeekNumberOverrides((prev) => {
        const updated = { ...prev, [weekStartDate]: clamped };
        try {
          localStorage.setItem('ppki_minggu_overrides', JSON.stringify(updated));
        } catch {
          // Ignore storage quota issues
        }
        return updated;
      });
    },
    [weekStartDate]
  );

  const handleSaveWeekMeta = React.useCallback(
    async (input: { weekStartDate: string; minggu: number; labelMinggu: string; isCuti: boolean }) => {
      await saveWeekMeta(input);
      if (!input.isCuti) {
        setWeekNumberOverrides((prev) => {
          const updated = { ...prev, [input.weekStartDate]: input.minggu };
          try {
            localStorage.setItem('ppki_minggu_overrides', JSON.stringify(updated));
          } catch {
            // Ignore storage quota issues
          }
          return updated;
        });
      }
      const nextList = await fetchAllWeekMeta();
      setWeekMetaList(nextList);
    },
    []
  );

  const clearRecords = React.useCallback(() => {
    setStudents([]);
    setAttendanceDocs([]);
    setDutyReports([]);
    setStaff([]);
    setSettings(null);
    setWeekMetaList([]);
  }, []);

  const loadAllData = React.useCallback(async () => {
    const currentUser = auth.currentUser;
    if (!currentUser) {
      clearRecords();
      return;
    }

    setLoading(true);
    setUnregisteredUser(false);
    try {
      let resolvedRole: UserRole | null =
        currentUser.emailVerified && currentUser.email === ADMIN_EMAIL ? 'admin' : null;

      if (!resolvedRole) {
        const profile = await fetchMyMemberProfile(currentUser.uid);
        if (profile && !profile.active) {
          setUnregisteredUser(true);
          clearRecords();
          showToast(
            'Akaun ini telah dinyahaktifkan oleh pentadbir (Owner).',
            'error'
          );
          return;
        }
        // Semua guru yang log masuk dengan akaun Google yang sah dibenarkan
        // mengakses Rekod Kehadiran & Laporan Guru Bertugas.
        resolvedRole = profile ? profile.role : 'editor';
      }
      setActualRole(resolvedRole);

      const [stuRes, attRes, rptRes, stfRes, setRes, wmRes] = await Promise.all([
        fetchStudents(),
        fetchAttendanceForWeek(weekStartDate),
        fetchDutyReports(),
        fetchStaffDirectory(),
        fetchSchoolSettings(),
        fetchAllWeekMeta(),
      ]);
      setStudents(stuRes);
      setAttendanceDocs(attRes);
      setDutyReports(rptRes);
      setStaff(stfRes);
      setSettings(setRes);
      setWeekMetaList(wmRes);
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (
        msg.includes('permission') ||
        msg.includes('PERMISSION_DENIED') ||
        msg.includes('Missing or insufficient')
      ) {
        setUnregisteredUser(true);
        clearRecords();
        showToast('Akaun belum diberi akses pangkalan data.', 'error');
      } else {
        showToast('Gagal memuatkan data dari pangkalan data.', 'error');
      }
    } finally {
      setLoading(false);
    }
  }, [weekStartDate, clearRecords, showToast]);

  const refreshWeekAttendance = React.useCallback(async () => {
    if (!auth.currentUser || !isAuthenticatedMember) {
      setAttendanceDocs([]);
      return;
    }
    const [docs, rpts] = await Promise.all([
      fetchAttendanceForWeek(weekStartDate),
      fetchDutyReports(),
    ]);
    setAttendanceDocs(docs);
    setDutyReports(rpts);
  }, [weekStartDate, isAuthenticatedMember]);

  React.useEffect(() => {
    if (!authReady) return;
    if (!user) {
      clearRecords();
      return;
    }
    void loadAllData();
  }, [authReady, user, weekStartDate, clearRecords, loadAllData]);

  const handleLogin = async () => {
    setSigningIn(true);
    try {
      await signInWithGoogle();
      showToast('Log masuk berjaya.');
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Log masuk Google gagal. Sila cuba lagi.',
        'error'
      );
    } finally {
      setSigningIn(false);
    }
  };

  const handleLogout = async () => {
    await logoutUser();
    setActualRole(null);
    setUnregisteredUser(false);
    clearRecords();
    showToast('Log keluar berjaya.');
  };

  const handleExportAttendance = () => {
    const kpmDayLabels = getKpm2027HolidayLabels(dayDates);
    exportWeeklyAttendanceExcel(
      weekStartDate,
      dayDates,
      minggu,
      students,
      attendanceMap,
      isActiveWeekHoliday ? activeWeekLabel : undefined,
      kpmDayLabels
    );
    showToast(
      isActiveWeekHoliday
        ? `Fail Excel kehadiran (${activeWeekLabel}) telah dimuat turun.`
        : `Fail Excel kehadiran Minggu ${minggu} telah dimuat turun.`
    );
  };

  const activeTheme = NAV_ITEMS.find((n) => n.id === view) || NAV_ITEMS[0];

  return (
    <div className="min-h-screen flex bg-[#f5f5f7] text-[#1d1d1f]">
      {/* Subtle crest-tinted ambient backdrop (Apple soft wash) */}
      <div
        aria-hidden="true"
        className="no-print pointer-events-none fixed inset-0 -z-10 opacity-70"
        style={{
          backgroundImage:
            'radial-gradient(60% 45% at 8% 0%, rgba(14,90,54,0.08) 0%, transparent 70%), radial-gradient(50% 40% at 92% 0%, rgba(250,204,21,0.12) 0%, transparent 70%), radial-gradient(45% 40% at 90% 100%, rgba(185,28,28,0.06) 0%, transparent 70%)',
        }}
      />

      {/* Mobile Sidebar Backdrop */}
      {sidebarOpen && (
        <div
          className="no-print fixed inset-0 z-40 bg-black/30 backdrop-blur-xs lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Apple Frosted Sidebar */}
      <aside
        className={`no-print fixed lg:sticky top-0 left-0 z-50 h-screen w-68 apple-glass border-r border-black/[0.06] flex flex-col shrink-0 transition-transform duration-200 lg:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {/* Crest top accent bar (Green - Gold - Red matching SMKDWMS crest) */}
        <div className="h-1.5 w-full grid grid-cols-3 shrink-0">
          <div className="bg-[#0E5A36]" />
          <div className="bg-[#FACC15]" />
          <div className="bg-[#C81E1E]" />
        </div>

        <div className="p-5 border-b border-black/[0.06] flex items-center justify-between gap-2">
          <div className="flex items-center gap-3 min-w-0">
            <div className="bg-white rounded-2xl p-1 shadow-sm border border-black/[0.05] shrink-0">
              <LencanaSekolah size={38} />
            </div>
            <div className="min-w-0">
              <div className="text-sm font-bold text-slate-900 tracking-tight truncate">
                HEM PPKI
              </div>
              <div className="text-[11px] text-slate-500 truncate">
                SMK Dato' Wan Mohd Saman
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="lg:hidden p-2 text-slate-500 hover:text-slate-900 rounded-xl hover:bg-black/5"
            aria-label="Tutup menu"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 p-3 space-y-1.5 overflow-y-auto">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = view === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setView(item.id);
                  setSidebarOpen(false);
                }}
                className={`w-full flex items-center gap-3 px-3.5 py-3 text-sm font-semibold rounded-2xl transition-all whitespace-nowrap ${
                  active
                    ? item.activeNav
                    : 'text-slate-700 hover:bg-black/[0.04] hover:text-slate-950'
                }`}
              >
                <Icon className={`w-4.5 h-4.5 shrink-0 ${active ? 'text-white' : item.iconTint}`} />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-black/[0.06] space-y-3">
          {user ? (
            <>
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-full bg-gradient-to-br from-[#0E5A36] to-[#15803D] text-white font-bold text-xs flex items-center justify-center shrink-0 shadow-sm">
                  {(user.displayName || user.email || 'U').charAt(0).toUpperCase()}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-semibold text-slate-900 truncate">
                    {user.displayName || 'Pengguna'}
                  </div>
                  <div className="text-[11px] text-slate-500 truncate">
                    {ROLE_LABELS[effectiveRole]}
                    <span className="mx-1 text-slate-300" aria-hidden="true">·</span>
                    {user.email}
                  </div>
                </div>
              </div>
              {unregisteredUser && (
                <div className="p-2.5 bg-amber-50 border border-amber-200 rounded-xl text-[10px] text-amber-900 break-all select-all">
                  UID: {user.uid}
                </div>
              )}
              <button
                type="button"
                onClick={handleLogout}
                className="w-full inline-flex items-center justify-center gap-2 px-3 py-2.5 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-black/[0.08] rounded-xl transition-colors"
              >
                <LogOut className="w-3.5 h-3.5" />
                Log Keluar
              </button>
            </>
          ) : (
            <div className="space-y-2.5">
              <div className="text-[11px] text-slate-500 leading-snug">
                Log masuk Google untuk menyimpan & mengurus rekod PPKI.
              </div>
              <button
                type="button"
                disabled={signingIn}
                onClick={handleLogin}
                className="w-full inline-flex items-center justify-center gap-2 px-3 py-2.5 text-xs font-semibold text-white bg-[#0E5A36] hover:bg-[#0B4A2C] rounded-xl shadow-sm transition-colors disabled:opacity-60"
              >
                <LogIn className="w-3.5 h-3.5" />
                {signingIn ? 'Menyambung...' : 'Log Masuk Google'}
              </button>
            </div>
          )}
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Apple Frosted Top Bar */}
        <header className="no-print sticky top-0 z-30 h-14 apple-glass border-b border-black/[0.06] px-4 lg:px-8 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-2 -ml-1.5 text-slate-700 hover:bg-black/5 rounded-xl"
              aria-label="Buka menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="text-sm text-slate-500 truncate flex items-center gap-2">
              <span className="hidden sm:inline">{SCHOOL_INFO.namaRingkas}</span>
              <span className="hidden sm:inline text-slate-300" aria-hidden="true">/</span>
              <span className={`font-bold ${activeTheme.accentText}`}>{activeTheme.label}</span>
            </div>
            {view !== 'dashboard' && (
              <BackToHomeButton
                compact
                label="Utama"
                onClick={() => setView('dashboard')}
                className="ml-1 hidden sm:inline-flex"
              />
            )}
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {isRealAdmin ? (
              <div className="flex items-center gap-0.5 p-0.5 bg-black/[0.05] rounded-xl">
                <button
                  type="button"
                  onClick={() => setAdminPreviewMode('editor')}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-lg transition-all whitespace-nowrap shrink-0 ${
                    adminPreviewMode === 'editor'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <PencilLine className="w-3.5 h-3.5" />
                  Editor
                </button>
                <button
                  type="button"
                  onClick={() => setAdminPreviewMode('viewer')}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-lg transition-all whitespace-nowrap shrink-0 ${
                    adminPreviewMode === 'viewer'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Eye className="w-3.5 h-3.5" />
                  Viewer
                </button>
              </div>
            ) : user ? (
              <div className="text-xs font-medium text-slate-600 whitespace-nowrap shrink-0">
                <span className="hidden sm:inline">Peranan: </span>
                <span className="text-slate-900 font-semibold">{ROLE_LABELS[effectiveRole]}</span>
              </div>
            ) : (
              <button
                type="button"
                disabled={signingIn}
                onClick={handleLogin}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-[#0E5A36] hover:bg-[#0B4A2C] rounded-xl shadow-xs transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
              >
                <LogIn className="w-3.5 h-3.5" />
                {signingIn ? 'Menyambung...' : 'Log Masuk'}
              </button>
            )}

            <div className="text-xs text-slate-500 font-mono tabular-nums whitespace-nowrap shrink-0 hidden md:block">
              {isActiveWeekHoliday ? activeWeekLabel : `M${minggu}`} · {settings?.tahunSesi ?? new Date().getFullYear()}
            </div>
          </div>
        </header>

        {/* Quiet Viewer Mode Banner */}
        {!canEdit && (
          <div className="no-print bg-amber-50/80 border-b border-amber-200/70 px-4 lg:px-8 py-2 text-xs text-amber-950 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <Eye className="w-3.5 h-3.5 text-amber-800 shrink-0" />
              <span className="truncate sm:whitespace-normal">
                <strong>Mod Viewer</strong>
                {!user
                  ? ' · Log masuk Google untuk memuatkan atau menyunting rekod sekolah.'
                  : ' · Lihat, cetak A4, dan eksport Excel sahaja.'}
              </span>
            </div>
            {isRealAdmin ? (
              <button
                type="button"
                onClick={() => setAdminPreviewMode('editor')}
                className="text-[#0E5A36] font-semibold hover:underline whitespace-nowrap shrink-0"
              >
                Kembali ke Editor
              </button>
            ) : !user ? (
              <button
                type="button"
                onClick={handleLogin}
                className="text-[#0E5A36] font-semibold hover:underline whitespace-nowrap shrink-0"
              >
                Log Masuk Google
              </button>
            ) : null}
          </div>
        )}

        {/* Viewport — generous bottom padding on mobile for floating tab bar */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 pb-24 lg:pb-10 max-w-[1400px] w-full mx-auto">
          {loading ? (
            <div className="apple-card rounded-3xl p-10 text-center text-sm text-slate-500">
              Memuatkan data HEM PPKI...
            </div>
          ) : (
            <>
              {view === 'dashboard' && (
                <DashboardView
                  students={students}
                  weekStartDate={weekStartDate}
                  dayDates={dayDates}
                  minggu={minggu}
                  weekLabel={isActiveWeekHoliday ? activeWeekLabel : ''}
                  attendanceMap={attendanceMap}
                  dutyReports={dutyReports}
                  canEdit={canEdit}
                  onNavigate={setView}
                  onExportAttendance={handleExportAttendance}
                />
              )}

              {view === 'kehadiran' && (
                <AttendanceView
                  students={students}
                  weekStartDate={weekStartDate}
                  dayDates={dayDates}
                  minggu={minggu}
                  weekLabel={isActiveWeekHoliday ? activeWeekLabel : ''}
                  isHolidayWeek={isActiveWeekHoliday}
                  attendanceMap={attendanceMap}
                  canEdit={canEdit}
                  onChangeWeek={setWeekStartDate}
                  onChangeMinggu={handleChangeMinggu}
                  onSaveWeekMeta={handleSaveWeekMeta}
                  onRefreshWeek={refreshWeekAttendance}
                  onExportExcel={handleExportAttendance}
                  onGoHome={() => setView('dashboard')}
                  onToast={showToast}
                />
              )}

              {view === 'laporan' && (
                <DutyReportView
                  reports={dutyReports}
                  students={students}
                  staff={staff}
                  settings={settings}
                  attendanceMap={attendanceMap}
                  weekMetaMap={weekMetaMap}
                  weekStartDate={weekStartDate}
                  minggu={minggu}
                  isAdmin={isAdmin}
                  canEdit={canEdit}
                  onSaveWeekMeta={handleSaveWeekMeta}
                  onRefresh={loadAllData}
                  onGoHome={() => setView('dashboard')}
                  onToast={showToast}
                />
              )}

              {view === 'murid' && (
                <StudentsView
                  students={students}
                  isAdmin={isAdmin}
                  canEdit={canEdit}
                  onRefresh={loadAllData}
                  onGoHome={() => setView('dashboard')}
                  onToast={showToast}
                />
              )}

              {view === 'tetapan' && (
                <SettingsView
                  settings={settings}
                  staff={staff}
                  isAdmin={isAdmin}
                  canEdit={canEdit}
                  currentUserUid={user?.uid || 'Belum log masuk'}
                  onRefresh={loadAllData}
                  onGoHome={() => setView('dashboard')}
                  onToast={showToast}
                />
              )}
            </>
          )}
        </main>
      </div>

      {/* Apple-style Floating Bottom Tab Bar for Mobile & Tablet (< lg) */}
      <nav
        aria-label="Navigasi utama"
        className="no-print lg:hidden fixed bottom-0 left-0 right-0 z-40 px-3 safe-bottom pointer-events-none"
      >
        <div className="pointer-events-auto max-w-md mx-auto apple-glass rounded-2xl border border-black/[0.08] shadow-lg p-1.5 grid grid-cols-5 gap-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = view === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setView(item.id)}
                className={`flex flex-col items-center justify-center gap-0.5 min-h-[46px] rounded-xl text-[10.5px] font-semibold transition-all ${
                  active ? item.activeTab : 'text-slate-600 hover:bg-black/[0.04]'
                }`}
              >
                <Icon className={`w-4.5 h-4.5 ${active ? '' : 'text-slate-500'}`} />
                <span className="truncate max-w-full px-0.5">{item.shortLabel}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Toast Notification */}
      {toast && (
        <div
          className={`no-print fixed bottom-20 lg:bottom-6 right-4 lg:right-6 z-50 px-4 py-3 rounded-2xl border text-sm font-medium shadow-xl max-w-sm ${
            toast.tone === 'error'
              ? 'bg-red-50 border-red-200 text-red-900'
              : 'bg-slate-900 border-slate-800 text-white'
          }`}
        >
          {toast.msg}
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <MainApp />
    </ErrorBoundary>
  );
}
