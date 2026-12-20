/**
 * Security rules verification checklist for HEM PPKI SMK Dato' Wan Mohd Saman.
 * Run with @firebase/rules-unit-testing against the Firestore emulator when available.
 */

export const DIRTY_DOZEN_EXPECTATIONS = [
  { id: 1, name: 'Unauthenticated student create', expected: 'PERMISSION_DENIED' },
  { id: 2, name: 'Unverified admin email spoof', expected: 'PERMISSION_DENIED' },
  { id: 3, name: 'Shadow field injection on student', expected: 'PERMISSION_DENIED' },
  { id: 4, name: 'Owner UID spoofing on create', expected: 'PERMISSION_DENIED' },
  { id: 5, name: 'Document ID poisoning', expected: 'PERMISSION_DENIED' },
  { id: 6, name: 'Invalid class name enum', expected: 'PERMISSION_DENIED' },
  { id: 7, name: 'Oversized duty report string', expected: 'PERMISSION_DENIED' },
  { id: 8, name: 'Forged client timestamp', expected: 'PERMISSION_DENIED' },
  { id: 9, name: 'Non-admin modifying verified report', expected: 'PERMISSION_DENIED' },
  { id: 10, name: 'Self-assigning admin role in school_members', expected: 'PERMISSION_DENIED' },
  { id: 11, name: 'Invalid dayDates length in weekly_attendance', expected: 'PERMISSION_DENIED' },
  { id: 12, name: 'Unauthorized read of student private PII doc', expected: 'PERMISSION_DENIED' },
] as const;
