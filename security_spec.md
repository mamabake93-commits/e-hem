# Security Specification — Sistem HEM PPKI SMK Dato' Wan Mohd Saman

## 1. Data Invariants
1. **Master Source of Truth**: Only verified admin (`mamabake93@gmail.com` or UID in `/admins/{uid}`) or active authorized staff in `/school_members/{uid}` (`active == true`) can read/write school records belonging to `schoolCode == 'PPKI_SMKDWMS'`.
2. **PII Isolation**: Sensitive student fields (`noKp`, `noOku`, `namaWaris`, `noTelWaris`, `catatanKesihatan`) live exclusively in `/students/{studentId}/private/info`, never in the roster document `/students/{studentId}`.
3. **Terminal State Locking**: A `duty_reports/{reportId}` document marked `status == 'disahkan'` cannot be modified by non-admin staff. Only `isAdmin()` can correct or revert a verified report.
4. **Immutable Ownership & Timestamps**: `ownerId`, `createdAt`, and `schoolCode` are immutable after document creation. `createdAt == request.time` on create and `updatedAt == request.time` on update.
5. **Strict Key & Size Bounds**: Every write validates keys with `hasAll` + `hasOnly` (on create) and `affectedKeys().hasOnly(...)` (on update), validates every string with `.size() <= MAX`, validates document IDs with `isValidId()`, and restricts arrays/maps (`dayDates.size() == 5`, `entries.size() <= 80`).
6. **Zero Trust List Queries**: Every `allow list` verifies `isAuthorizedStaff()` AND `resource.data.schoolCode == 'PPKI_SMKDWMS'`.

## 2. The "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. **Unauthenticated Student Create**: Missing `request.auth` creating `/students/stu_1`.
2. **Unverified Email Spoof**: Auth email matches `mamabake93@gmail.com` but `email_verified: false`.
3. **Shadow Field Injection on Student**: Adding `"isAdmin": true` to `/students/stu_1`.
4. **Owner Spoofing**: Creating `/students/stu_2` with `ownerId: "other-uid-999"`.
5. **ID Poisoning**: Creating `/students/bad$id%20with%20spaces` or ID > 128 chars.
6. **Invalid Class Enum**: Creating `/students/stu_3` with `kelas: "Saujana 99"`.
7. **Oversized String Attack**: Updating `/duty_reports/rpt_2026-12-20` with `ulasanDisiplin` of 5000 chars (> 1500).
8. **Fake Client Timestamp**: Creating `/duty_reports/rpt_2026-12-21` with `createdAt` set to past client date instead of `request.time`.
9. **Terminal Report Tampering**: Non-admin staff modifying `ulasanDisiplin` on a report with `status: "disahkan"`.
10. **Role Self-Elevation**: Non-admin user creating `/school_members/{ownUid}` with `role: "admin"` and `active: true`.
11. **Unbounded Attendance Array**: Creating `/weekly_attendance/2026-12-20_saujana-1` with `dayDates` containing 20 items (!= 5).
12. **PII Leak Attempt**: Signed-in non-member reading `/students/stu_1/private/info`.
