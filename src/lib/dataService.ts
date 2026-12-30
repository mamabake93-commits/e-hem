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
  ANNUAL_STAT_YEARS,
  SCHOOL_CODE,
  type AnnualStatYearEntry,
  type AnnualStatsRecord,
  type BajuCatalogItem,
  type BajuCatalogRecord,
  type BajuOrderItem,
  type BajuOrderRecord,
  type BajuOrderStatus,
  type CashbookEntryRecord,
  type CashbookEntryType,
  type CashbookSource,
  type DutyReportRecord,
  type DutyScheduleRecord,
  type DutyScheduleRow,
  type FeePaymentRecord,
  type GraduatedStudentRecord,
  type KelasName,
  type MbpkFeeRecord,
  type NewStudentRegistrationRecord,
  type PaymentItemAllocation,
  type PaymentMethod,
  type ProgramStatus,
  type ReturnedItemCheck,
  type SchoolMemberRecord,
  type SchoolSettingsRecord,
  type StaffMemberRecord,
  type StudentPrivateInfo,
  type StudentRecord,
  type UserRole,
  type WeekMetaRecord,
  type WeeklyAttendanceRecord,
  type YuranInfoRecord,
  type YuranInfoTableRow,
  type YuranProgramRecord,
} from '../types';
import {
  formatNoKp,
  formatTarikhPendek,
  getEffectiveDob,
  getSchoolDayIndex,
  makeAttendanceDocId,
  makeDutyReportDocId,
} from './dateUtils';
import { getKpm2027WeekByNumber } from './academicCalendar2027';
import { DUTY_SCHEDULE_SEED_KPM_2027 } from './dutyScheduleSeed';
import { PERDANA_DUTY_SCHEDULE_SEED_2027 } from './perdanaDutyScheduleSeed';
import { findStudentPdfEnrichment } from './studentEnrichmentSeed';
import {
  computeYuranJumlah,
  makeYuranSeedDocId,
  roundRm,
  type YuranSeedRow,
} from './yuranSeedData';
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

export interface StudentDeleteSummary {
  attendanceUpdated: number;
  attendanceDeleted: number;
  feesDeleted: number;
  paymentsDeleted: number;
  cashbookDeleted: number;
  bajuOrdersDeleted: number;
  registrationsDeleted: number;
}

export async function deleteStudent(id: string): Promise<StudentDeleteSummary> {
  const path = `students/${id}`;
  const summary: StudentDeleteSummary = {
    attendanceUpdated: 0,
    attendanceDeleted: 0,
    feesDeleted: 0,
    paymentsDeleted: 0,
    cashbookDeleted: 0,
    bajuOrdersDeleted: 0,
    registrationsDeleted: 0,
  };

  try {
    // 1. Read student record first to capture normalized full name for cross-module cleanup
    const studentRef = doc(db, 'students', id);
    const stuSnap = await getDoc(studentRef);
    const targetNameNorm = stuSnap.exists()
      ? normalizeStudentName(String((stuSnap.data() as Partial<StudentRecord>).nama || ''))
      : '';
    const canMatchByName = targetNameNorm.length >= 2;

    // 2. Clean student entry from all weekly_attendance documents & recompute totals
    try {
      const attSnap = await getDocs(
        query(
          collection(db, 'weekly_attendance'),
          where('schoolCode', '==', SCHOOL_CODE),
          limit(320)
        )
      );
      for (const d of attSnap.docs) {
        const data = d.data() as Omit<WeeklyAttendanceRecord, 'id'>;
        const origEntries = data.entries || {};
        if (!Object.prototype.hasOwnProperty.call(origEntries, id)) continue;

        const nextEntries: Record<string, string> = { ...origEntries };
        delete nextEntries[id];

        const dayHolidays = Array.isArray(data.dayHolidays)
          ? data.dayHolidays.slice(0, 5)
          : [false, false, false, false, false];
        const remainingKeys = Object.keys(nextEntries);
        const hasAnyHoliday = dayHolidays.some(Boolean);
        const hasNote = Boolean((data.catatanMingguan || '').trim());

        if (remainingKeys.length === 0 && !hasAnyHoliday && !hasNote) {
          await deleteDoc(d.ref);
          summary.attendanceDeleted++;
          continue;
        }

        let totalHadir = 0;
        let totalTidakHadir = 0;
        let totalPossible = 0;
        for (const stuKey of remainingKeys) {
          const raw = String(nextEntries[stuKey] || '-----').padEnd(5, '-');
          for (let i = 0; i < 5; i++) {
            if (dayHolidays[i]) continue;
            const ch = raw[i];
            if (ch === 'H') {
              totalHadir++;
              totalPossible++;
            } else if (ch === 'T' || ch === 'S' || ch === 'C') {
              totalTidakHadir++;
              totalPossible++;
            }
          }
        }
        const totalMurid = Math.max(
          remainingKeys.length,
          Math.max(0, Math.round(data.totalMurid || 0) - 1)
        );
        const peratusKehadiran =
          totalPossible > 0 ? Number(((totalHadir / totalPossible) * 100).toFixed(1)) : 0;

        await updateDoc(d.ref, {
          entries: nextEntries,
          totalMurid: Math.min(100, totalMurid),
          totalHadir: Math.min(500, totalHadir),
          totalTidakHadir: Math.min(500, totalTidakHadir),
          peratusKehadiran: Math.max(0, Math.min(100, peratusKehadiran)),
          updatedAt: serverTimestamp(),
        });
        summary.attendanceUpdated++;
      }
    } catch {
      // Continue deleting remaining records even if an individual cleanup query fails
    }

    // 3. Delete matching mbpk_fees records (+ their payments subcollection)
    const deletedFeeIds = new Set<string>();
    const deletedPaymentIds = new Set<string>();
    if (canMatchByName) {
      try {
        const feeSnap = await getDocs(
          query(
            collection(db, 'mbpk_fees'),
            where('schoolCode', '==', SCHOOL_CODE),
            limit(250)
          )
        );
        for (const d of feeSnap.docs) {
          const fee = d.data() as Partial<MbpkFeeRecord>;
          if (normalizeStudentName(String(fee.nama || '')) !== targetNameNorm) continue;

          deletedFeeIds.add(d.id);
          try {
            const paySnap = await getDocs(
              query(
                collection(db, 'mbpk_fees', d.id, 'payments'),
                where('schoolCode', '==', SCHOOL_CODE),
                limit(200)
              )
            );
            for (const p of paySnap.docs) {
              deletedPaymentIds.add(p.id);
              await deleteDoc(p.ref);
              summary.paymentsDeleted++;
            }
          } catch {
            // Ignore missing/empty payments subcollection
          }

          await deleteDoc(d.ref);
          summary.feesDeleted++;
        }
      } catch {
        // Continue cleanup
      }
    }

    // 4. Delete matching cashbook_entries linked by feeId, paymentId, or exact studentName
    if (canMatchByName || deletedFeeIds.size > 0 || deletedPaymentIds.size > 0) {
      try {
        const cbSnap = await getDocs(
          query(
            collection(db, 'cashbook_entries'),
            where('schoolCode', '==', SCHOOL_CODE),
            limit(400)
          )
        );
        for (const d of cbSnap.docs) {
          const entry = d.data() as Partial<CashbookEntryRecord>;
          const matchesFee = Boolean(entry.feeId && deletedFeeIds.has(entry.feeId));
          const matchesPayment = Boolean(entry.paymentId && deletedPaymentIds.has(entry.paymentId));
          const matchesName =
            canMatchByName &&
            Boolean(entry.studentName && normalizeStudentName(entry.studentName) === targetNameNorm);

          if (matchesFee || matchesPayment || matchesName) {
            await deleteDoc(d.ref);
            summary.cashbookDeleted++;
          }
        }
      } catch {
        // Continue cleanup
      }
    }

    // 5. Delete matching baju_orders (+ private/contact)
    if (canMatchByName) {
      try {
        const orderSnap = await getDocs(
          query(
            collection(db, 'baju_orders'),
            where('schoolCode', '==', SCHOOL_CODE),
            limit(400)
          )
        );
        for (const d of orderSnap.docs) {
          const order = d.data() as Partial<BajuOrderRecord>;
          if (normalizeStudentName(String(order.namaMurid || '')) !== targetNameNorm) continue;

          try {
            await deleteDoc(doc(db, 'baju_orders', d.id, 'private', 'contact'));
          } catch {
            // Ignore if private contact doc does not exist
          }
          await deleteDoc(d.ref);
          summary.bajuOrdersDeleted++;
        }
      } catch {
        // Continue cleanup
      }
    }

    // 6. Delete matching new_student_registrations (+ private/contact) so student never re-enrolls
    try {
      const regSnap = await getDocs(
        query(
          collection(db, 'new_student_registrations'),
          where('schoolCode', '==', SCHOOL_CODE),
          limit(300)
        )
      );
      for (const d of regSnap.docs) {
        const reg = d.data() as Partial<NewStudentRegistrationRecord>;
        const matchesId = id === makeRegistrationStudentId(d.id);
        const matchesName =
          canMatchByName && normalizeStudentName(String(reg.namaMurid || '')) === targetNameNorm;

        if (!matchesId && !matchesName) continue;

        try {
          await deleteDoc(doc(db, 'new_student_registrations', d.id, 'private', 'contact'));
        } catch {
          // Ignore if private contact doc does not exist
        }
        await deleteDoc(d.ref);
        summary.registrationsDeleted++;
      }
    } catch {
      // Continue cleanup
    }

    // 7. Delete student private info and main student record
    try {
      await deleteDoc(doc(db, 'students', id, 'private', 'info'));
    } catch {
      // Ignore if private info doc does not exist
    }
    if (stuSnap.exists()) {
      await deleteDoc(studentRef);
    }

    return summary;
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

export interface StudentPdfSyncResult {
  matched: number;
  updated: number;
  privateUpdated: number;
  skipped: number;
}

/**
 * Mengemaskini No. KP, Tarikh Lahir (dan No. Kad OKU peribadi) murid sedia ada
 * berdasarkan padanan nama daripada fail PDF rasmi SENARAI_NAMA_MURID.pdf.
 * Kelas sedia ada TIDAK diubah dan tiada rekod baharu dicipta atau dipadam.
 */
export async function syncStudentsFromPdfEnrichment(
  students: StudentRecord[],
  options?: { forcePrivateSync?: boolean }
): Promise<StudentPdfSyncResult> {
  const uid = requireUid();
  const forcePrivateSync = Boolean(options?.forcePrivateSync);
  const result: StudentPdfSyncResult = {
    matched: 0,
    updated: 0,
    privateUpdated: 0,
    skipped: 0,
  };

  const mainUpdates: Array<{ stu: StudentRecord; noKp: string; tarikhLahir: string }> = [];
  const privateTargets: Array<{ stu: StudentRecord; noKp: string; noOku: string }> = [];

  for (const stu of students) {
    const match = findStudentPdfEnrichment(stu.nama);
    if (!match) {
      result.skipped++;
      continue;
    }
    result.matched++;

    const cleanNoKp = clampStr(formatNoKp(match.noKp), MAX_LENGTHS.noKp);
    const cleanDob = getEffectiveDob(match.tarikhLahir, cleanNoKp);
    const currentNoKp = clampStr(formatNoKp(stu.noKp), MAX_LENGTHS.noKp);
    const currentDob = (stu.tarikhLahir || '').trim();
    const needsMainUpdate = currentNoKp !== cleanNoKp || currentDob !== cleanDob;

    if (needsMainUpdate) {
      mainUpdates.push({ stu, noKp: cleanNoKp, tarikhLahir: cleanDob });
    }
    if (needsMainUpdate || forcePrivateSync) {
      privateTargets.push({
        stu,
        noKp: cleanNoKp,
        noOku: clampStr(match.noOku, MAX_LENGTHS.noOku),
      });
    }
  }

  // 1. Batch-update student fields (noKp & tarikhLahir ONLY; never touch kelas)
  const chunkSize = 40;
  for (let i = 0; i < mainUpdates.length; i += chunkSize) {
    const batch = writeBatch(db);
    const slice = mainUpdates.slice(i, i + chunkSize);
    for (const item of slice) {
      batch.update(doc(db, 'students', item.stu.id), {
        noKp: item.noKp,
        tarikhLahir: item.tarikhLahir,
        updatedAt: serverTimestamp(),
      });
    }
    try {
      await batch.commit();
      result.updated += slice.length;
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'students');
    }
  }

  // 2. Sync noKp & noOku into private/info while preserving existing guardian & health info
  for (const item of privateTargets) {
    try {
      const ref = doc(db, 'students', item.stu.id, 'private', 'info');
      const snap = await getDoc(ref);
      if (snap.exists()) {
        const existing = snap.data() as StudentPrivateInfo;
        const existingNoKp = clampStr(formatNoKp(existing.noKp), MAX_LENGTHS.noKp);
        const existingNoOku = clampStr(existing.noOku, MAX_LENGTHS.noOku);
        if (existingNoKp === item.noKp && existingNoOku === item.noOku) {
          continue;
        }
        await updateDoc(ref, {
          noKp: item.noKp,
          noOku: item.noOku,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(ref, {
          noKp: item.noKp,
          noOku: item.noOku,
          namaWaris: '',
          noTelWaris: '',
          catatanKesihatan: '',
          schoolCode: SCHOOL_CODE,
          ownerId: uid,
          updatedAt: serverTimestamp(),
        });
      }
      result.privateUpdated++;
    } catch {
      // Non-fatal per student so remaining records continue updating
    }
  }

  return result;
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

export async function fetchAttendanceOverview(): Promise<WeeklyAttendanceRecord[]> {
  const path = 'weekly_attendance';
  try {
    const q = query(
      collection(db, path),
      where('schoolCode', '==', SCHOOL_CODE),
      limit(320)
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

// ---------- Yuran & Lejar Kewangan MBPK Samanan ----------
function clampMoney(val: number | undefined | null, min = 0, max = 10000): number {
  const num = Number(val);
  if (!Number.isFinite(num)) return 0;
  return roundRm(Math.max(min, Math.min(max, num)));
}

export async function fetchMbpkFees(): Promise<MbpkFeeRecord[]> {
  const path = 'mbpk_fees';
  try {
    const q = query(
      collection(db, path),
      where('schoolCode', '==', SCHOOL_CODE),
      limit(200)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<MbpkFeeRecord, 'id'>) }))
      .sort((a, b) => {
        const cls = a.kelas.localeCompare(b.kelas, 'ms');
        return cls !== 0 ? cls : a.nama.localeCompare(b.nama, 'ms');
      });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function seedMbpkFeesFromPdf(rows: YuranSeedRow[]): Promise<number> {
  const uid = requireUid();
  const path = 'mbpk_fees';
  try {
    const chunkSize = 40;
    let count = 0;
    for (let i = 0; i < rows.length; i += chunkSize) {
      const batch = writeBatch(db);
      const slice = rows.slice(i, i + chunkSize);
      for (const row of slice) {
        const id = makeYuranSeedDocId(row.bil);
        const baki2026 = clampMoney(row.baki2026);
        const kecemerlangan2027 = clampMoney(row.kecemerlangan2027);
        const modul = clampMoney(row.modul);
        const yuranPibg = clampMoney(row.yuranPibg);
        const bajuPengakap = clampMoney(row.bajuPengakap);
        const jumlah = computeYuranJumlah({
          kecemerlangan2027,
          modul,
          yuranPibg,
          bajuPengakap,
        });
        batch.set(doc(db, 'mbpk_fees', id), {
          nama: clampStr(row.nama.toUpperCase(), MAX_LENGTHS.nama),
          kelas: row.kelas,
          baki2026,
          kecemerlangan2027,
          modul,
          yuranPibg,
          bajuPengakap,
          jumlah,
          dibayar: 0,
          baki: jumlah,
          catatan: '',
          tarikhBayarTerakhir: '',
          schoolCode: SCHOOL_CODE,
          ownerId: uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        count++;
      }
      await batch.commit();
    }
    return count;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function createMbpkFee(input: {
  nama: string;
  kelas: KelasName;
  baki2026: number;
  kecemerlangan2027: number;
  modul: number;
  yuranPibg: number;
  bajuPengakap: number;
  catatan?: string;
}): Promise<string> {
  const uid = requireUid();
  const id = safeId('yuran');
  const path = `mbpk_fees/${id}`;
  try {
    const baki2026 = clampMoney(input.baki2026);
    const kecemerlangan2027 = clampMoney(input.kecemerlangan2027);
    const modul = clampMoney(input.modul);
    const yuranPibg = clampMoney(input.yuranPibg);
    const bajuPengakap = clampMoney(input.bajuPengakap);
    const jumlah = computeYuranJumlah({
      kecemerlangan2027,
      modul,
      yuranPibg,
      bajuPengakap,
    });
    await setDoc(doc(db, 'mbpk_fees', id), {
      nama: clampStr(input.nama.toUpperCase(), MAX_LENGTHS.nama),
      kelas: input.kelas,
      baki2026,
      kecemerlangan2027,
      modul,
      yuranPibg,
      bajuPengakap,
      jumlah,
      dibayar: 0,
      baki: jumlah,
      catatan: clampStr(input.catatan, 400),
      tarikhBayarTerakhir: '',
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

export async function updateMbpkFee(
  id: string,
  input: {
    nama: string;
    kelas: KelasName;
    baki2026: number;
    kecemerlangan2027: number;
    modul: number;
    yuranPibg: number;
    bajuPengakap: number;
    catatan?: string;
    dibayar?: number;
  }
): Promise<void> {
  const path = `mbpk_fees/${id}`;
  try {
    const ref = doc(db, 'mbpk_fees', id);
    const snap = await getDoc(ref);
    const currentDibayar = snap.exists()
      ? roundRm(Number((snap.data() as MbpkFeeRecord).dibayar) || 0)
      : 0;
    const dibayar = clampMoney(input.dibayar ?? currentDibayar, 0, 50000);
    const baki2026 = clampMoney(input.baki2026);
    const kecemerlangan2027 = clampMoney(input.kecemerlangan2027);
    const modul = clampMoney(input.modul);
    const yuranPibg = clampMoney(input.yuranPibg);
    const bajuPengakap = clampMoney(input.bajuPengakap);
    const jumlah = computeYuranJumlah({
      kecemerlangan2027,
      modul,
      yuranPibg,
      bajuPengakap,
    });
    const baki = roundRm(jumlah - dibayar);

    await updateDoc(ref, {
      nama: clampStr(input.nama.toUpperCase(), MAX_LENGTHS.nama),
      kelas: input.kelas,
      baki2026,
      kecemerlangan2027,
      modul,
      yuranPibg,
      bajuPengakap,
      jumlah,
      dibayar,
      baki,
      catatan: clampStr(input.catatan, 400),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteMbpkFee(id: string): Promise<void> {
  const path = `mbpk_fees/${id}`;
  try {
    const feeRef = doc(db, 'mbpk_fees', id);
    const feeSnap = await getDoc(feeRef);
    const targetNameNorm = feeSnap.exists()
      ? normalizeStudentName(String((feeSnap.data() as Partial<MbpkFeeRecord>).nama || ''))
      : '';

    const payments = await fetchFeePayments(id);
    const deletedPaymentIds = new Set<string>(payments.map((p) => p.id));
    if (payments.length > 0) {
      const batch = writeBatch(db);
      for (const p of payments) {
        batch.delete(doc(db, 'mbpk_fees', id, 'payments', p.id));
      }
      await batch.commit();
    }

    // Remove cashbook entries linked to this fee record or its payments
    try {
      const cbSnap = await getDocs(
        query(
          collection(db, 'cashbook_entries'),
          where('schoolCode', '==', SCHOOL_CODE),
          limit(400)
        )
      );
      for (const d of cbSnap.docs) {
        const entry = d.data() as Partial<CashbookEntryRecord>;
        const matchesFee = entry.feeId === id;
        const matchesPayment = Boolean(entry.paymentId && deletedPaymentIds.has(entry.paymentId));
        const matchesName =
          targetNameNorm.length >= 2 &&
          entry.sumber === 'yuran_bayaran' &&
          Boolean(entry.studentName && normalizeStudentName(entry.studentName) === targetNameNorm);
        if (matchesFee || matchesPayment || matchesName) {
          await deleteDoc(d.ref);
        }
      }
    } catch {
      // Non-blocking: proceed to delete the parent fee document
    }

    if (feeSnap.exists()) {
      await deleteDoc(feeRef);
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function fetchFeePayments(feeId: string): Promise<FeePaymentRecord[]> {
  const path = `mbpk_fees/${feeId}/payments`;
  try {
    const q = query(
      collection(db, 'mbpk_fees', feeId, 'payments'),
      where('schoolCode', '==', SCHOOL_CODE),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<FeePaymentRecord, 'id'>) }))
      .sort((a, b) => b.tarikh.localeCompare(a.tarikh));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function recordFeePayment(
  feeId: string,
  input: {
    tarikh: string;
    amaun: number;
    kaedah: PaymentMethod;
    noResit?: string;
    catatan?: string;
    isBayaranPenuh?: boolean;
    items?: PaymentItemAllocation[];
  }
): Promise<string> {
  const uid = requireUid();
  const paymentId = safeId('pay');
  const path = `mbpk_fees/${feeId}/payments/${paymentId}`;
  try {
    const parentRef = doc(db, 'mbpk_fees', feeId);
    const parentSnap = await getDoc(parentRef);
    if (!parentSnap.exists()) {
      throw new Error('Rekod yuran murid tidak dijumpai di pangkalan data.');
    }
    const parentData = parentSnap.data() as Omit<MbpkFeeRecord, 'id'>;
    const jumlah = computeYuranJumlah(parentData);
    const cleanItems: PaymentItemAllocation[] = Array.isArray(input.items)
      ? input.items
          .map((item) => ({
            key: item.key,
            label: clampStr(item.label, 80),
            amaun: clampMoney(item.amaun, 0, 50000),
            tarikh: (item.tarikh || input.tarikh).trim(),
          }))
          .filter((item) => item.amaun >= 0.01)
          .slice(0, 10)
      : [];
    const amaun = clampMoney(input.amaun, 0.01, 50000);
    const direkodOleh = clampStr(
      auth.currentUser?.displayName || auth.currentUser?.email || 'Admin',
      MAX_LENGTHS.nama
    );

    const paymentPayload: Record<string, unknown> = {
      feeId,
      tarikh: input.tarikh.trim(),
      amaun,
      kaedah: input.kaedah,
      noResit: clampStr(input.noResit, 60),
      catatan: clampStr(input.catatan, 300),
      isBayaranPenuh: Boolean(input.isBayaranPenuh),
      direkodOleh,
      schoolCode: SCHOOL_CODE,
      ownerId: uid,
      createdAt: serverTimestamp(),
    };
    if (cleanItems.length > 0) {
      paymentPayload.items = cleanItems;
    }

    await setDoc(doc(db, 'mbpk_fees', feeId, 'payments', paymentId), paymentPayload);

    // Buku Tunai Digital hanya merekod bayaran masuk Kecemerlangan 2027 sahaja
    // (Modul, Yuran PIBG & Baju Pengakap tidak dimasukkan ke Buku Tunai)
    const kecemItem = cleanItems.find(
      (i) => i.key === 'kecemerlangan2027' && i.amaun >= 0.01
    );
    if (kecemItem) {
      const kecemNoteParts = [
        input.isBayaranPenuh ? 'Bayaran Penuh' : 'Bayaran Ansuran',
        input.kaedah,
        input.catatan || '',
      ].filter(Boolean);
      const cbEntryId = `cb_${paymentId}`;
      await setDoc(doc(db, 'cashbook_entries', cbEntryId), {
        kelas: parentData.kelas,
        tarikh: (kecemItem.tarikh || input.tarikh).trim(),
        jenis: 'masuk',
        amaun: clampMoney(kecemItem.amaun, 0.01, 50000),
        butiran: clampStr(`Bayaran Kecemerlangan 2027 — ${parentData.nama}`, 200),
        noRujukan: clampStr(input.noResit, 60),
        sumber: 'yuran_bayaran',
        kategori: 'Kecemerlangan 2027',
        programId: '',
        programNama: '',
        studentName: clampStr(parentData.nama, MAX_LENGTHS.nama),
        feeId,
        paymentId,
        catatan: clampStr(kecemNoteParts.join(' · '), 300),
        direkodOleh,
        schoolCode: SCHOOL_CODE,
        ownerId: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    const allPayments = await fetchFeePayments(feeId);
    const totalDibayar = roundRm(
      allPayments.reduce((acc, p) => acc + (Number(p.amaun) || 0), 0)
    );
    const tarikhBayarTerakhir = allPayments[0]?.tarikh || input.tarikh.trim();
    const baki = roundRm(jumlah - totalDibayar);

    await updateDoc(parentRef, {
      jumlah,
      dibayar: totalDibayar,
      baki,
      tarikhBayarTerakhir,
      updatedAt: serverTimestamp(),
    });

    return paymentId;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function deleteFeePayment(feeId: string, paymentId: string): Promise<void> {
  const path = `mbpk_fees/${feeId}/payments/${paymentId}`;
  try {
    await deleteDoc(doc(db, 'mbpk_fees', feeId, 'payments', paymentId));

    // Also remove the auto-mirrored cashbook entry if it exists
    try {
      await deleteDoc(doc(db, 'cashbook_entries', `cb_${paymentId}`));
    } catch {
      // Ignore if legacy payment had no mirrored cashbook entry
    }

    const parentRef = doc(db, 'mbpk_fees', feeId);
    const parentSnap = await getDoc(parentRef);
    if (!parentSnap.exists()) return;

    const parentData = parentSnap.data() as Omit<MbpkFeeRecord, 'id'>;
    const jumlah = computeYuranJumlah(parentData);
    const remainingPayments = await fetchFeePayments(feeId);
    const totalDibayar = roundRm(
      remainingPayments.reduce((acc, p) => acc + (Number(p.amaun) || 0), 0)
    );
    const tarikhBayarTerakhir = remainingPayments[0]?.tarikh || '';
    const baki = roundRm(jumlah - totalDibayar);

    await updateDoc(parentRef, {
      jumlah,
      dibayar: totalDibayar,
      baki,
      tarikhBayarTerakhir,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// ---------- Buku Tunai Murid (Cashbook per Kelas) ----------
export async function fetchCashbookEntries(): Promise<CashbookEntryRecord[]> {
  const path = 'cashbook_entries';
  try {
    const q = query(
      collection(db, path),
      where('schoolCode', '==', SCHOOL_CODE),
      limit(500)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<CashbookEntryRecord, 'id'>) }))
      .sort((a, b) => {
        const dt = a.tarikh.localeCompare(b.tarikh);
        if (dt !== 0) return dt;
        return a.id.localeCompare(b.id);
      });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function createCashbookEntry(input: {
  kelas: KelasName;
  tarikh: string;
  jenis: CashbookEntryType;
  amaun: number;
  butiran: string;
  noRujukan?: string;
  sumber: CashbookSource;
  kategori?: string;
  programId?: string;
  programNama?: string;
  studentName?: string;
  feeId?: string;
  catatan?: string;
}): Promise<string> {
  const uid = requireUid();
  const id = safeId('cb');
  const path = `cashbook_entries/${id}`;
  try {
    const amaun = clampMoney(input.amaun, 0.01, 50000);
    const direkodOleh = clampStr(
      auth.currentUser?.displayName || auth.currentUser?.email || 'Admin',
      MAX_LENGTHS.nama
    );
    await setDoc(doc(db, 'cashbook_entries', id), {
      kelas: input.kelas,
      tarikh: input.tarikh.trim(),
      jenis: input.jenis,
      amaun,
      butiran: clampStr(input.butiran, 200),
      noRujukan: clampStr(input.noRujukan, 60),
      sumber: input.sumber,
      kategori: clampStr(input.kategori, 60),
      programId: clampStr(input.programId, MAX_LENGTHS.id),
      programNama: clampStr(input.programNama, MAX_LENGTHS.nama),
      studentName: clampStr(input.studentName, MAX_LENGTHS.nama),
      feeId: clampStr(input.feeId, MAX_LENGTHS.id),
      paymentId: '',
      catatan: clampStr(input.catatan, 300),
      direkodOleh,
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

export async function createProgramCashOutEntries(input: {
  programId: string;
  programNama: string;
  tarikh: string;
  butiran: string;
  noRujukan?: string;
  catatan?: string;
  allocations: { kelas: KelasName; amaun: number; feeId?: string; studentName?: string }[];
}): Promise<number> {
  const uid = requireUid();
  const path = 'cashbook_entries';
  try {
    const validAlloc = input.allocations
      .map((a) => ({
        kelas: a.kelas,
        amaun: clampMoney(a.amaun, 0, 50000),
        feeId: a.feeId || '',
        studentName: a.studentName || '',
      }))
      .filter((a) => a.amaun >= 0.01 && KELAS_LIST.includes(a.kelas));
    if (validAlloc.length === 0) {
      throw new Error('Tiada amaun pengeluaran yang sah dipilih.');
    }

    const direkodOleh = clampStr(
      auth.currentUser?.displayName || auth.currentUser?.email || 'Admin',
      MAX_LENGTHS.nama
    );
    const batch = writeBatch(db);
    validAlloc.forEach((alloc, idx) => {
      const id = safeId(`cbprog_${idx}`);
      const butiranLabel = alloc.studentName
        ? `${input.butiran || input.programNama} — ${alloc.studentName}`
        : input.butiran || input.programNama;
      batch.set(doc(db, 'cashbook_entries', id), {
        kelas: alloc.kelas,
        tarikh: input.tarikh.trim(),
        jenis: 'keluar',
        amaun: alloc.amaun,
        butiran: clampStr(butiranLabel, 200),
        noRujukan: clampStr(input.noRujukan, 60),
        sumber: 'program',
        kategori: 'Pengeluaran Program',
        programId: clampStr(input.programId, MAX_LENGTHS.id),
        programNama: clampStr(input.programNama, MAX_LENGTHS.nama),
        studentName: clampStr(alloc.studentName, MAX_LENGTHS.nama),
        feeId: clampStr(alloc.feeId, MAX_LENGTHS.id),
        paymentId: '',
        catatan: clampStr(input.catatan, 300),
        direkodOleh,
        schoolCode: SCHOOL_CODE,
        ownerId: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });
    await batch.commit();
    return validAlloc.length;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function deleteCashbookEntry(id: string): Promise<void> {
  const path = `cashbook_entries/${id}`;
  try {
    await deleteDoc(doc(db, 'cashbook_entries', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// ---------- Program & Aktiviti (Linked to Cashbook) ----------
export async function fetchYuranPrograms(): Promise<YuranProgramRecord[]> {
  const path = 'yuran_programs';
  try {
    const q = query(
      collection(db, path),
      where('schoolCode', '==', SCHOOL_CODE),
      limit(150)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<YuranProgramRecord, 'id'>) }))
      .sort((a, b) => b.tarikhMula.localeCompare(a.tarikhMula));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function createYuranProgram(input: {
  nama: string;
  tarikhMula: string;
  tarikhTamat?: string;
  kelasTerlibat: KelasName[];
  bajet: number;
  status: ProgramStatus;
  penyelaras?: string;
  catatan?: string;
}): Promise<string> {
  const uid = requireUid();
  const id = safeId('prog');
  const path = `yuran_programs/${id}`;
  try {
    const cleanKelas = Array.from(new Set(input.kelasTerlibat)).filter((k) =>
      KELAS_LIST.includes(k)
    );
    await setDoc(doc(db, 'yuran_programs', id), {
      nama: clampStr(input.nama, MAX_LENGTHS.nama),
      tarikhMula: input.tarikhMula.trim(),
      tarikhTamat: (input.tarikhTamat || '').trim(),
      kelasTerlibat: cleanKelas.length > 0 ? cleanKelas : [...KELAS_LIST],
      bajet: clampMoney(input.bajet, 0, 50000),
      status: input.status,
      penyelaras: clampStr(input.penyelaras, 120),
      catatan: clampStr(input.catatan, 400),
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

export async function updateYuranProgram(
  id: string,
  input: {
    nama: string;
    tarikhMula: string;
    tarikhTamat?: string;
    kelasTerlibat: KelasName[];
    bajet: number;
    status: ProgramStatus;
    penyelaras?: string;
    catatan?: string;
  }
): Promise<void> {
  const path = `yuran_programs/${id}`;
  try {
    const cleanKelas = Array.from(new Set(input.kelasTerlibat)).filter((k) =>
      KELAS_LIST.includes(k)
    );
    await updateDoc(doc(db, 'yuran_programs', id), {
      nama: clampStr(input.nama, MAX_LENGTHS.nama),
      tarikhMula: input.tarikhMula.trim(),
      tarikhTamat: (input.tarikhTamat || '').trim(),
      kelasTerlibat: cleanKelas.length > 0 ? cleanKelas : [...KELAS_LIST],
      bajet: clampMoney(input.bajet, 0, 50000),
      status: input.status,
      penyelaras: clampStr(input.penyelaras, 120),
      catatan: clampStr(input.catatan, 400),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteYuranProgram(id: string): Promise<void> {
  const path = `yuran_programs/${id}`;
  try {
    await deleteDoc(doc(db, 'yuran_programs', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// ---------- Maklumat Yuran (Editable Official Rates & Info) ----------
export async function fetchYuranInfo(): Promise<YuranInfoRecord | null> {
  const path = 'yuran_info/main';
  try {
    const snap = await getDoc(doc(db, 'yuran_info', 'main'));
    if (!snap.exists()) return null;
    return snap.data() as YuranInfoRecord;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function saveYuranInfo(input: {
  sesi: string;
  kadarKecemerlangan: number;
  kadarModul: number;
  kadarPibg: number;
  kadarBajuPengakap: number;
  tarikhAkhirBayaran?: string;
  penyelarasYuran?: string;
  maklumatAkaun?: string;
  kaedahBayaranNota?: string;
  notaBaki2026?: string;
  rows?: YuranInfoTableRow[];
}): Promise<void> {
  const uid = requireUid();
  const path = 'yuran_info/main';
  try {
    const ref = doc(db, 'yuran_info', 'main');
    const snap = await getDoc(ref);
    const cleanRows: YuranInfoTableRow[] = Array.isArray(input.rows)
      ? input.rows.slice(0, 50).map((r, idx) => ({
          id: clampStr(r.id || `row_${idx + 1}`, 60),
          perkara: clampStr(r.perkara, 160),
          muridBaharu: clampStr(r.muridBaharu, 80),
          muridLama: clampStr(r.muridLama, 80),
          catatan: clampStr(r.catatan, 240),
        }))
      : [];
    const common = {
      sesi: clampStr(input.sesi, 40),
      kadarKecemerlangan: clampMoney(input.kadarKecemerlangan, 0, 10000),
      kadarModul: clampMoney(input.kadarModul, 0, 10000),
      kadarPibg: clampMoney(input.kadarPibg, 0, 10000),
      kadarBajuPengakap: clampMoney(input.kadarBajuPengakap, 0, 10000),
      tarikhAkhirBayaran: clampStr(input.tarikhAkhirBayaran, 100),
      penyelarasYuran: clampStr(input.penyelarasYuran, MAX_LENGTHS.nama),
      maklumatAkaun: clampStr(input.maklumatAkaun, 400),
      kaedahBayaranNota: clampStr(input.kaedahBayaranNota, 500),
      notaBaki2026: clampStr(input.notaBaki2026, 500),
      rows: cleanRows,
      updatedAt: serverTimestamp(),
    };
    if (snap.exists()) {
      await updateDoc(ref, common);
    } else {
      await setDoc(ref, {
        ...common,
        schoolCode: SCHOOL_CODE,
        ownerId: uid,
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

function clampStatInt(val: unknown): number {
  const n = Math.round(Number(val));
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(5000, n));
}

export function createEmptyAnnualStatEntry(): AnnualStatYearEntry {
  return {
    kemasukan: 0,
    daftarMasuk: 0,
    tamatSekolah: 0,
    lelaki: 0,
    perempuan: 0,
    guruLelaki: 0,
    guruPerempuan: 0,
    ppm: 0,
    tamatPasm: 0,
  };
}

export async function fetchAnnualStats(): Promise<AnnualStatsRecord | null> {
  const path = 'annual_stats/main';
  try {
    const snap = await getDoc(doc(db, 'annual_stats', 'main'));
    if (!snap.exists()) return null;
    return snap.data() as AnnualStatsRecord;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function saveAnnualStats(
  years: Record<string, AnnualStatYearEntry>
): Promise<AnnualStatsRecord> {
  const uid = requireUid();
  const path = 'annual_stats/main';
  try {
    const ref = doc(db, 'annual_stats', 'main');
    const snap = await getDoc(ref);
    const cleanYears: Record<string, AnnualStatYearEntry> = {};
    for (const yr of ANNUAL_STAT_YEARS) {
      const key = String(yr);
      const src = years[key] || createEmptyAnnualStatEntry();
      cleanYears[key] = {
        kemasukan: clampStatInt(src.kemasukan),
        daftarMasuk: clampStatInt(src.daftarMasuk),
        tamatSekolah: clampStatInt(src.tamatSekolah),
        lelaki: clampStatInt(src.lelaki),
        perempuan: clampStatInt(src.perempuan),
        guruLelaki: clampStatInt(src.guruLelaki),
        guruPerempuan: clampStatInt(src.guruPerempuan),
        ppm: clampStatInt(src.ppm),
        tamatPasm: clampStatInt(src.tamatPasm),
      };
    }

    if (snap.exists()) {
      await updateDoc(ref, {
        years: cleanYears,
        updatedAt: serverTimestamp(),
      });
      const existingOwner = (snap.data() as Partial<AnnualStatsRecord>).ownerId || uid;
      return {
        years: cleanYears,
        schoolCode: SCHOOL_CODE,
        ownerId: existingOwner,
      };
    }

    await setDoc(ref, {
      years: cleanYears,
      schoolCode: SCHOOL_CODE,
      ownerId: uid,
      updatedAt: serverTimestamp(),
    });
    return {
      years: cleanYears,
      schoolCode: SCHOOL_CODE,
      ownerId: uid,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

// ---------- Jadual Guru & PPM Bertugas (M1 – M44) ----------
function formatFullSlashDate(iso: string): string {
  if (!iso || !iso.includes('-')) return iso;
  const [y, m, d] = iso.split('-');
  return `${d.padStart(2, '0')}/${m.padStart(2, '0')}/${y}`;
}

export function buildDefaultDutyScheduleRows(totalWeeks = 44): DutyScheduleRow[] {
  const rows: DutyScheduleRow[] = [];
  for (let m = 1; m <= totalWeeks; m++) {
    const kpm = getKpm2027WeekByNumber(m);
    const defaultTarikh = kpm
      ? `${formatFullSlashDate(kpm.weekStartDate)} -\n${formatFullSlashDate(kpm.weekEndDate)}`
      : '';
    if (kpm?.isFullHolidayWeek) {
      rows.push({
        minggu: m,
        tarikh: defaultTarikh,
        guru1: '',
        guru2: '',
        ppm1: '',
        ppm2: '',
        ppm3: '',
      });
      continue;
    }
    const seed = DUTY_SCHEDULE_SEED_KPM_2027[m];
    rows.push({
      minggu: m,
      tarikh: defaultTarikh || (seed ? seed.tarikh : ''),
      guru1: seed ? seed.guru1 : '',
      guru2: seed ? seed.guru2 : '',
      ppm1: seed ? seed.ppm1 : '',
      ppm2: seed ? seed.ppm2 : '',
      ppm3: seed ? seed.ppm3 : '',
    });
  }
  return rows;
}

export async function fetchDutySchedule(): Promise<DutyScheduleRecord | null> {
  const path = 'duty_schedule/main';
  try {
    const snap = await getDoc(doc(db, 'duty_schedule', 'main'));
    if (!snap.exists()) return null;
    return snap.data() as DutyScheduleRecord;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function saveDutySchedule(rows: DutyScheduleRow[]): Promise<DutyScheduleRecord> {
  const uid = requireUid();
  const path = 'duty_schedule/main';
  try {
    const ref = doc(db, 'duty_schedule', 'main');
    const snap = await getDoc(ref);
    const cleanRows: DutyScheduleRow[] = rows.slice(0, 53).map((r, idx) => ({
      minggu: Math.max(1, Math.min(53, Math.round(Number(r.minggu) || idx + 1))),
      tarikh: clampStr(r.tarikh, 60),
      guru1: clampStr(r.guru1, 120),
      guru2: clampStr(r.guru2, 120),
      ppm1: clampStr(r.ppm1, 120),
      ppm2: clampStr(r.ppm2, 120),
      ppm3: clampStr(r.ppm3, 120),
    }));

    if (snap.exists()) {
      await updateDoc(ref, {
        rows: cleanRows,
        updatedAt: serverTimestamp(),
      });
      const existingOwner = (snap.data() as Partial<DutyScheduleRecord>).ownerId || uid;
      return {
        rows: cleanRows,
        schoolCode: SCHOOL_CODE,
        ownerId: existingOwner,
      };
    }

    await setDoc(ref, {
      rows: cleanRows,
      schoolCode: SCHOOL_CODE,
      ownerId: uid,
      updatedAt: serverTimestamp(),
    });
    return {
      rows: cleanRows,
      schoolCode: SCHOOL_CODE,
      ownerId: uid,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export function buildDefaultPerdanaDutyScheduleRows(totalWeeks = 44): DutyScheduleRow[] {
  const rows: DutyScheduleRow[] = [];
  for (let m = 1; m <= totalWeeks; m++) {
    const kpm = getKpm2027WeekByNumber(m);
    const defaultTarikh = kpm
      ? `${formatFullSlashDate(kpm.weekStartDate)} -\n${formatFullSlashDate(kpm.weekEndDate)}`
      : '';
    const seed = PERDANA_DUTY_SCHEDULE_SEED_2027[m];
    rows.push({
      minggu: m,
      tarikh: defaultTarikh,
      guru1: seed?.[0] || '', // Guru Bertugas Perdana 1
      guru2: seed?.[1] || '', // Guru Bertugas Perdana 2
      ppm1: seed?.[2] || '', // Guru Bertugas Perdana 3
      ppm2: seed?.[3] || '', // Guru Bertugas Perdana 4
      ppm3: '',
    });
  }
  return rows;
}

export async function fetchPerdanaDutySchedule(): Promise<DutyScheduleRecord | null> {
  const path = 'duty_schedule/perdana';
  try {
    const snap = await getDoc(doc(db, 'duty_schedule', 'perdana'));
    if (!snap.exists()) return null;
    return snap.data() as DutyScheduleRecord;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function savePerdanaDutySchedule(rows: DutyScheduleRow[]): Promise<DutyScheduleRecord> {
  const uid = requireUid();
  const path = 'duty_schedule/perdana';
  try {
    const ref = doc(db, 'duty_schedule', 'perdana');
    const snap = await getDoc(ref);
    const cleanRows: DutyScheduleRow[] = rows.slice(0, 53).map((r, idx) => ({
      minggu: Math.max(1, Math.min(53, Math.round(Number(r.minggu) || idx + 1))),
      tarikh: clampStr(r.tarikh, 60),
      guru1: clampStr(r.guru1, 140),
      guru2: clampStr(r.guru2, 140),
      ppm1: clampStr(r.ppm1, 140),
      ppm2: clampStr(r.ppm2, 140),
      ppm3: '',
    }));

    if (snap.exists()) {
      await updateDoc(ref, {
        rows: cleanRows,
        updatedAt: serverTimestamp(),
      });
      const existingOwner = (snap.data() as Partial<DutyScheduleRecord>).ownerId || uid;
      return {
        rows: cleanRows,
        schoolCode: SCHOOL_CODE,
        ownerId: existingOwner,
      };
    }

    await setDoc(ref, {
      rows: cleanRows,
      schoolCode: SCHOOL_CODE,
      ownerId: uid,
      updatedAt: serverTimestamp(),
    });
    return {
      rows: cleanRows,
      schoolCode: SCHOOL_CODE,
      ownerId: uid,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export function buildDefaultDutyTaskRows(): DutyScheduleRow[] {
  return [1, 2, 3, 4].map((num) => ({
    minggu: num,
    tarikh: '', // Tajuk / kawasan pilihan bagi Tugas Guru N
    guru1: '',  // Senarai tugas (satu baris bagi setiap item)
    guru2: '',
    ppm1: '',
    ppm2: '',
    ppm3: '',
  }));
}

export async function fetchDutyTaskGuides(): Promise<DutyScheduleRecord | null> {
  const path = 'duty_schedule/tasks';
  try {
    const snap = await getDoc(doc(db, 'duty_schedule', 'tasks'));
    if (!snap.exists()) return null;
    return snap.data() as DutyScheduleRecord;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function saveDutyTaskGuides(rows: DutyScheduleRow[]): Promise<DutyScheduleRecord> {
  const uid = requireUid();
  const path = 'duty_schedule/tasks';
  try {
    const ref = doc(db, 'duty_schedule', 'tasks');
    const snap = await getDoc(ref);
    const cleanRows: DutyScheduleRow[] = [1, 2, 3, 4].map((num) => {
      const found = rows.find((r) => Number(r.minggu) === num);
      return {
        minggu: num,
        tarikh: clampStr(found?.tarikh, 120),
        guru1: (found?.guru1 || '').replace(/\r\n/g, '\n').trim().slice(0, 4000),
        guru2: '',
        ppm1: '',
        ppm2: '',
        ppm3: '',
      };
    });

    if (snap.exists()) {
      await updateDoc(ref, {
        rows: cleanRows,
        updatedAt: serverTimestamp(),
      });
      const existingOwner = (snap.data() as Partial<DutyScheduleRecord>).ownerId || uid;
      return {
        rows: cleanRows,
        schoolCode: SCHOOL_CODE,
        ownerId: existingOwner,
      };
    }

    await setDoc(ref, {
      rows: cleanRows,
      schoolCode: SCHOOL_CODE,
      ownerId: uid,
      updatedAt: serverTimestamp(),
    });
    return {
      rows: cleanRows,
      schoolCode: SCHOOL_CODE,
      ownerId: uid,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

// ---------- Pembelian Baju (Katalog & Invois Pesanan) ----------
export async function fetchBajuCatalog(): Promise<BajuCatalogRecord | null> {
  const path = 'baju_catalog/main';
  try {
    const snap = await getDoc(doc(db, 'baju_catalog', 'main'));
    if (!snap.exists()) return null;
    return snap.data() as BajuCatalogRecord;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function saveBajuCatalog(items: BajuCatalogItem[]): Promise<BajuCatalogRecord> {
  const uid = requireUid();
  const path = 'baju_catalog/main';
  try {
    const ref = doc(db, 'baju_catalog', 'main');
    const snap = await getDoc(ref);
    const cleanItems: BajuCatalogItem[] = items
      .slice(0, 50)
      .map((item, idx) => {
        const cleanVariants = Array.isArray(item.variants)
          ? item.variants
              .slice(0, 30)
              .map((v, vIdx) => ({
                id: clampStr(v.id || `var_${idx + 1}_${vIdx + 1}`, 60),
                saiz: clampStr(v.saiz, 60),
                harga: clampMoney(v.harga, 0, 5000),
              }))
              .filter((v) => v.saiz.length > 0)
          : [];
        const baseHarga =
          cleanVariants.length > 0
            ? cleanVariants[0].harga
            : clampMoney(item.harga, 0, 5000);
        const saizSummary =
          cleanVariants.length > 0
            ? cleanVariants.map((v) => v.saiz).join(', ')
            : clampStr(item.saiz, 120);
        const senaraiHargaSummary =
          cleanVariants.length > 0
            ? cleanVariants.map((v) => `${v.saiz}: RM ${v.harga.toFixed(2)}`).join('\n')
            : clampStr(item.senaraiHarga, 160);

        return {
          id: clampStr(item.id || `baju_${idx + 1}`, 60),
          namaBaju: clampStr(item.namaBaju, 140),
          saiz: clampStr(saizSummary, 160),
          harga: baseHarga,
          variants: cleanVariants,
          senaraiHarga: clampStr(senaraiHargaSummary, 300),
          catatan: clampStr(item.catatan, 240),
        };
      })
      .filter((item) => item.namaBaju.length > 0);

    if (snap.exists()) {
      await updateDoc(ref, {
        items: cleanItems,
        updatedAt: serverTimestamp(),
      });
      const existingOwner = (snap.data() as Partial<BajuCatalogRecord>).ownerId || uid;
      return {
        items: cleanItems,
        schoolCode: SCHOOL_CODE,
        ownerId: existingOwner,
      };
    }

    await setDoc(ref, {
      items: cleanItems,
      schoolCode: SCHOOL_CODE,
      ownerId: uid,
      updatedAt: serverTimestamp(),
    });
    return {
      items: cleanItems,
      schoolCode: SCHOOL_CODE,
      ownerId: uid,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function fetchBajuOrders(
  includePrivateContacts = false
): Promise<BajuOrderRecord[]> {
  const path = 'baju_orders';
  try {
    const q = query(
      collection(db, path),
      where('schoolCode', '==', SCHOOL_CODE),
      limit(300)
    );
    const snap = await getDocs(q);
    const baseList = snap.docs
      .map((d) => {
        const raw = d.data() as Omit<BajuOrderRecord, 'id'>;
        return {
          id: d.id,
          ...raw,
          noTelefon: includePrivateContacts ? raw.noTelefon || '' : '',
        };
      })
      .sort((a, b) => {
        const dt = b.tarikh.localeCompare(a.tarikh);
        if (dt !== 0) return dt;
        return b.noInvois.localeCompare(a.noInvois);
      });

    if (!includePrivateContacts || baseList.length === 0) {
      return baseList;
    }

    const contactResults = await Promise.allSettled(
      baseList.map((ord) => getDoc(doc(db, 'baju_orders', ord.id, 'private', 'contact')))
    );
    return baseList.map((ord, idx) => {
      const res = contactResults[idx];
      if (res.status === 'fulfilled' && res.value.exists()) {
        const data = res.value.data() as { noTelefon?: string };
        return { ...ord, noTelefon: data.noTelefon || ord.noTelefon || '' };
      }
      return ord;
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function createBajuOrder(input: {
  noInvois: string;
  tarikh: string;
  namaMurid: string;
  kelas?: string;
  namaWaris: string;
  noTelefon: string;
  items: BajuOrderItem[];
  catatan?: string;
}): Promise<BajuOrderRecord> {
  const uid = auth.currentUser?.uid || 'public';
  const id = safeId('bjord');
  const path = `baju_orders/${id}`;
  try {
    const cleanItems: BajuOrderItem[] = input.items
      .slice(0, 25)
      .map((item, idx) => {
        const kuantiti = Math.max(1, Math.min(500, Math.round(Number(item.kuantiti) || 1)));
        const harga = clampMoney(item.harga, 0, 5000);
        return {
          id: clampStr(item.id || `item_${idx + 1}`, 60),
          jenisBaju: clampStr(item.jenisBaju, 140),
          saiz: clampStr(item.saiz, 60),
          kuantiti,
          harga,
          jumlah: roundRm(kuantiti * harga),
        };
      })
      .filter((item) => item.jenisBaju.length > 0);

    if (cleanItems.length === 0) {
      throw new Error('Sila tambah sekurang-kurangnya satu jenis baju.');
    }

    const phoneClean = clampStr(input.noTelefon, MAX_LENGTHS.noTel);
    if (phoneClean.length < 6) {
      throw new Error('Sila masukkan nombor telefon yang sah.');
    }

    const jumlahBayaran = roundRm(cleanItems.reduce((sum, item) => sum + item.jumlah, 0));
    const publicPayload = {
      noInvois: clampStr(input.noInvois, 40),
      tarikh: input.tarikh.trim(),
      namaMurid: clampStr(input.namaMurid.toUpperCase(), MAX_LENGTHS.nama),
      kelas: '',
      namaWaris: clampStr(input.namaWaris, MAX_LENGTHS.nama),
      noTelefon: '',
      items: cleanItems,
      jumlahBayaran,
      catatan: clampStr(input.catatan, 400),
      status: 'Belum Bayar' as BajuOrderStatus,
      schoolCode: SCHOOL_CODE,
      ownerId: uid,
    };

    const batch = writeBatch(db);
    batch.set(doc(db, 'baju_orders', id), {
      ...publicPayload,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'baju_orders', id, 'private', 'contact'), {
      noTelefon: phoneClean,
      schoolCode: SCHOOL_CODE,
      ownerId: uid,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();

    return {
      id,
      ...publicPayload,
      noTelefon: phoneClean,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateBajuOrderStatus(
  id: string,
  status: BajuOrderStatus
): Promise<void> {
  const path = `baju_orders/${id}`;
  try {
    await updateDoc(doc(db, 'baju_orders', id), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function updateBajuOrder(
  existing: BajuOrderRecord,
  input: {
    namaMurid: string;
    kelas?: string;
    namaWaris: string;
    noTelefon: string;
    items: BajuOrderItem[];
    catatan?: string;
    status: BajuOrderStatus;
  }
): Promise<BajuOrderRecord> {
  const uid = auth.currentUser?.uid || 'public';
  const path = `baju_orders/${existing.id}`;
  try {
    const cleanItems: BajuOrderItem[] = input.items
      .slice(0, 25)
      .map((item, idx) => {
        const kuantiti = Math.max(1, Math.min(500, Math.round(Number(item.kuantiti) || 1)));
        const harga = clampMoney(item.harga, 0, 5000);
        return {
          id: clampStr(item.id || `item_${idx + 1}`, 60),
          jenisBaju: clampStr(item.jenisBaju, 140),
          saiz: clampStr(item.saiz, 60),
          kuantiti,
          harga,
          jumlah: roundRm(kuantiti * harga),
        };
      })
      .filter((item) => item.jenisBaju.length > 0);

    if (cleanItems.length === 0) {
      throw new Error('Sila tambah sekurang-kurangnya satu jenis baju.');
    }

    const phoneClean = clampStr(input.noTelefon, MAX_LENGTHS.noTel);
    if (phoneClean.length < 6) {
      throw new Error('Sila masukkan nombor telefon yang sah.');
    }

    const cleanNamaMurid = clampStr(input.namaMurid.toUpperCase(), MAX_LENGTHS.nama);
    if (cleanNamaMurid.length < 2) {
      throw new Error('Sila masukkan nama murid.');
    }

    const cleanNamaWaris = clampStr(input.namaWaris, MAX_LENGTHS.nama);
    if (cleanNamaWaris.length < 2) {
      throw new Error('Sila masukkan nama waris.');
    }

    const cleanKelas = clampStr(input.kelas ?? existing.kelas ?? '', 40);
    const cleanCatatan = clampStr(input.catatan, 400);
    const jumlahBayaran = roundRm(cleanItems.reduce((sum, item) => sum + item.jumlah, 0));

    const orderRef = doc(db, 'baju_orders', existing.id);
    const contactRef = doc(db, 'baju_orders', existing.id, 'private', 'contact');
    const contactSnap = await getDoc(contactRef);

    const batch = writeBatch(db);
    batch.update(orderRef, {
      namaMurid: cleanNamaMurid,
      kelas: cleanKelas,
      namaWaris: cleanNamaWaris,
      noTelefon: '',
      items: cleanItems,
      jumlahBayaran,
      catatan: cleanCatatan,
      status: input.status,
      updatedAt: serverTimestamp(),
    });

    if (contactSnap.exists()) {
      batch.update(contactRef, {
        noTelefon: phoneClean,
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.set(contactRef, {
        noTelefon: phoneClean,
        schoolCode: SCHOOL_CODE,
        ownerId: uid,
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();

    return {
      ...existing,
      namaMurid: cleanNamaMurid,
      kelas: cleanKelas,
      namaWaris: cleanNamaWaris,
      noTelefon: phoneClean,
      items: cleanItems,
      jumlahBayaran,
      catatan: cleanCatatan,
      status: input.status,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteBajuOrder(id: string): Promise<void> {
  const path = `baju_orders/${id}`;
  try {
    await deleteDoc(doc(db, 'baju_orders', id, 'private', 'contact')).catch(() => {
      // Ignore if legacy doc had no private contact document
    });
    await deleteDoc(doc(db, 'baju_orders', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function fetchNewStudentRegistrations(
  includePrivateContacts = false
): Promise<NewStudentRegistrationRecord[]> {
  const path = 'new_student_registrations';
  try {
    const q = query(
      collection(db, path),
      where('schoolCode', '==', SCHOOL_CODE),
      limit(400)
    );
    const snap = await getDocs(q);
    const baseList = snap.docs
      .map((d) => {
        const raw = d.data() as Omit<NewStudentRegistrationRecord, 'id'>;
        return {
          id: d.id,
          ...raw,
          noTelIbu: includePrivateContacts ? raw.noTelIbu || '' : '',
          noTelAyah: includePrivateContacts ? raw.noTelAyah || '' : '',
        };
      })
      .sort((a, b) => {
        const dt = b.tarikhDaftar.localeCompare(a.tarikhDaftar);
        if (dt !== 0) return dt;
        return a.namaMurid.localeCompare(b.namaMurid, 'ms');
      });

    if (!includePrivateContacts || baseList.length === 0) {
      return baseList;
    }

    const contactResults = await Promise.allSettled(
      baseList.map((rec) =>
        getDoc(doc(db, 'new_student_registrations', rec.id, 'private', 'contact'))
      )
    );
    return baseList.map((rec, idx) => {
      const res = contactResults[idx];
      if (res.status === 'fulfilled' && res.value.exists()) {
        const data = res.value.data() as { noTelIbu?: string; noTelAyah?: string };
        return {
          ...rec,
          noTelIbu: data.noTelIbu ?? rec.noTelIbu ?? '',
          noTelAyah: data.noTelAyah ?? rec.noTelAyah ?? '',
        };
      }
      return rec;
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export function makeRegistrationStudentId(regId: string): string {
  return `stu_reg_${regId}`;
}

export function normalizeStudentName(name: string): string {
  return (name || '').trim().toUpperCase().replace(/\s+/g, ' ');
}

export function inferGenderFromName(name: string): 'L' | 'P' {
  const upper = normalizeStudentName(name);
  if (/\b(BINTI|BT\.?|A\/P)\b/.test(upper)) {
    return 'P';
  }
  return 'L';
}

export async function createNewStudentRegistration(input: {
  tarikhDaftar: string;
  namaWaris: string;
  noTelIbu: string;
  noTelAyah: string;
  namaMurid: string;
  sekolahRendah: string;
}): Promise<NewStudentRegistrationRecord> {
  const uid = auth.currentUser?.uid || 'public';
  const id = safeId('regmb');
  const studentId = makeRegistrationStudentId(id);
  const path = `new_student_registrations/${id}`;
  try {
    const noTelIbu = clampStr(input.noTelIbu, MAX_LENGTHS.noTel);
    const noTelAyah = clampStr(input.noTelAyah, MAX_LENGTHS.noTel);
    if (noTelIbu.length < 6 && noTelAyah.length < 6) {
      throw new Error('Sila masukkan sekurang-kurangnya satu nombor telefon waris (Ibu atau Ayah).');
    }

    const namaMurid = clampStr(input.namaMurid.toUpperCase(), MAX_LENGTHS.nama);
    const publicPayload = {
      tarikhDaftar: input.tarikhDaftar.trim(),
      namaWaris: clampStr(input.namaWaris, MAX_LENGTHS.nama),
      noTelIbu: '',
      noTelAyah: '',
      namaMurid,
      sekolahRendah: clampStr(input.sekolahRendah, 160),
      schoolCode: SCHOOL_CODE,
      ownerId: uid,
    };

    const batch = writeBatch(db);
    batch.set(doc(db, 'new_student_registrations', id), {
      ...publicPayload,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'new_student_registrations', id, 'private', 'contact'), {
      noTelIbu,
      noTelAyah,
      schoolCode: SCHOOL_CODE,
      ownerId: uid,
      updatedAt: serverTimestamp(),
    });
    // Atomically enroll into Pangkalan Data Murid (Saujana 1) without exposing parent phone/IC
    batch.set(doc(db, 'students', studentId), {
      nama: namaMurid,
      kelas: 'Saujana 1' as KelasName,
      jantina: inferGenderFromName(namaMurid),
      kategoriOku: '',
      statusAktif: true,
      schoolCode: SCHOOL_CODE,
      ownerId: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();

    return {
      id,
      ...publicPayload,
      noTelIbu,
      noTelAyah,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function syncNewRegistrationsToSaujana1(
  registrations: NewStudentRegistrationRecord[],
  existingStudents: StudentRecord[]
): Promise<{ added: StudentRecord[]; students: StudentRecord[] }> {
  const uid = auth.currentUser?.uid;
  if (!uid || registrations.length === 0) {
    return { added: [], students: existingStudents };
  }

  const existingIds = new Set(existingStudents.map((s) => s.id));
  const existingNames = new Set(existingStudents.map((s) => normalizeStudentName(s.nama)));
  const pendingNames = new Set<string>();
  const toAdd: Array<{ id: string; nama: string; jantina: 'L' | 'P' }> = [];

  for (const reg of registrations) {
    const nama = clampStr(reg.namaMurid.toUpperCase(), MAX_LENGTHS.nama);
    const norm = normalizeStudentName(nama);
    const studentId = makeRegistrationStudentId(reg.id);
    if (norm.length < 2) continue;
    if (existingIds.has(studentId) || existingNames.has(norm) || pendingNames.has(norm)) {
      continue;
    }
    pendingNames.add(norm);
    toAdd.push({
      id: studentId,
      nama,
      jantina: inferGenderFromName(nama),
    });
  }

  if (toAdd.length === 0) {
    return { added: [], students: existingStudents };
  }

  const chunkSize = 400;
  for (let i = 0; i < toAdd.length; i += chunkSize) {
    const chunk = toAdd.slice(i, i + chunkSize);
    const batch = writeBatch(db);
    for (const item of chunk) {
      batch.set(doc(db, 'students', item.id), {
        nama: item.nama,
        kelas: 'Saujana 1' as KelasName,
        jantina: item.jantina,
        kategoriOku: '',
        statusAktif: true,
        schoolCode: SCHOOL_CODE,
        ownerId: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  }

  const added: StudentRecord[] = toAdd.map((item) => ({
    id: item.id,
    nama: item.nama,
    kelas: 'Saujana 1' as KelasName,
    jantina: item.jantina,
    kategoriOku: '',
    statusAktif: true,
    schoolCode: SCHOOL_CODE,
    ownerId: uid,
  }));

  const merged = [...existingStudents, ...added].sort((a, b) => {
    const cls = a.kelas.localeCompare(b.kelas, 'ms');
    return cls !== 0 ? cls : a.nama.localeCompare(b.nama, 'ms');
  });

  return { added, students: merged };
}

export async function deleteNewStudentRegistration(id: string): Promise<void> {
  const path = `new_student_registrations/${id}`;
  try {
    await deleteDoc(doc(db, 'new_student_registrations', id, 'private', 'contact')).catch(() => {
      // Ignore if legacy doc had no private contact document
    });
    await deleteDoc(doc(db, 'new_student_registrations', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// ---------- Graduated Students (Murid Tamat Persekolahan) ----------
function sanitizeReturnedItems(items: ReturnedItemCheck[]): ReturnedItemCheck[] {
  const seen = new Set<string>();
  const out: ReturnedItemCheck[] = [];
  for (let i = 0; i < items.length && out.length < 20; i++) {
    const raw = items[i];
    const label = clampStr(raw?.label, 160);
    if (!label) continue;
    let id = clampStr(raw?.id, 64).replace(/[^a-zA-Z0-9_-]/g, '');
    if (!id || seen.has(id)) {
      id = `item_${i}_${Date.now().toString(36)}`;
    }
    seen.add(id);
    out.push({
      id,
      label,
      returned: Boolean(raw?.returned),
    });
  }
  return out;
}

function sanitizeSignatureDataUrl(val: string | undefined | null): string {
  const trimmed = (val || '').trim();
  if (!trimmed) return '';
  if (!trimmed.startsWith('data:image/png;base64,')) return '';
  if (trimmed.length > 60000) return '';
  return trimmed;
}

function sanitizeIsoDateOrEmpty(val: string | undefined | null): string {
  const trimmed = (val || '').trim();
  return /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(trimmed) ? trimmed : '';
}

export async function fetchGraduatedStudents(): Promise<GraduatedStudentRecord[]> {
  const path = 'graduated_students';
  try {
    const q = query(
      collection(db, path),
      where('schoolCode', '==', SCHOOL_CODE),
      limit(300)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data() as Partial<GraduatedStudentRecord>;
        return {
          id: d.id,
          nama: data.nama || '',
          kelasTerakhir: (KELAS_LIST.includes(data.kelasTerakhir as KelasName)
            ? data.kelasTerakhir
            : 'Saujana 6') as KelasName,
          tahunTamat:
            typeof data.tahunTamat === 'number' && Number.isFinite(data.tahunTamat)
              ? Math.round(data.tahunTamat)
              : 2027,
          returnedItems: Array.isArray(data.returnedItems) ? data.returnedItems : [],
          signatureDataUrl: typeof data.signatureDataUrl === 'string' ? data.signatureDataUrl : '',
          namaWaris: typeof data.namaWaris === 'string' ? data.namaWaris : '',
          tarikhPengesahan: typeof data.tarikhPengesahan === 'string' ? data.tarikhPengesahan : '',
          catatan: typeof data.catatan === 'string' ? data.catatan : '',
          schoolCode: SCHOOL_CODE,
          ownerId: data.ownerId || '',
          createdAt: data.createdAt,
          updatedAt: data.updatedAt,
        } satisfies GraduatedStudentRecord;
      })
      .sort((a, b) => {
        if (b.tahunTamat !== a.tahunTamat) return b.tahunTamat - a.tahunTamat;
        return a.nama.localeCompare(b.nama, 'ms');
      });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export interface GraduatedStudentInput {
  nama: string;
  kelasTerakhir: KelasName;
  tahunTamat: number;
  returnedItems: ReturnedItemCheck[];
  signatureDataUrl: string;
  namaWaris: string;
  tarikhPengesahan: string;
  catatan: string;
}

export async function createGraduatedStudent(input: GraduatedStudentInput): Promise<string> {
  const uid = requireUid();
  const id = safeId('grad');
  const path = `graduated_students/${id}`;
  const nama = clampStr(input.nama.toUpperCase(), MAX_LENGTHS.nama);
  if (nama.length < 2) {
    throw new Error('Nama murid mestilah sekurang-kurangnya 2 aksara.');
  }
  const tahun = Math.max(2020, Math.min(2040, Math.round(Number(input.tahunTamat) || 2027)));
  const rawSig = (input.signatureDataUrl || '').trim();
  if (rawSig && rawSig.length > 60000) {
    throw new Error('Saiz tandatangan terlalu besar. Sila padam dan tandatangan semula.');
  }
  const payload = {
    nama,
    kelasTerakhir: KELAS_LIST.includes(input.kelasTerakhir) ? input.kelasTerakhir : 'Saujana 6',
    tahunTamat: tahun,
    returnedItems: sanitizeReturnedItems(input.returnedItems || []),
    signatureDataUrl: sanitizeSignatureDataUrl(rawSig),
    namaWaris: clampStr(input.namaWaris, 140),
    tarikhPengesahan: sanitizeIsoDateOrEmpty(input.tarikhPengesahan),
    catatan: clampStr(input.catatan, 600),
    schoolCode: SCHOOL_CODE,
    ownerId: uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  try {
    await setDoc(doc(db, 'graduated_students', id), payload);
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateGraduatedStudent(
  id: string,
  input: GraduatedStudentInput
): Promise<void> {
  const path = `graduated_students/${id}`;
  const nama = clampStr(input.nama.toUpperCase(), MAX_LENGTHS.nama);
  if (nama.length < 2) {
    throw new Error('Nama murid mestilah sekurang-kurangnya 2 aksara.');
  }
  const tahun = Math.max(2020, Math.min(2040, Math.round(Number(input.tahunTamat) || 2027)));
  const rawSig = (input.signatureDataUrl || '').trim();
  if (rawSig && rawSig.length > 60000) {
    throw new Error('Saiz tandatangan terlalu besar. Sila padam dan tandatangan semula.');
  }
  const payload = {
    nama,
    kelasTerakhir: KELAS_LIST.includes(input.kelasTerakhir) ? input.kelasTerakhir : 'Saujana 6',
    tahunTamat: tahun,
    returnedItems: sanitizeReturnedItems(input.returnedItems || []),
    signatureDataUrl: sanitizeSignatureDataUrl(rawSig),
    namaWaris: clampStr(input.namaWaris, 140),
    tarikhPengesahan: sanitizeIsoDateOrEmpty(input.tarikhPengesahan),
    catatan: clampStr(input.catatan, 600),
    updatedAt: serverTimestamp(),
  };
  try {
    await updateDoc(doc(db, 'graduated_students', id), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteGraduatedStudent(id: string): Promise<void> {
  const path = `graduated_students/${id}`;
  try {
    await deleteDoc(doc(db, 'graduated_students', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}
