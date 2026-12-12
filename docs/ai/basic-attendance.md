# Basic attendance

Implementation date: 2026-09-11. Deployment is not implied by source presence.

`services/attendance.service.ts` owns attendance reads and commands. Thin,
authenticated branch routes serve the Attendance page and the Students row's
Attendance & QR drawer. Existing Renewals/Collections remain independent.

## Storage and transactions

Migration `20260911120000_basic_attendance` creates AttendanceMark,
AttendanceVisit, AttendanceCredential and AttendanceCommand. All start empty.
Student links are composite with branchId. Marks have unique branch/student/date
identity; a partial index enforces one nonvoid open visit per branch/student.
Visit timestamps are stored as UTC instants and dates as SQL DATE. An existing
visit retains the organization timezone that established its date. Invalid or
missing configured timezone falls back to Asia/Kolkata, for attendance only.

AuditLog reuses its existing actor/branch/details storage with optional paymentId
and a new optional composite student target. A check requires exactly the right
target for attendance versus existing payment actions. Attendance audit rows and
command receipts are immutable. Original visit/mark values, actor, reason and
timestamp survive corrections. This is not an event framework or backfill.

Every command authorizes, takes a branch/request advisory lock, binds the key to
normalized input and actor, locks selected students in sorted order, then
rechecks authorization/state. A serializable transaction commits attendance,
audit and retry result together, with bounded serialization retries. Mark and
visit versions reject stale edits. Reusing a key with changed input/actor fails.
Ordinary repeat check-ins return the existing open visit; an old checkout retry
returns its saved result and never targets a newer visit.

## Meaning and permissions

Daily Present means an explicit Present mark or a nonvoid visit; Absent is
explicit. Otherwise the day is Not marked. Manual Present does not imply an
open visit. A visit remains attributed to its local start date even overnight.
Checkout records the current instant; correcting a missed departure requires an
explicit past timestamp. No absence, midnight checkout or departure is invented.

Reads and normal marks/check-in/out require students. Mark changes/clears,
historical marks, visit corrections and voids additionally require manage_branch
and a reason. All writes require the existing branch writability checks.
Inactive students cannot start visits; existing visits can be closed and history
remains visible. No payment entitlement or advanced analytics is required.
Current seat/shift context requires seat_allocation. Responses exclude finances.

Valid visits conflict with Absent and clearing attendance. First correct/void the
visit or have a manager correct the Absent mark, with a reason, then perform the
intended action. Voiding a visit does not erase an independent manual Present.
Future/before-joining dates, impossible times, overlapping valid visits and stale
corrections are rejected. Adjacent visits may meet at the same instant.

Today's roster contains all active students joined by now plus recorded daily
facts (including subsequently inactive students). Each student appears once,
including unseated and MultiShift students. Historical dates contain recorded
facts only, including explicit clears/void evidence. Historical unmarked counts
and attendance percentages are not reconstructed. All dates use current
allocations only as labeled context. Daily counts follow the search, shift and
list filters, independent of status filter; the open count covers the branch.

Pages are at most 50 students or visits; ranges at most 93 days; bulk commands
at most 50 distinct selected students. The service admits at most 100 new visits
per student/date. History shows 50 audit changes per page independently of the
attendance date range. Selected-page actions never mean the whole branch.

## Exercise the feature

1. Open branch **Attendance**. Today is selected using the organization timezone.
   Search, filter, or select specific students. Mark Present/Absent and confirm
   the exact selected count and optional note. Inspect the server-confirmed
   counts. Manual Present has no invented times.
2. Check in, then check out. A later check-in starts another visit. **Open visits**
   retains overnight visits labeled **Since previous day**, including inactive
   students. Use history corrections to close a missed departure explicitly.
3. Open **History & QR**, or **Students → row menu → Attendance & QR**. Choose a
   range; inspect marks, visits, sources, notes and recorded-by information. As
   owner/manager, correct a date's mark, edit timestamps or void a visit, entering
   a reason. The change-history section retains before/after facts.
4. Generate the stable QR, download its PNG or print it. On Attendance, open the
   scanner, choose Check in or Check out, scan and confirm the displayed identity.
   The server result is shown by name. Choose **Scan next student** to rearm;
   repeated camera callbacks cannot toggle attendance. Camera failure leaves
   manual student search/check-in/out available. An uncertain mutation offers
   **Retry same action**, holding its original input/key until confirmed.

Scanner uses locally bundled `@zxing/browser` (software QR decoding), and QR
generation uses `qrcode`, with no hosted QR service. Official documentation
checked during implementation: [ZXing browser](https://github.com/zxing-js/browser)
and [node-qrcode](https://github.com/soldair/node-qrcode). Camera tracks are owned
by each scanner session and stopped even if permission resolves after closure.
Only Attendance's page permits camera=(self); microphone/geolocation remain
denied. The root AttendanceCameraBoundary loads a new document when navigation
enters or leaves Attendance, including browser history; client-side routing must
not retain another page's document-level camera policy. Scanning requires a
secure browser context and operator permission.
Possession of the code grants no read/write or login access. This is supervised
attendance, not proof of identity or comprehensive proxy prevention.

## Student self check-in

To scan a printed card yourself, use **Scan student card** in the Attendance header. For students using their own phones, **Student self check-in** groups the one-time invitation under **First visit only** and the shared reception display under **Every visit**. Both methods record visits in the same register.

1. Under **Student self check-in**, choose **Link a student**, search by name or phone and select the student standing at the desk. An owner or manager with attendance correction access can also open the invitation from the student's Attendance & QR drawer.
2. Check the name and phone number in person and choose **Create account invitation**. The student scans this private QR, signs in on their own phone and chooses **Link this account to my attendance**. The desk checks automatically until the student accepts or the invitation expires after ten minutes. If the QR was closed, open the student again to check its status or replace it. A replacement cancels the previous invitation. **Manage invitation** allows cancellation. To change a linked account, open **Manage account access** and confirm **Remove member access** first. An inactive student can have access removed and cannot receive another invitation.
3. Choose **Show reception QR** and leave one display open for this branch. Its separate tab shows the branch name and a rotating QR. The student scans it on arrival or departure, checks their name and confirms the action on their phone. The member sees their own current status and, during an open visit, its recorded start time in the visit's time zone.
4. Review **Open visits** for students currently checked in. For dated records, choose **Daily attendance**, set the date, then open a student's **History & QR**. **Recorded visits** shows arrival, departure and recording method. A member check-in is identified as **Reception QR**. A supervised card scan is identified as **Staff scanned student card**.

The reception display contains no roster. The QR expires after 90 seconds and normally rotates at 75 seconds. Closing the display stops rotation, and its last code expires within 90 seconds. The phone uses its own camera app and needs a library web address it can reach. A localhost display encodes the address of the device opening it. Identical retries of completed actions can recover the result after rotation for the same authorized member.

The new path uses a member's actual User ID and marks self check-ins and corresponding audit events. Staff correction and expiry rules still apply. See [proposed ADR 0013](../decisions/0013-student-self-attendance.md) and [migration and rollback](../production-runbook.md#student-self-check-in).

## Original supervised attendance verification

See [verification record](basic-attendance-verification-2026-09-11.md) for actual
commands and results. See the [runbook](../production-runbook.md) for migration
ordering and rollback. No new environment, flag, service, cron or Preview
database requirement is introduced.
