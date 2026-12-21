import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  KELAS_LIST,
  MAX_LENGTHS,
  OperationType,
  SCHOOL_CODE,
  type DutyReportRecord,
  type KelasName,
  type SchoolMemberRecord,
  type SchoolSettingsRecord,
  type StaffMemberRecord,
  type StudentPrivateInfo,
  type StudentRecord,
  type UserRole,
  type WeekMetaRecord,
  type WeeklyAttendanceRecord,
} from '../types';
import {
  formatNoKp,
  getEffectiveDob,
  getSchoolDayIndex,
  makeAttendanceDocId,
  makeDutyReportDocId,
} from './dateUtils';
import { auth, db, handleFirestoreError } from './firebase';

function requireUid(): string {
  const uid = auth.currentUser?.uid;
  if (!uid) {
    throw new Error('Pengguna belum log masuk.');
  }
  return uid;
}

function clampStr(val: string | undefined | null, max: number): string {
  return (val || '').trim().slice(0, max);
}

function safeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now()}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

// ---------- Students ----------
export async function fetchStudents(): Promise<StudentRecord[]> {
  const path = 'students';
  try {
    const q = query(
      collection(db, path),
      where('schoolCode', '==', SCHOOL_CODE),
      limit(300)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<StudentRecord, 'id'>) }))
      .sort((a, b) => {
        const cls = a.kelas.localeCompare(b.kelas, 'ms');
        return cls !== 0 ? cls : a.nama.localeCompare(b.nama, 'ms');
      });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function createStudent(input: {
  nama: string;
  kelas: KelasName;
  jantina: 'L' | 'P';
  noKp?: string;
  tarikhLahir?: string;
  kategoriOku?: string;
  statusAktif?: boolean;
  privateInfo?: {
    noKp?: string;
    noOku?: string;
    namaWaris?: string;
    noTelWaris?: string;
    catatanKesihatan?: string;
  };
}): Promise<string> {
  const uid = requireUid();
  const id = safeId('stu');
  const path = `students/${id}`;
  try {
    const cleanNoKp = clampStr(
      formatNoKp(input.noKp || input.privateInfo?.noKp),
      MAX_LENGTHS.noKp
    );
    const cleanDob = getEffectiveDob(input.tarikhLahir, cleanNoKp);
    const payload: Record<string, unknown> = {
      nama: clampStr(input.nama, MAX_LENGTHS.nama),
      kelas: input.kelas,
      jantina: input.jantina,
      kategoriOku: clampStr(input.kategoriOku, MAX_LENGTHS.kategoriOku),
      statusAktif: input.statusAktif ?? true,
      schoolCode: SCHOOL_CODE,
      ownerId: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (cleanNoKp) {
      payload.noKp = cleanNoKp;
    }
    if (cleanDob) {
      payload.tarikhLahir = cleanDob;
    }
    await setDoc(doc(db, 'students', id), payload);

    if (input.privateInfo) {
      await saveStudentPrivateInfo(id, {
        ...input.privateInfo,
        noKp: cleanNoKp,
      });
    }
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateStudent(
  id: string,
  input: {
    nama: string;
    kelas: KelasName;
    jantina: 'L' | 'P';
    noKp?: string;
    tarikhLahir?: string;
    kategoriOku?: string;
    statusAktif: boolean;
  }
): Promise<void> {
  const path = `students/${id}`;
  try {
    const cleanNoKp = clampStr(formatNoKp(input.noKp), MAX_LENGTHS.noKp);
    const cleanDob = getEffectiveDob(input.tarikhLahir, cleanNoKp);
    await updateDoc(doc(db, 'students', id), {
      nama: clampStr(input.nama, MAX_LENGTHS.nama),
      kelas: input.kelas,
      jantina: input.jantina,
      noKp: cleanNoKp,
      tarikhLahir: cleanDob,
      kategoriOku: clampStr(input.kategoriOku, MAX_LENGTHS.kategoriOku),
      statusAktif: input.statusAktif,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function updateStudentKelas(id: string, kelas: KelasName): Promise<void> {
  const path = `students/${id}`;
  try {
    await updateDoc(doc(db, 'students', id), {
      kelas,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteStudent(id: string): Promise<void> {
  const path = `students/${id}`;
  try {
    try {
      await deleteDoc(doc(db, 'students', id, 'private', 'info'));
    } catch {
      // Ignore if private info doc does not exist
    }
    await deleteDoc(doc(db, 'students', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function fetchStudentPrivateInfo(studentId: string): Promise<StudentPrivateInfo | null> {
  const path = `students/${studentId}/private/info`;
  try {
    const snap = await getDoc(doc(db, 'students', studentId, 'private', 'info'));
    if (!snap.exists()) return null;
    return snap.data() as StudentPrivateInfo;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function saveStudentPrivateInfo(
  studentId: string,
  info: {
    noKp?: string;
    noOku?: string;
    namaWaris?: string;
    noTelWaris?: string;
    catatanKesihatan?: string;
  }
): Promise<void> {
  const uid = requireUid();
  const path = `students/${studentId}/private/info`;
  try {
    const ref = doc(db, 'students', studentId, 'private', 'info');
    const snap = await getDoc(ref);
    const cleaned = {
      noKp: clampStr(info.noKp, MAX_LENGTHS.noKp),
      noOku: clampStr(info.noOku, MAX_LENGTHS.noOku),
      namaWaris: clampStr(info.namaWaris, MAX_LENGTHS.nama),
      noTelWaris: clampStr(info.noTelWaris, MAX_LENGTHS.noTel),
      catatanKesihatan: clampStr(info.catatanKesihatan, MAX_LENGTHS.catatanKesihatan),
      updatedAt: serverTimestamp(),
    };
    if (snap.exists()) {
      await updateDoc(ref, cleaned);
    } else {
      await setDoc(ref, {
        ...cleaned,
        schoolCode: SCHOOL_CODE,
        ownerId: uid,
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function bulkImportStudents(
  rows: {
    nama: string;
    kelas: KelasName;
    jantina: 'L' | 'P';
    noKp?: string;
    tarikhLahir?: string;
    kategoriOku: string;
  }[]
): Promise<number> {
  const uid = requireUid();
  const path = 'students';
  try {
    const validRows = rows
      .map((r) => {
        const cleanNoKp = clampStr(formatNoKp(r.noKp), MAX_LENGTHS.noKp);
        return {
          nama: clampStr(r.nama, MAX_LENGTHS.nama),
          kelas: r.kelas,
          jantina: r.jantina,
          noKp: cleanNoKp,
          tarikhLahir: getEffectiveDob(r.tarikhLahir, cleanNoKp),
          kategoriOku: clampStr(r.kategoriOku, MAX_LENGTHS.kategoriOku),
        };
      })
      .filter(
        (r) =>
          r.nama.length >= 2 &&
          KELAS_LIST.includes(r.kelas) &&
          (r.jantina === 'L' || r.jantina === 'P')
      )
      .slice(0, 150);

    const chunkSize = 40;
    let count = 0;
    for (let i = 0; i < validRows.length; i += chunkSize) {
      const batch = writeBatch(db);
      const slice = validRows.slice(i, i + chunkSize);
      for (const row of slice) {
        const id = safeId(`stu_${count}`);
        const payload: Record<string, unknown> = {
          nama: row.nama,
          kelas: row.kelas,
          jantina: row.jantina,
          kategoriOku: row.kategoriOku,
          statusAktif: true,
          schoolCode: SCHOOL_CODE,
          ownerId: uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        if (row.noKp) {
          payload.noKp = row.noKp;
        }
        if (row.tarikhLahir) {
          payload.tarikhLahir = row.tarikhLahir;
        }
        batch.set(doc(db, 'students', id), payload);
        count++;
      }
      await batch.commit();
    }
    return count;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

// ---------- Weekly Attendance ----------
export async function fetchAttendanceForWeek(
  weekStartDate: string
): Promise<WeeklyAttendanceRecord[]> {
  const path = 'weekly_attendance';
  try {
    const q = query(
      collection(db, path),
      where('schoolCode', '==', SCHOOL_CODE),
      where('weekStartDate', '==', weekStartDate),
      limit(12)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<WeeklyAttendanceRecord, 'id'>),
    }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function fetchRecentAttendanceRecords(): Promise<WeeklyAttendanceRecord[]> {
  const path = 'weekly_attendance';
  try {
    const q = query(
      collection(db, path),
      where('schoolCode', '==', SCHOOL_CODE),
      limit(60)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<WeeklyAttendanceRecord, 'id'>),
    }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function saveWeeklyAttendance(input: {
  weekStartDate: string;
  weekEndDate: string;
  minggu: number;
  kelas: KelasName;
  dayDates: string[];
  entries: Record<string, string>;
  dayHolidays: boolean[];
  catatanMingguan?: string;
  totalMurid: number;
  totalHadir: number;
  totalTidakHadir: number;
  peratusKehadiran: number;
}): Promise<void> {
  const uid = requireUid();
  const docId = makeAttendanceDocId(input.weekStartDate, input.kelas);
  const path = `weekly_attendance/${docId}`;
  try {
    const ref = doc(db, 'weekly_attendance', docId);
    const existingSnap = await getDoc(ref);

    // Ensure bounded map (max 80) and sanitized 5-char strings
    const sanitizedEntries: Record<string, string> = {};
    const keys = Object.keys(input.entries).slice(0, 80);
    for (const k of keys) {
      sanitizedEntries[k] = (input.entries[k] || '-----')
        .replace(/[^HTSC-]/g, '-')
        .padEnd(5, '-')
        .slice(0, 5);
    }

    const common = {
      minggu: Math.max(1, Math.min(53, Math.round(input.minggu))),
      dayDates: input.dayDates.slice(0, 5),
      entries: sanitizedEntries,
      dayHolidays: input.dayHolidays.slice(0, 5).map(Boolean),
      catatanMingguan: clampStr(input.catatanMingguan, MAX_LENGTHS.catatanMingguan),
      totalMurid: Math.max(0, Math.min(100, Math.round(input.totalMurid))),
      totalHadir: Math.max(0, Math.min(500, Math.round(input.totalHadir))),
      totalTidakHadir: Math.max(0, Math.min(500, Math.round(input.totalTidakHadir))),
      peratusKehadiran: Math.max(0, Math.min(100, Number(input.peratusKehadiran.toFixed(1)))),
      updatedAt: serverTimestamp(),
    };

    if (existingSnap.exists()) {
      await updateDoc(ref, common);
    } else {
      await setDoc(ref, {
        weekStartDate: input.weekStartDate,
        weekEndDate: input.weekEndDate,
        kelas: input.kelas,
        ...common,
        schoolCode: SCHOOL_CODE,
        ownerId: uid,
        createdAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export interface DailyAttendanceSummary {
  isWeekend: boolean;
  isHolidayAll: boolean;
  hasRecords: boolean;
  hasMarks: boolean;
  minggu: number | null;
  penuh: number;
  hadir: number;
  tidakHadir: number;
  markedCount: number;
  peratus: number;
  classesWithRecords: number;
}

export function computeDailyAttendanceFromWeekDocs(
  tarikh: string,
  weekDocs: WeeklyAttendanceRecord[],
  activeStudents: StudentRecord[]
): DailyAttendanceSummary {
  const dayIdx = getSchoolDayIndex(tarikh);
  const penuh = activeStudents.length;
  const savedMinggu =
    weekDocs.find((d) => typeof d.minggu === 'number' && d.minggu >= 1 && d.minggu <= 53)
      ?.minggu ?? null;

  if (dayIdx < 0) {
    return {
      isWeekend: true,
      isHolidayAll: false,
      hasRecords: weekDocs.length > 0,
      hasMarks: false,
      minggu: savedMinggu,
      penuh,
      hadir: 0,
      tidakHadir: 0,
      markedCount: 0,
      peratus: 0,
      classesWithRecords: weekDocs.length,
    };
  }

  let hadir = 0;
  let explicitTidakHadir = 0;
  let holidayClasses = 0;
  let classesWithRecords = 0;

  for (const kelas of KELAS_LIST) {
    const docRec = weekDocs.find((d) => d.kelas === kelas);
    if (!docRec) continue;
    classesWithRecords++;
    if (docRec.dayHolidays?.[dayIdx]) {
      holidayClasses++;
      continue;
    }
    const clsStudents = activeStudents.filter((s) => s.kelas === kelas);
    for (const stu of clsStudents) {
      const ch = (docRec.entries?.[stu.id] || '-----')[dayIdx];
      if (ch === 'H') hadir++;
      else if (ch === 'T' || ch === 'S' || ch === 'C') explicitTidakHadir++;
    }
  }

  const markedCount = hadir + explicitTidakHadir;
  const isHolidayAll = classesWithRecords > 0 && holidayClasses === classesWithRecords;
  const hasMarks = markedCount > 0;
  const tidakHadir = hasMarks ? Math.max(0, penuh - hadir) : 0;
  const peratus =
    hasMarks && penuh > 0 ? Number(((hadir / penuh) * 100).toFixed(1)) : 0;

  return {
    isWeekend: false,
    isHolidayAll,
    hasRecords: classesWithRecords > 0,
    hasMarks,
    minggu: savedMinggu,
    penuh,
    hadir,
    tidakHadir,
    markedCount,
    peratus,
    classesWithRecords,
  };
}

/**
 * Automatically updates existing DRAFT (unlocked) duty reports for a given school week
 * with the latest attendance numbers and Minggu Persekolahan saved in Rekod Kehadiran Mingguan.
 * Reports marked 'disahkan' (locked) are never modified.
 */
export async function syncDraftDutyReportsForWeek(
  weekStartDate: string,
  dayDates: string[],
  minggu: number,
  activeStudents: StudentRecord[]
): Promise<number> {
  const weekDocs = await fetchAttendanceForWeek(weekStartDate);
  if (weekDocs.length === 0) return 0;

  let syncedCount = 0;
  for (const tarikh of dayDates) {
    const docId = makeDutyReportDocId(tarikh);
    const ref = doc(db, 'duty_reports', docId);
    const snap = await getDoc(ref);
    if (!snap.exists()) continue;

    const existing = snap.data() as Omit<DutyReportRecord, 'id'>;
    // Never touch locked/verified reports
    if (existing.status !== 'draf') continue;

    const summary = computeDailyAttendanceFromWeekDocs(tarikh, weekDocs, activeStudents);
    const safeMinggu = Math.max(1, Math.min(53, Math.round(minggu)));

    const updates: Record<string, unknown> = {
      minggu: safeMinggu,
      updatedAt: serverTimestamp(),
    };

    if (summary.hasMarks && !summary.isHolidayAll) {
      updates.jumlahPenuhPelajar = Math.max(0, Math.min(300, Math.round(summary.penuh)));
      updates.jumlahKedatanganHariIni = Math.max(0, Math.min(300, Math.round(summary.hadir)));
      updates.jumlahPelajarTidakHadir = Math.max(0, Math.min(300, Math.round(summary.tidakHadir)));
      updates.peratusKehadiranPelajar = Math.max(
        0,
        Math.min(100, Number(summary.peratus.toFixed(1)))
      );
    }

    try {
      await updateDoc(ref, updates);
      syncedCount++;
    } catch {
      // Skip if locked or permission restricted
    }
  }
  return syncedCount;
}

// ---------- Duty Reports ----------
export async function fetchDutyReports(): Promise<DutyReportRecord[]> {
  const path = 'duty_reports';
  try {
    const q = query(
      collection(db, path),
      where('schoolCode', '==', SCHOOL_CODE),
      limit(250)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<DutyReportRecord, 'id'>) }))
      .sort((a, b) => b.tarikh.localeCompare(a.tarikh));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function saveDutyReport(
  input: Omit<DutyReportRecord, 'id' | 'schoolCode' | 'ownerId' | 'createdAt' | 'updatedAt'>
): Promise<string> {
  const uid = requireUid();
  const docId = makeDutyReportDocId(input.tarikh);
  const path = `duty_reports/${docId}`;
  try {
    const ref = doc(db, 'duty_reports', docId);
    const snap = await getDoc(ref);

    const common = {
      hari: input.hari,
      minggu: Math.max(1, Math.min(53, Math.round(input.minggu))),
      guruBertugas1: clampStr(input.guruBertugas1, MAX_LENGTHS.nama),
      guruBertugas2: clampStr(input.guruBertugas2, MAX_LENGTHS.nama),
      ppmBertugas: clampStr(input.ppmBertugas, MAX_LENGTHS.nama),
      guruTidakHadir: clampStr(input.guruTidakHadir, MAX_LENGTHS.sebabTidakHadir),
      ppmTidakHadir: clampStr(input.ppmTidakHadir, MAX_LENGTHS.sebabTidakHadir),
      jumlahKehadiranGuru: Math.max(0, Math.min(100, Math.round(input.jumlahKehadiranGuru))),
      jumlahPenuhGuru: Math.max(0, Math.min(100, Math.round(input.jumlahPenuhGuru))),
      jumlahKehadiranPpm: Math.max(0, Math.min(100, Math.round(input.jumlahKehadiranPpm))),
      jumlahPenuhPpm: Math.max(0, Math.min(100, Math.round(input.jumlahPenuhPpm))),
      jumlahPenuhPelajar: Math.max(0, Math.min(300, Math.round(input.jumlahPenuhPelajar))),
      jumlahKedatanganHariIni: Math.max(0, Math.min(300, Math.round(input.jumlahKedatanganHariIni))),
      jumlahPelajarTidakHadir: Math.max(0, Math.min(300, Math.round(input.jumlahPelajarTidakHadir))),
      peratusKehadiranPelajar: Math.max(
        0,
        Math.min(100, Number(input.peratusKehadiranPelajar.toFixed(1)))
      ),
      ulasanDisiplin: clampStr(input.ulasanDisiplin, MAX_LENGTHS.laporanText),
      tahapDisiplin: input.tahapDisiplin,
      ulasanKebersihan: clampStr(input.ulasanKebersihan, MAX_LENGTHS.laporanText),
      tahapKebersihan: input.tahapKebersihan,
      halHalLain: clampStr(input.halHalLain, MAX_LENGTHS.laporanText),
      disediakanOleh: clampStr(input.disediakanOleh, MAX_LENGTHS.nama),
      disemakOleh: clampStr(input.disemakOleh, MAX_LENGTHS.nama),
      status: input.status,
      updatedAt: serverTimestamp(),
    };

    if (snap.exists()) {
      await updateDoc(ref, common);
    } else {
      await setDoc(ref, {
        tarikh: input.tarikh,
        ...common,
        schoolCode: SCHOOL_CODE,
        ownerId: uid,
        createdAt: serverTimestamp(),
      });
    }
    return docId;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function deleteDutyReport(id: string): Promise<void> {
  const path = `duty_reports/${id}`;
  try {
    await deleteDoc(doc(db, 'duty_reports', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// ---------- Staff Directory ----------
export async function fetchStaffDirectory(): Promise<StaffMemberRecord[]> {
  const path = 'staff_directory';
  try {
    const q = query(
      collection(db, path),
      where('schoolCode', '==', SCHOOL_CODE),
      limit(100)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<StaffMemberRecord, 'id'>) }))
      .sort((a, b) => a.nama.localeCompare(b.nama, 'ms'));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function addStaffMember(nama: string, jawatan: 'Guru' | 'PPM'): Promise<string> {
  const uid = requireUid();
  const id = safeId('stf');
  const path = `staff_directory/${id}`;
  try {
    await setDoc(doc(db, 'staff_directory', id), {
      nama: clampStr(nama, MAX_LENGTHS.nama),
      jawatan,
      schoolCode: SCHOOL_CODE,
      ownerId: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function deleteStaffMember(id: string): Promise<void> {
  const path = `staff_directory/${id}`;
  try {
    await deleteDoc(doc(db, 'staff_directory', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// ---------- School Settings ----------
export async function fetchSchoolSettings(): Promise<SchoolSettingsRecord | null> {
  const path = 'school_settings/main';
  try {
    const snap = await getDoc(doc(db, 'school_settings', 'main'));
    if (!snap.exists()) return null;
    return snap.data() as SchoolSettingsRecord;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function saveSchoolSettings(input: {
  namaPengetua: string;
  namaPkPpki: string;
  namaPenyelarasHem: string;
  tahunSesi: number;
  jumlahGuruDefault: number;
  jumlahPpmDefault: number;
}): Promise<void> {
  const uid = requireUid();
  const path = 'school_settings/main';
  try {
    const ref = doc(db, 'school_settings', 'main');
    const snap = await getDoc(ref);
    const cleaned = {
      namaPengetua: clampStr(input.namaPengetua, MAX_LENGTHS.nama),
      namaPkPpki: clampStr(input.namaPkPpki, MAX_LENGTHS.nama),
      namaPenyelarasHem: clampStr(input.namaPenyelarasHem, MAX_LENGTHS.nama),
      tahunSesi: Math.max(2020, Math.min(2040, Math.round(input.tahunSesi))),
      jumlahGuruDefault: Math.max(0, Math.min(100, Math.round(input.jumlahGuruDefault))),
      jumlahPpmDefault: Math.max(0, Math.min(100, Math.round(input.jumlahPpmDefault))),
      updatedAt: serverTimestamp(),
    };
    if (snap.exists()) {
      await updateDoc(ref, cleaned);
    } else {
      await setDoc(ref, {
        ...cleaned,
        schoolCode: SCHOOL_CODE,
        ownerId: uid,
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

// ---------- School Members (Admin RBAC) ----------
export async function fetchSchoolMembers(): Promise<SchoolMemberRecord[]> {
  const path = 'school_members';
  try {
    const q = query(
      collection(db, path),
      where('schoolCode', '==', SCHOOL_CODE),
      limit(60)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as SchoolMemberRecord);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function fetchMyMemberProfile(uid: string): Promise<SchoolMemberRecord | null> {
  const path = `school_members/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'school_members', uid));
    if (!snap.exists()) return null;
    return snap.data() as SchoolMemberRecord;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function addOrUpdateSchoolMember(input: {
  uid: string;
  displayName: string;
  email: string;
  role: UserRole;
  active: boolean;
}): Promise<void> {
  const cleanUid = input.uid.trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, MAX_LENGTHS.id);
  const path = `school_members/${cleanUid}`;
  try {
    const ref = doc(db, 'school_members', cleanUid);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, {
        displayName: clampStr(input.displayName, 120),
        email: clampStr(input.email, MAX_LENGTHS.email),
        role: input.role,
        active: input.active,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        uid: cleanUid,
        displayName: clampStr(input.displayName, 120),
        email: clampStr(input.email, MAX_LENGTHS.email),
        role: input.role,
        active: input.active,
        schoolCode: SCHOOL_CODE,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

// ---------- Week Meta (Manual Week Label / School Holiday Weeks) ----------
export async function fetchAllWeekMeta(): Promise<WeekMetaRecord[]> {
  const path = 'week_meta';
  try {
    const q = query(
      collection(db, path),
      where('schoolCode', '==', SCHOOL_CODE),
      limit(100)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<WeekMetaRecord, 'id'>),
    }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function saveWeekMeta(input: {
  weekStartDate: string;
  minggu: number;
  labelMinggu: string;
  isCuti: boolean;
}): Promise<void> {
  const uid = requireUid();
  const docId = input.weekStartDate.trim();
  const path = `week_meta/${docId}`;
  try {
    const ref = doc(db, 'week_meta', docId);
    const snap = await getDoc(ref);
    const safeMinggu = Math.max(1, Math.min(53, Math.round(input.minggu || 1)));
    const safeLabel = clampStr(input.labelMinggu, MAX_LENGTHS.labelMinggu);
    const common = {
      minggu: safeMinggu,
      labelMinggu: safeLabel,
      isCuti: Boolean(input.isCuti),
      updatedAt: serverTimestamp(),
    };
    if (snap.exists()) {
      await updateDoc(ref, common);
    } else {
      await setDoc(ref, {
        weekStartDate: docId,
        ...common,
        schoolCode: SCHOOL_CODE,
        ownerId: uid,
        createdAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}
