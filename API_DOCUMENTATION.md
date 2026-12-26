# API documentation

Base path: `/api`

Authentication uses an HTTP-only session cookie. Mutating requests also send `x-csrf-token` from `GET /api/auth/csrf`. The browser client stores that token in memory and attaches it automatically.

Roles: `parent`, `teacher`, `admin`. Public registration cannot create an admin. The first admin is created with `npm run bootstrap:admin`.

Money amounts are integer paise. ₹1,500 is `150000`.

## Health and catalogue

| Method | Path | Access |
| --- | --- | --- |
| GET | `/health` | Public |
| GET | `/catalog/subjects` | Public |
| GET | `/catalog/class-levels` | Public |
| POST | `/catalog/contact` | Public |
| GET | `/plans` | Signed in |

## Authentication

| Method | Path | Access |
| --- | --- | --- |
| GET | `/auth/csrf` | Public |
| POST | `/auth/register` | Public, parent or teacher |
| POST | `/auth/login` | Public |
| POST | `/auth/logout` | Signed in |
| GET | `/auth/me` | Public, returns `{ user: null }` when signed out |
| POST | `/auth/forgot-password` | Public |
| POST | `/auth/reset-password` | Public |
| POST | `/auth/verify-email` | Public |
| POST | `/auth/resend-verification` | Signed in |

In development, password reset and email verification return a token when SMTP is not configured. Production does not return those tokens.

## Parent

| Method | Path | Purpose |
| --- | --- | --- |
| GET, PUT | `/parent/profile` | Account details |
| GET, POST, PUT | `/parent/children` | Student profiles |
| GET, POST | `/parent/availability` | Student weekly availability |
| GET, POST | `/parent/tuition-requests` | Tuition requests |
| GET | `/parent/verified-teachers` | Teachers a parent may prefer |
| GET | `/parent/teachers` | Assigned teachers |
| POST | `/parent/feedback` | Teacher rating |
| GET | `/parent/subscriptions` | Subscription status and dates |
| POST | `/parent/subscriptions/:id/renew` | Create a renewal invoice without activating it |
| GET | `/parent/payments` | Payment history |
| GET | `/parent/payments/:id/instructions` | UPI ID, reference and QR |
| POST | `/parent/payments/:id/proof` | Attach an uploaded screenshot |
| GET | `/parent/invoices` | Invoice split |
| GET | `/parent/invoices/:id/pdf` | Download an invoice PDF |
| POST | `/parent/homework/:id/submit` | Submit an answer |
| GET | `/parent/progress/:studentId/report` | Download a PDF progress report |

## Teacher

| Method | Path | Purpose |
| --- | --- | --- |
| GET, PUT | `/teacher/profile` | Profile, subjects and classes |
| POST | `/teacher/qualifications` | Add a qualification, optionally with a file |
| POST | `/teacher/verification/submit` | Send the profile for review |
| GET, POST | `/teacher/availability` | Weekly availability |
| GET | `/teacher/offers` | Assignment offers |
| POST | `/teacher/offers/:id/respond` | Accept or reject |
| GET | `/teacher/students` | Approved students only |
| GET | `/teacher/analytics` | Classes, attendance, rating |
| PUT | `/teacher/progress/:studentId` | Improvement notes for an assigned student |
| GET | `/teacher/earnings` | Earnings and payouts |
| POST | `/teacher/schedules` | Schedule a class, or four weekly classes |
| POST | `/teacher/schedules/:id/attendance` | Record attendance and optionally complete the class |
| POST | `/teacher/homework` | Create homework |
| POST | `/teacher/homework/:id/review` | Marks and feedback |
| POST | `/teacher/materials` | Upload study material metadata |

## Shared, signed in

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/schedules` | Classes visible to the signed-in role |
| POST | `/schedules/:id/join` | Create or reuse the class Jitsi room |
| POST | `/schedules/:id/cancel` | Teacher or admin |
| POST | `/schedules/:id/reschedule` | Request a new time |
| GET | `/attendance` | Attendance history |
| GET | `/homework` | Homework visible to the signed-in role |
| GET | `/materials` | Study materials, with search `q`, `subjectId` and `classLevelId` |
| GET | `/progress` | Attendance, marks, completed classes and monthly records |
| GET | `/conversations` | Parent-teacher threads |
| GET, POST | `/conversations/:id/messages` | Messages inside an owned thread |
| GET | `/notifications` | In-app notifications |
| POST | `/notifications/:id/read` | Mark one notification read |
| GET, POST | `/support` | Support tickets |
| POST | `/files/upload` | PDF, Word or image, 5 MB |
| GET | `/files/:id` | Authorised file download |

## Admin

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/admin/analytics` | Dashboard counts, revenue and growth |
| GET | `/admin/users/:role` | Parents or teachers, with `page` and `pageSize` |
| POST | `/admin/users/:id/status` | Suspend or reactivate |
| GET | `/admin/students` | All students |
| GET | `/admin/verification` | Teacher verification queue |
| POST | `/admin/verification/:userId` | Verify or reject |
| GET, POST | `/admin/catalog/subjects` | Subject catalogue |
| GET, POST | `/admin/catalog/classes` | Class catalogue |
| GET, POST | `/admin/plans` | Monthly pricing |
| GET | `/admin/tuition-requests` | All requests |
| POST | `/admin/tuition-requests/:id/review` | Change request status |
| GET | `/admin/matching` | Verified teachers |
| POST | `/admin/assignments` | Offer a teacher |
| GET | `/admin/assignments` | All offers |
| POST | `/admin/assignments/:id/approve` | Approve and create a pending invoice |
| POST | `/admin/assignments/:id/replace` | Replace the teacher |
| GET | `/admin/subscriptions` | Subscription list |
| GET | `/admin/payments` | Payment queue |
| POST | `/admin/payments/:id/verify` | Approve or reject with a bank reference |
| GET | `/admin/commissions` | Commission snapshots |
| GET | `/admin/payouts` | Teacher payouts |
| POST | `/admin/payouts/:id/pay` | Record a real transfer reference |
| GET, POST | `/admin/refunds` | Refund records |
| POST | `/admin/refunds/:id/process` | Mark a refund processed |
| GET | `/admin/reports` | Collections by subject, class and teacher; optional `from` and `to` dates |
| GET | `/admin/reports.csv` | Invoice CSV for the same date range |
| GET | `/admin/reports.pdf` | Collections PDF for the same date range |
| GET | `/admin/audit-logs` | Audit log, with `page` and `pageSize` |
| POST | `/admin/support/:id` | Reply to a ticket |
| POST | `/admin/announcements` | In-app announcement |
| GET | `/admin/reschedule-requests` | Pending timetable changes |
| POST | `/admin/reschedule-requests/:id/review` | Approve or reject |
| POST | `/admin/schedules` | Administrator creates a class for an active assignment |
| PUT | `/admin/schedules/:id` | Administrator moves a class |
| GET, PUT | `/admin/notification-templates` | Template text |
| GET, PUT | `/admin/settings/payment` | Commission, UPI ID, QR URL, grace days |

## Payment rules

1. Assignment approval creates a subscription in `pending_payment` and an invoice.
2. The parent sees the configured UPI ID, amount and a unique payment reference.
3. Uploading a screenshot sets the payment to `awaiting_verification`.
4. Verification requires a non-empty bank reference.
5. Approval writes the commission, teacher earnings, a pending payout and ledger rows in one database transaction.
6. Rejection leaves the subscription inactive.
7. A payout cannot be marked paid without a transfer reference, and the same payment cannot create a second payout.

The default split for a ₹1,500 payment with a ₹500 fixed commission is ₹500 platform commission and ₹1,000 teacher payable.
