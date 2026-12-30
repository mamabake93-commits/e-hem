import React from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  CalendarCheck,
  CalendarDays,
  ClipboardList,
  Database,
  Eye,
  Globe,
  LayoutDashboard,
  LogIn,
  LogOut,
  Menu,
  PencilLine,
  RefreshCw,
  Settings,
  Shirt,
  UserPlus,
  Wallet,
  WifiOff,
  X,
} from 'lucide-react';
import {
  ADMIN_EMAIL,
  KELAS_LIST,
  SCHOOL_INFO,
  type AppView,
  type BajuCatalogRecord,
  type BajuOrderRecord,
  type CashbookEntryRecord,
  type DutyReportRecord,
  type DutyScheduleRecord,
  type GraduatedStudentRecord,
  type KelasName,
  type MbpkFeeRecord,
  type NewStudentRegistrationRecord,
  type SchoolSettingsRecord,
  type StaffMemberRecord,
  type StudentRecord,
  type UserRole,
  type WeekMetaRecord,
  type WeeklyAttendanceRecord,
  type YuranInfoRecord,
  type AnnualStatsRecord,
  type YuranProgramRecord,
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
  fetchAnnualStats,
  fetchAttendanceForWeek,
  fetchBajuCatalog,
  fetchBajuOrders,
  fetchCashbookEntries,
  fetchDutyReports,
  fetchDutySchedule,
  fetchGraduatedStudents,
  fetchMbpkFees,
  fetchMyMemberProfile,
  fetchNewStudentRegistrations,
  fetchPerdanaDutySchedule,
  fetchSchoolSettings,
  fetchStaffDirectory,
  fetchStudents,
  fetchYuranInfo,
  fetchYuranPrograms,
  normalizeStudentName,
  saveWeekMeta,
  syncNewRegistrationsToSaujana1,
} from './lib/dataService';
import { exportWeeklyAttendanceExcel } from './lib/exportExcel';
import {
  auth,
  ensureFirestoreOnline,
  isFirestoreInternalAssertionError,
  isOfflineError,
  logoutUser,
  signInWithGoogle,
} from './lib/firebase';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LencanaSekolah } from './components/OfficialCrests';
import { DashboardView } from './components/DashboardView';
import { BackToHomeButton } from './components/BackToHomeButton';

// Code-split secondary views so the Homepage loads and responds fast
const AttendanceView = React.lazy(() =>
  import('./components/AttendanceView').then((m) => ({ default: m.AttendanceView }))
);
const DutyReportView = React.lazy(() =>
  import('./components/DutyReportView').then((m) => ({ default: m.DutyReportView }))
);
const DutyScheduleView = React.lazy(() =>
  import('./components/DutyScheduleView').then((m) => ({ default: m.DutyScheduleView }))
);
const StudentsView = React.lazy(() =>
  import('./components/StudentsView').then((m) => ({ default: m.StudentsView }))
);
const YuranView = React.lazy(() =>
  import('./components/YuranView').then((m) => ({ default: m.YuranView }))
);
const PembelianBajuView = React.lazy(() =>
  import('./components/PembelianBajuView').then((m) => ({ default: m.PembelianBajuView }))
);
const PendaftaranMuridView = React.lazy(() =>
  import('./components/PendaftaranMuridView').then((m) => ({ default: m.PendaftaranMuridView }))
);
const SettingsView = React.lazy(() =>
  import('./components/SettingsView').then((m) => ({ default: m.SettingsView }))
);


interface ModuleTheme {
  id: AppView;
  label: string;
  labelEn: string;
  shortLabel: string;
  shortLabelEn: string;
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
    labelEn: 'Dashboard',
    shortLabel: 'Utama',
    shortLabelEn: 'Home',
    icon: LayoutDashboard,
    activeNav: 'bg-gradient-to-r from-[#0E5A36] to-[#157A4B] text-white shadow-sm',
    activeTab: 'text-[#0E5A36] bg-emerald-50',
    iconTint: 'text-[#0E5A36]',
    accentText: 'text-[#0E5A36]',
    dotColor: 'bg-[#0E5A36]',
  },
  {
    id: 'jadual_bertugas',
    label: 'Jadual Bertugas',
    labelEn: 'Duty Schedule',
    shortLabel: 'Jadual',
    shortLabelEn: 'Duty',
    icon: CalendarDays,
    activeNav: 'bg-gradient-to-r from-[#5B21B6] to-[#7C3AED] text-white shadow-sm',
    activeTab: 'text-purple-800 bg-purple-50',
    iconTint: 'text-purple-700',
    accentText: 'text-purple-800',
    dotColor: 'bg-purple-700',
  },
  {
    id: 'kehadiran',
    label: 'Kehadiran Mingguan',
    labelEn: 'Weekly Attendance',
    shortLabel: 'Hadir',
    shortLabelEn: 'Attend',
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
    labelEn: 'Duty Reports',
    shortLabel: 'Laporan',
    shortLabelEn: 'Reports',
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
    labelEn: 'Student Data',
    shortLabel: 'Murid',
    shortLabelEn: 'Students',
    icon: Database,
    activeNav: 'bg-gradient-to-r from-[#B45309] to-[#D97706] text-white shadow-sm',
    activeTab: 'text-amber-800 bg-amber-50',
    iconTint: 'text-amber-700',
    accentText: 'text-amber-800',
    dotColor: 'bg-amber-600',
  },
  {
    id: 'yuran',
    label: 'Yuran MBPK',
    labelEn: 'MBPK Fees',
    shortLabel: 'Yuran',
    shortLabelEn: 'Fees',
    icon: Wallet,
    activeNav: 'bg-gradient-to-r from-[#0F766E] to-[#0D9488] text-white shadow-sm',
    activeTab: 'text-teal-800 bg-teal-50',
    iconTint: 'text-teal-700',
    accentText: 'text-teal-800',
    dotColor: 'bg-teal-600',
  },
  {
    id: 'pembelian_baju',
    label: 'Pembelian Baju',
    labelEn: 'Shirt Orders',
    shortLabel: 'Baju',
    shortLabelEn: 'Shirts',
    icon: Shirt,
    activeNav: 'bg-gradient-to-r from-[#9D174D] to-[#DB2777] text-white shadow-sm',
    activeTab: 'text-pink-800 bg-pink-50',
    iconTint: 'text-pink-700',
    accentText: 'text-pink-800',
    dotColor: 'bg-pink-700',
  },
  {
    id: 'pendaftaran_murid',
    label: 'Pendaftaran Baharu',
    labelEn: 'New Registration',
    shortLabel: 'Daftar',
    shortLabelEn: 'Register',
    icon: UserPlus,
    activeNav: 'bg-gradient-to-r from-[#0369A1] to-[#0284C7] text-white shadow-sm',
    activeTab: 'text-sky-800 bg-sky-50',
    iconTint: 'text-sky-700',
    accentText: 'text-sky-800',
    dotColor: 'bg-sky-700',
  },
  {
    id: 'tetapan',
    label: 'Tetapan',
    labelEn: 'Settings',
    shortLabel: 'Tetapan',
    shortLabelEn: 'Settings',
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

  const isStandaloneBajuMode = React.useMemo(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      return (
        params.get('mod') === 'pembelian-baju' ||
        window.location.hash === '#pembelian-baju'
      );
    } catch {
      return false;
    }
  }, []);

  const isStandaloneRegMode = React.useMemo(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      return (
        params.get('mod') === 'pendaftaran-murid' ||
        window.location.hash === '#pendaftaran-murid'
      );
    } catch {
      return false;
    }
  }, []);

  const [view, setView] = React.useState<AppView>(
    isStandaloneBajuMode
      ? 'pembelian_baju'
      : isStandaloneRegMode
      ? 'pendaftaran_murid'
      : 'dashboard'
  );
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
  const [connectionError, setConnectionError] = React.useState<string | null>(null);
  const [needsPageReload, setNeedsPageReload] = React.useState(false);
  const [unregisteredUser, setUnregisteredUser] = React.useState(false);
  const loadInFlightRef = React.useRef(false);
  const pendingReloadRef = React.useRef(false);
  const hasLoadedOnceRef = React.useRef(false);
  const [students, setStudents] = React.useState<StudentRecord[]>([]);
  const [attendanceDocs, setAttendanceDocs] = React.useState<WeeklyAttendanceRecord[]>([]);
  const [dutyReports, setDutyReports] = React.useState<DutyReportRecord[]>([]);
  const [staff, setStaff] = React.useState<StaffMemberRecord[]>([]);
  const [settings, setSettings] = React.useState<SchoolSettingsRecord | null>(null);
  const [weekMetaList, setWeekMetaList] = React.useState<WeekMetaRecord[]>([]);
  const [mbpkFees, setMbpkFees] = React.useState<MbpkFeeRecord[]>([]);
  const [cashbookEntries, setCashbookEntries] = React.useState<CashbookEntryRecord[]>([]);
  const [yuranPrograms, setYuranPrograms] = React.useState<YuranProgramRecord[]>([]);
  const [yuranInfo, setYuranInfo] = React.useState<YuranInfoRecord | null>(null);
  const [annualStats, setAnnualStats] = React.useState<AnnualStatsRecord | null>(null);
  const [dutySchedule, setDutySchedule] = React.useState<DutyScheduleRecord | null>(null);
  const [perdanaDutySchedule, setPerdanaDutySchedule] = React.useState<DutyScheduleRecord | null>(null);
  const [bajuCatalog, setBajuCatalog] = React.useState<BajuCatalogRecord | null>(null);
  const [bajuOrders, setBajuOrders] = React.useState<BajuOrderRecord[]>([]);
  const [newStudentRegs, setNewStudentRegs] = React.useState<NewStudentRegistrationRecord[]>([]);
  const [graduatedStudents, setGraduatedStudents] = React.useState<GraduatedStudentRecord[]>([]);
  const [lang, setLang] = React.useState<'bm' | 'en'>(() => {
    try {
      return localStorage.getItem('hem_lang') === 'en' ? 'en' : 'bm';
    } catch {
      return 'bm';
    }
  });
  const langRef = React.useRef<'bm' | 'en'>(lang);

  const handleToggleLang = React.useCallback((next: 'bm' | 'en') => {
    langRef.current = next;
    setLang(next);
    try {
      localStorage.setItem('hem_lang', next);
    } catch {
      // ignore storage errors
    }
  }, []);

  React.useEffect(() => {
    try {
      document.documentElement.lang = lang === 'en' ? 'en' : 'ms';
    } catch {
      // ignore
    }
  }, [lang]);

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
    setMbpkFees([]);
    setCashbookEntries([]);
    setYuranPrograms([]);
    setYuranInfo(null);
    setAnnualStats(null);
    setDutySchedule(null);
    setPerdanaDutySchedule(null);
    setBajuCatalog(null);
    setBajuOrders([]);
    setNewStudentRegs([]);
    setGraduatedStudents([]);
    hasLoadedOnceRef.current = false;
  }, []);

  const loadAllData = React.useCallback(async () => {
    const currentUser = auth.currentUser;
    if (!currentUser) {
      clearRecords();
      return;
    }

    if (loadInFlightRef.current) {
      pendingReloadRef.current = true;
      return;
    }
    loadInFlightRef.current = true;

    if (!hasLoadedOnceRef.current) {
      setLoading(true);
    }
    setUnregisteredUser(false);
    setConnectionError(null);
    setNeedsPageReload(false);
    try {
      let resolvedRole: UserRole | null =
        currentUser.emailVerified && currentUser.email === ADMIN_EMAIL ? 'admin' : null;

      if (!resolvedRole) {
        let profile = null;
        try {
          profile = await fetchMyMemberProfile(currentUser.uid);
        } catch (err) {
          if (isFirestoreInternalAssertionError(err)) {
            throw err;
          }
          if (isOfflineError(err)) {
            await ensureFirestoreOnline();
            await new Promise((r) => setTimeout(r, 800));
            profile = await fetchMyMemberProfile(currentUser.uid);
          } else {
            throw err;
          }
        }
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

      const loadBatch = async () => {
        // Two gentle waves avoid hammering Firestore's watch stream with 10 simultaneous targets.
        const coreResults = await Promise.allSettled([
          fetchStudents(),
          fetchAttendanceForWeek(weekStartDate),
          fetchDutyReports(),
          fetchStaffDirectory(),
          fetchSchoolSettings(),
          fetchAllWeekMeta(),
        ]);
        const includePrivateContacts =
          resolvedRole === 'admin' || resolvedRole === 'editor';
        const yuranResults = await Promise.allSettled([
          fetchMbpkFees(),
          fetchCashbookEntries(),
          fetchYuranPrograms(),
          fetchYuranInfo(),
          fetchAnnualStats(),
          fetchDutySchedule(),
          fetchPerdanaDutySchedule(),
          fetchBajuCatalog(),
          fetchBajuOrders(includePrivateContacts),
          fetchNewStudentRegistrations(includePrivateContacts),
          fetchGraduatedStudents(),
        ]);
        return [...coreResults, ...yuranResults] as const;
      };

      let settled = await loadBatch();
      const hasAssertionErr = settled.some(
        (r) => r.status === 'rejected' && isFirestoreInternalAssertionError(r.reason)
      );
      const firstRejected = settled.find((r) => r.status === 'rejected') as
        | PromiseRejectedResult
        | undefined;

      // Retry once only for transient offline/network stalls (never on SDK internal assertion failures)
      if (!hasAssertionErr && firstRejected && isOfflineError(firstRejected.reason)) {
        await ensureFirestoreOnline();
        await new Promise((r) => setTimeout(r, 1000));
        settled = await loadBatch();
      }

      const [
        stuRes,
        attRes,
        rptRes,
        stfRes,
        setRes,
        wmRes,
        feeRes,
        cbRes,
        progRes,
        infoRes,
        statsRes,
        schedRes,
        perdanaSchedRes,
        bajuCatRes,
        bajuOrdRes,
        regRes,
        gradRes,
      ] = settled;
      if (stuRes.status === 'fulfilled') setStudents(stuRes.value);
      if (attRes.status === 'fulfilled') setAttendanceDocs(attRes.value);
      if (rptRes.status === 'fulfilled') setDutyReports(rptRes.value);
      if (stfRes.status === 'fulfilled') setStaff(stfRes.value);
      if (setRes.status === 'fulfilled') setSettings(setRes.value);
      if (wmRes.status === 'fulfilled') setWeekMetaList(wmRes.value);
      if (feeRes.status === 'fulfilled') setMbpkFees(feeRes.value);
      if (cbRes.status === 'fulfilled') setCashbookEntries(cbRes.value);
      if (progRes.status === 'fulfilled') setYuranPrograms(progRes.value);
      if (infoRes.status === 'fulfilled') setYuranInfo(infoRes.value);
      if (statsRes.status === 'fulfilled') setAnnualStats(statsRes.value);
      if (schedRes.status === 'fulfilled') setDutySchedule(schedRes.value);
      if (perdanaSchedRes.status === 'fulfilled') setPerdanaDutySchedule(perdanaSchedRes.value);
      if (bajuCatRes.status === 'fulfilled') setBajuCatalog(bajuCatRes.value);
      if (bajuOrdRes.status === 'fulfilled') setBajuOrders(bajuOrdRes.value);
      if (regRes.status === 'fulfilled') setNewStudentRegs(regRes.value);
      if (gradRes.status === 'fulfilled') setGraduatedStudents(gradRes.value);

      if (
        resolvedRole === 'admin' &&
        stuRes.status === 'fulfilled' &&
        regRes.status === 'fulfilled' &&
        regRes.value.length > 0
      ) {
        try {
          const synced = await syncNewRegistrationsToSaujana1(regRes.value, stuRes.value);
          if (synced.added.length > 0) {
            setStudents(synced.students);
            showToast(
              langRef.current === 'en'
                ? `${synced.added.length} newly registered student(s) automatically added to Saujana 1.`
                : `${synced.added.length} murid baharu yang berdaftar telah dimasukkan automatik ke kelas Saujana 1.`
            );
          }
        } catch {
          // Non-fatal: keep loaded data visible if auto-sync fails temporarily
        }
      }

      const rejectedReasons = settled
        .filter((r): r is PromiseRejectedResult => r.status === 'rejected')
        .map((r) => r.reason);

      if (rejectedReasons.length > 0) {
        const permDenied = rejectedReasons.some((reason) => {
          const msg = reason instanceof Error ? reason.message : String(reason);
          return (
            msg.includes('permission') ||
            msg.includes('PERMISSION_DENIED') ||
            msg.includes('Missing or insufficient')
          );
        });
        if (rejectedReasons.some((reason) => isFirestoreInternalAssertionError(reason))) {
          setNeedsPageReload(true);
          setConnectionError(
            'Sesi sambungan pangkalan data perlu disegarkan semula. Sila klik Muat Semula.'
          );
          showToast('Sila muat semula halaman untuk menyegarkan sambungan.', 'error');
        } else if (permDenied) {
          setUnregisteredUser(true);
          clearRecords();
          showToast('Akaun belum diberi akses pangkalan data.', 'error');
        } else if (rejectedReasons.some((reason) => isOfflineError(reason))) {
          setConnectionError(
            'Sambungan ke pelayan pangkalan data tergendala sementara. Sila semak sambungan internet dan klik Cuba Semula.'
          );
          showToast('Sambungan pangkalan data tergendala sementara.', 'error');
        } else {
          showToast('Sebahagian data gagal dimuatkan. Sila cuba semula.', 'error');
        }
      }
      if (settled.some((r) => r.status === 'fulfilled')) {
        hasLoadedOnceRef.current = true;
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (isFirestoreInternalAssertionError(err)) {
        setNeedsPageReload(true);
        setConnectionError(
          'Sesi sambungan pangkalan data perlu disegarkan semula. Sila klik Muat Semula.'
        );
        showToast('Sila muat semula halaman untuk menyegarkan sambungan.', 'error');
      } else if (
        msg.includes('permission') ||
        msg.includes('PERMISSION_DENIED') ||
        msg.includes('Missing or insufficient')
      ) {
        setUnregisteredUser(true);
        clearRecords();
        showToast('Akaun belum diberi akses pangkalan data.', 'error');
      } else if (isOfflineError(err)) {
        setConnectionError(
          'Sambungan ke pelayan pangkalan data tergendala sementara. Sila semak sambungan internet dan klik Cuba Semula.'
        );
        showToast('Sambungan pangkalan data tergendala sementara.', 'error');
      } else {
        showToast('Gagal memuatkan data dari pangkalan data.', 'error');
      }
    } finally {
      loadInFlightRef.current = false;
      setLoading(false);
      if (pendingReloadRef.current) {
        pendingReloadRef.current = false;
        void loadAllData();
      }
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
    if (!isStandaloneBajuMode) return undefined;
    let active = true;
    Promise.allSettled([fetchBajuCatalog(), fetchBajuOrders(false)]).then(
      ([catRes, ordRes]) => {
        if (!active) return;
        if (catRes.status === 'fulfilled') setBajuCatalog(catRes.value);
        if (ordRes.status === 'fulfilled') setBajuOrders(ordRes.value);
      }
    );
    return () => {
      active = false;
    };
  }, [isStandaloneBajuMode]);

  React.useEffect(() => {
    if (!isStandaloneRegMode) return undefined;
    let active = true;
    fetchNewStudentRegistrations(false)
      .then((regs) => {
        if (active) setNewStudentRegs(regs);
      })
      .catch(() => {
        // Keep current list empty if unavailable
      });
    return () => {
      active = false;
    };
  }, [isStandaloneRegMode]);

  React.useEffect(() => {
    if (!authReady) return;
    if (isStandaloneBajuMode) {
      if (!user) {
        setActualRole(null);
        return;
      }
      let active = true;
      (async () => {
        try {
          if (user.emailVerified && user.email === ADMIN_EMAIL) {
            if (active) setActualRole('admin');
          } else {
            const profile = await fetchMyMemberProfile(user.uid).catch(() => null);
            if (active) {
              if (profile && !profile.active) {
                setUnregisteredUser(true);
                return;
              }
              setActualRole(profile ? profile.role : 'viewer');
            }
          }
          const orders = await fetchBajuOrders(false);
          if (active) setBajuOrders(orders);
        } catch {
          // Keep public orders untouched on transient auth/profile error
        }
      })();
      return () => {
        active = false;
      };
    }
    if (isStandaloneRegMode) {
      if (!user) {
        setActualRole(null);
        return;
      }
      let active = true;
      (async () => {
        try {
          if (user.emailVerified && user.email === ADMIN_EMAIL) {
            if (active) setActualRole('admin');
          } else {
            const profile = await fetchMyMemberProfile(user.uid).catch(() => null);
            if (active) {
              if (profile && !profile.active) {
                setUnregisteredUser(true);
                return;
              }
              setActualRole(profile ? profile.role : 'viewer');
            }
          }
          const regs = await fetchNewStudentRegistrations(false);
          if (active) setNewStudentRegs(regs);
        } catch {
          // Keep public registrations untouched on transient auth/profile error
        }
      })();
      return () => {
        active = false;
      };
    }
    if (!user) {
      clearRecords();
      setConnectionError(null);
      return;
    }
    void loadAllData();
  }, [authReady, isStandaloneBajuMode, isStandaloneRegMode, user, weekStartDate, clearRecords, loadAllData]);

  // Lazy-fetch public shirt/registration records only when visitor actually opens those tabs
  React.useEffect(() => {
    if (!authReady || user || isStandaloneBajuMode || isStandaloneRegMode) return undefined;
    let active = true;
    if (view === 'pembelian_baju') {
      Promise.allSettled([fetchBajuCatalog(), fetchBajuOrders(false)]).then(
        ([catRes, ordRes]) => {
          if (!active) return;
          if (catRes.status === 'fulfilled') setBajuCatalog(catRes.value);
          if (ordRes.status === 'fulfilled') setBajuOrders(ordRes.value);
        }
      );
    } else if (view === 'pendaftaran_murid') {
      fetchNewStudentRegistrations(false)
        .then((regs) => {
          if (active) setNewStudentRegs(regs);
        })
        .catch(() => {
          // Keep list empty if unavailable
        });
    }
    return () => {
      active = false;
    };
  }, [authReady, user, view, isStandaloneBajuMode, isStandaloneRegMode]);

  React.useEffect(() => {
    const handleOnline = () => {
      if (auth.currentUser && connectionError) {
        void loadAllData();
      }
    };
    window.addEventListener('online', handleOnline);
    return () => window.removeEventListener('online', handleOnline);
  }, [connectionError, loadAllData]);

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
    try {
      await logoutUser();
      setActualRole(null);
      setUnregisteredUser(false);
      clearRecords();
      showToast(langRef.current === 'en' ? 'Signed out successfully.' : 'Log keluar berjaya.');
    } catch (err) {
      showToast(
        err instanceof Error
          ? err.message
          : langRef.current === 'en'
          ? 'Sign out failed. Please try again.'
          : 'Log keluar gagal. Sila cuba lagi.',
        'error'
      );
    }
  };

  const handleExportAttendance = () => {
    if (!user) {
      showToast(
        langRef.current === 'en'
          ? 'Please sign in with Google first to export attendance Excel.'
          : 'Sila log masuk Google terlebih dahulu untuk mengeksport Excel kehadiran.',
        'error'
      );
      return;
    }
    try {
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
          ? langRef.current === 'en'
            ? `Attendance Excel file (${activeWeekLabel}) downloaded.`
            : `Fail Excel kehadiran (${activeWeekLabel}) telah dimuat turun.`
          : langRef.current === 'en'
          ? `Week ${minggu} attendance Excel file downloaded.`
          : `Fail Excel kehadiran Minggu ${minggu} telah dimuat turun.`
      );
    } catch (err) {
      showToast(
        err instanceof Error
          ? err.message
          : langRef.current === 'en'
          ? 'Failed to export Excel file.'
          : 'Gagal mengeksport fail Excel.',
        'error'
      );
    }
  };

  const isEn = lang === 'en';
  const activeTheme = NAV_ITEMS.find((n) => n.id === view) || NAV_ITEMS[0];
  const loadingFallback = (
    <div className="apple-card rounded-2xl p-8 text-center text-xs sm:text-sm text-slate-500">
      {isEn ? 'Loading...' : 'Memuatkan...'}
    </div>
  );
  const langTogglePill = (
    <div
      className="inline-flex items-center gap-0.5 p-0.5 rounded-xl bg-black/[0.06] border border-black/[0.06] shrink-0"
      role="group"
      aria-label={isEn ? 'Switch language' : 'Tukar bahasa'}
    >
      <Globe className="w-3.5 h-3.5 text-[#0E5A36] ml-1.5 mr-0.5 hidden sm:block shrink-0" />
      <button
        type="button"
        onClick={() => handleToggleLang('bm')}
        className={`px-2 py-1 rounded-lg text-[11px] font-bold transition-all whitespace-nowrap ${
          !isEn ? 'bg-[#0E5A36] text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
        }`}
      >
        BM
      </button>
      <button
        type="button"
        onClick={() => handleToggleLang('en')}
        className={`px-2 py-1 rounded-lg text-[11px] font-bold transition-all whitespace-nowrap ${
          isEn ? 'bg-[#0E5A36] text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
        }`}
      >
        EN
      </button>
    </div>
  );

  const VIEW_BG_MAP: Record<AppView, string> = {
    dashboard: 'bg-[#f4f6f5]',
    kehadiran: 'bg-[#e6f5ee]',
    laporan: 'bg-[#fceaea]',
    jadual_bertugas: 'bg-[#f2ecfd]',
    murid: 'bg-[#fdf4df]',
    yuran: 'bg-[#e4f5f4]',
    pembelian_baju: 'bg-[#fdf2f8]',
    pendaftaran_murid: 'bg-[#eef7fd]',
    tetapan: 'bg-[#e8f0fc]',
  };
  const viewBgClass = VIEW_BG_MAP[view];

  if (isStandaloneRegMode) {
    return (
      <div className="min-h-screen bg-[#eef7fd] text-[#1d1d1f]">
        <div className="no-print max-w-[1200px] mx-auto px-2.5 sm:px-6 lg:px-8 pt-2.5 flex justify-end">
          {langTogglePill}
        </div>
        <main className="max-w-[1200px] mx-auto p-2.5 sm:p-6 lg:p-8 pt-1.5 sm:pt-3">
          <React.Suspense fallback={loadingFallback}>
            <PendaftaranMuridView
              records={newStudentRegs}
              lang={lang}
              canEdit={canEdit}
              isAdmin={isAdmin}
              isSignedIn={Boolean(user)}
              standalone
              onRequestLogin={handleLogin}
              onRecordsChanged={setNewStudentRegs}
              onToast={showToast}
            />
          </React.Suspense>
        </main>
        {toast && (
          <div
            className={`no-print fixed bottom-6 right-4 lg:right-6 z-50 px-4 py-3 rounded-2xl border text-sm font-medium shadow-xl max-w-sm ${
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

  if (isStandaloneBajuMode) {
    return (
      <div className="min-h-screen bg-[#fdf2f8] text-[#1d1d1f]">
        <div className="no-print max-w-[1200px] mx-auto px-2.5 sm:px-6 lg:px-8 pt-2.5 flex justify-end">
          {langTogglePill}
        </div>
        <main className="max-w-[1200px] mx-auto p-2.5 sm:p-6 lg:p-8 pt-1.5 sm:pt-3">
          <React.Suspense fallback={loadingFallback}>
            <PembelianBajuView
              catalog={bajuCatalog}
              orders={bajuOrders}
              students={[]}
              lang={lang}
              canEdit={canEdit}
              isAdmin={isAdmin}
              isSignedIn={Boolean(user)}
              standalone
              onRequestLogin={handleLogin}
              onCatalogSaved={setBajuCatalog}
              onOrdersChanged={setBajuOrders}
              onToast={showToast}
            />
          </React.Suspense>
        </main>
        {toast && (
          <div
            className={`no-print fixed bottom-6 right-4 lg:right-6 z-50 px-4 py-3 rounded-2xl border text-sm font-medium shadow-xl max-w-sm ${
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

  return (
    <div className={`min-h-screen flex text-[#1d1d1f] ${viewBgClass}`}>
      {/* Mobile Sidebar Backdrop */}
      {sidebarOpen && (
        <div
          className="no-print fixed inset-0 z-40 bg-black/35 lg:hidden"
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
            aria-label={isEn ? 'Close menu' : 'Tutup menu'}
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
                <span className="truncate">{isEn ? item.labelEn : item.label}</span>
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
                    {user.displayName || (isEn ? 'User' : 'Pengguna')}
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
                {isEn ? 'Sign Out' : 'Log Keluar'}
              </button>
            </>
          ) : (
            <div className="space-y-2.5">
              <div className="text-[11px] text-slate-500 leading-snug">
                {isEn
                  ? 'Sign in with Google to save & manage PPKI records.'
                  : 'Log masuk Google untuk menyimpan & mengurus rekod PPKI.'}
              </div>
              <button
                type="button"
                disabled={signingIn}
                onClick={handleLogin}
                className="w-full inline-flex items-center justify-center gap-2 px-3 py-2.5 text-xs font-semibold text-white bg-[#0E5A36] hover:bg-[#0B4A2C] rounded-xl shadow-sm transition-colors disabled:opacity-60"
              >
                <LogIn className="w-3.5 h-3.5" />
                {signingIn
                  ? isEn
                    ? 'Connecting...'
                    : 'Menyambung...'
                  : isEn
                  ? 'Sign in with Google'
                  : 'Log Masuk Google'}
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
              aria-label={isEn ? 'Open menu' : 'Buka menu'}
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="text-sm text-slate-500 truncate flex items-center gap-2">
              <span className="hidden sm:inline">{SCHOOL_INFO.namaRingkas}</span>
              <span className="hidden sm:inline text-slate-300" aria-hidden="true">/</span>
              <span className={`font-bold ${activeTheme.accentText}`}>
                {isEn ? activeTheme.labelEn : activeTheme.label}
              </span>
            </div>
            {view !== 'dashboard' && view !== 'pembelian_baju' && view !== 'pendaftaran_murid' && (
              <BackToHomeButton
                compact
                label={isEn ? 'Home' : 'Utama'}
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
                <span className="hidden sm:inline">{isEn ? 'Role: ' : 'Peranan: '}</span>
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
                {signingIn ? (isEn ? 'Connecting...' : 'Menyambung...') : isEn ? 'Sign In' : 'Log Masuk'}
              </button>
            )}

            <div className="text-xs text-slate-500 font-mono tabular-nums whitespace-nowrap shrink-0 hidden md:block">
              {isActiveWeekHoliday ? activeWeekLabel : `${isEn ? 'W' : 'M'}${minggu}`} · {settings?.tahunSesi ?? new Date().getFullYear()}
            </div>

            {/* Dwi Bahasa Switcher (Sebelah Kanan Paling Atas) */}
            {langTogglePill}
          </div>
        </header>

        {/* Quiet Viewer Mode Banner */}
        {!canEdit && (
          <div className="no-print bg-amber-50/80 border-b border-amber-200/70 px-4 lg:px-8 py-2 text-xs text-amber-950 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <Eye className="w-3.5 h-3.5 text-amber-800 shrink-0" />
              <span className="truncate sm:whitespace-normal">
                <strong>{isEn ? 'Viewer Mode' : 'Mod Viewer'}</strong>
                {!user
                  ? isEn
                    ? ' · Sign in with Google to load or edit school records.'
                    : ' · Log masuk Google untuk memuatkan atau menyunting rekod sekolah.'
                  : isEn
                  ? ' · View, print A4, and export Excel only.'
                  : ' · Lihat, cetak A4, dan eksport Excel sahaja.'}
              </span>
            </div>
            {isRealAdmin ? (
              <button
                type="button"
                onClick={() => setAdminPreviewMode('editor')}
                className="text-[#0E5A36] font-semibold hover:underline whitespace-nowrap shrink-0"
              >
                {isEn ? 'Back to Editor' : 'Kembali ke Editor'}
              </button>
            ) : !user ? (
              <button
                type="button"
                onClick={handleLogin}
                className="text-[#0E5A36] font-semibold hover:underline whitespace-nowrap shrink-0"
              >
                {isEn ? 'Sign in with Google' : 'Log Masuk Google'}
              </button>
            ) : null}
          </div>
        )}

        {/* Viewport — clean spacing above page-bottom navigation */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 pb-6 lg:pb-10 max-w-[1400px] w-full mx-auto space-y-4">
          {connectionError && !loading && (
            <div className="no-print flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-2xl bg-red-50 border border-red-200 text-xs text-red-900">
              <div className="flex items-center gap-2 min-w-0">
                <WifiOff className="w-4 h-4 text-red-700 shrink-0" />
                <span>{connectionError}</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  if (needsPageReload) {
                    window.location.reload();
                  } else {
                    void loadAllData();
                  }
                }}
                className="h-8 inline-flex items-center justify-center gap-1.5 px-3 text-xs font-semibold text-white bg-[#991B1B] hover:bg-red-900 rounded-xl whitespace-nowrap shrink-0 transition-colors"
              >
                <RefreshCw className="w-3.5 h-3.5 shrink-0" />
                {needsPageReload
                  ? isEn
                    ? 'Reload'
                    : 'Muat Semula'
                  : isEn
                  ? 'Retry'
                  : 'Cuba Semula'}
              </button>
            </div>
          )}
          {loading ? (
            <div className="apple-card rounded-3xl p-10 text-center text-sm text-slate-500">
              {isEn ? 'Loading HEM PPKI data...' : 'Memuatkan data HEM PPKI...'}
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
                  mbpkFees={mbpkFees}
                  annualStats={annualStats}
                  lang={lang}
                  canEdit={canEdit}
                  onNavigate={setView}
                  onExportAttendance={handleExportAttendance}
                  onAnnualStatsSaved={setAnnualStats}
                  onToast={showToast}
                />
              )}

              <React.Suspense fallback={loadingFallback}>
                {view === 'kehadiran' && (
                  <AttendanceView
                    students={students}
                    weekStartDate={weekStartDate}
                    dayDates={dayDates}
                    minggu={minggu}
                    weekLabel={isActiveWeekHoliday ? activeWeekLabel : ''}
                    isHolidayWeek={isActiveWeekHoliday}
                    attendanceMap={attendanceMap}
                    weekMetaMap={weekMetaMap}
                    canEdit={canEdit}
                    onChangeWeek={setWeekStartDate}
                    onChangeMinggu={handleChangeMinggu}
                    onSaveWeekMeta={handleSaveWeekMeta}
                    onRefreshWeek={refreshWeekAttendance}
                    onExportExcel={handleExportAttendance}
                    lang={lang}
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
                    lang={lang}
                    onGoHome={() => setView('dashboard')}
                    onToast={showToast}
                  />
                )}

                {view === 'jadual_bertugas' && (
                  <DutyScheduleView
                    schedule={dutySchedule}
                    perdanaSchedule={perdanaDutySchedule}
                    staff={staff}
                    currentMinggu={minggu}
                    tahunSesi={settings?.tahunSesi ?? 2027}
                    lang={lang}
                    canEdit={canEdit}
                    onSaved={setDutySchedule}
                    onPerdanaSaved={setPerdanaDutySchedule}
                    onGoHome={() => setView('dashboard')}
                    onToast={showToast}
                  />
                )}

                {view === 'murid' && (
                  <StudentsView
                    students={students}
                    graduatedStudents={graduatedStudents}
                    isAdmin={isAdmin}
                    canEdit={canEdit}
                    isSignedIn={Boolean(user)}
                    onRequestLogin={handleLogin}
                    onRefresh={loadAllData}
                    lang={lang}
                    onGoHome={() => setView('dashboard')}
                    onToast={showToast}
                  />
                )}

                {view === 'yuran' && (
                  <YuranView
                    fees={mbpkFees}
                    cashbookEntries={cashbookEntries}
                    programs={yuranPrograms}
                    yuranInfo={yuranInfo}
                    students={students}
                    isAdmin={isAdmin}
                    onRefresh={loadAllData}
                    lang={lang}
                    onGoHome={() => setView('dashboard')}
                    onToast={showToast}
                  />
                )}

                {view === 'pembelian_baju' && (
                  <PembelianBajuView
                    catalog={bajuCatalog}
                    orders={bajuOrders}
                    students={students}
                    lang={lang}
                    canEdit={canEdit}
                    isAdmin={isAdmin}
                    isSignedIn={Boolean(user)}
                    onRequestLogin={handleLogin}
                    onCatalogSaved={setBajuCatalog}
                    onOrdersChanged={setBajuOrders}
                    onToast={showToast}
                  />
                )}

                {view === 'pendaftaran_murid' && (
                  <PendaftaranMuridView
                    records={newStudentRegs}
                    lang={lang}
                    canEdit={canEdit}
                    isAdmin={isAdmin}
                    isSignedIn={Boolean(user)}
                    onRequestLogin={handleLogin}
                    onRecordsChanged={setNewStudentRegs}
                    onStudentAutoAdded={(newStu) =>
                      setStudents((prev) => {
                        const norm = normalizeStudentName(newStu.nama);
                        if (
                          prev.some(
                            (s) => s.id === newStu.id || normalizeStudentName(s.nama) === norm
                          )
                        ) {
                          return prev;
                        }
                        return [...prev, newStu].sort((a, b) => {
                          const cls = a.kelas.localeCompare(b.kelas, 'ms');
                          return cls !== 0 ? cls : a.nama.localeCompare(b.nama, 'ms');
                        });
                      })
                    }
                    onToast={showToast}
                  />
                )}

                {view === 'tetapan' && (
                  <SettingsView
                    settings={settings}
                    staff={staff}
                    isAdmin={isAdmin}
                    canEdit={canEdit}
                    currentUserUid={user?.uid || (isEn ? 'Not signed in' : 'Belum log masuk')}
                    onRefresh={loadAllData}
                    lang={lang}
                    onGoHome={() => setView('dashboard')}
                    onToast={showToast}
                  />
                )}
              </React.Suspense>
            </>
          )}
        </main>

        {/* Sticky Bottom Menu: follows scroll up/down and stays in flow so the full page bottom is visible */}
        <nav
          aria-label={isEn ? 'Main navigation' : 'Navigasi utama'}
          className="no-print lg:hidden sticky bottom-0 z-30 mt-auto px-3 pt-1.5 pb-3 safe-bottom pointer-events-none"
        >
          <div className="pointer-events-auto max-w-2xl mx-auto apple-glass rounded-2xl border border-black/[0.08] shadow-lg p-1.5 flex items-center overflow-x-auto gap-0.5 sm:grid sm:grid-cols-9">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = view === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setView(item.id);
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className={`shrink-0 min-w-[54px] sm:min-w-0 flex flex-col items-center justify-center gap-0.5 min-h-[46px] rounded-xl text-[9px] sm:text-[10px] font-semibold transition-all ${
                    active ? item.activeTab : 'text-slate-600 hover:bg-black/[0.04]'
                  }`}
                >
                  <Icon className={`w-4 h-4 sm:w-4.5 sm:h-4.5 ${active ? '' : 'text-slate-500'}`} />
                  <span className="truncate max-w-full px-0.5">
                    {isEn ? item.shortLabelEn : item.shortLabel}
                  </span>
                </button>
              );
            })}
          </div>
        </nav>
      </div>

      {/* Toast Notification */}
      {toast && (
        <div
          className={`no-print fixed bottom-22 lg:bottom-6 right-4 lg:right-6 z-50 px-4 py-3 rounded-2xl border text-sm font-medium shadow-xl max-w-sm ${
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
