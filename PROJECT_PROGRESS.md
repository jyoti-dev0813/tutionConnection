# TuitionConnect — Project Progress

**Product:** TuitionConnect  
**Tagline:** The Right Teacher. The Right Learning Journey.  
**Current phase:** Phases 2–5 implemented locally  
**Status:** Ready for local use, including a local production build. Not deployed.  
**Last updated:** 26 December 2026

## What is implemented

Parents can register, add and edit students, record weekly student availability, request tuition, see an assigned teacher and qualifications, pay by UPI, upload proof, join classes from a weekly timetable into an in-app classroom, download invoice PDFs, submit homework, search and download materials, download a progress PDF, message the teacher, and open support tickets.

Teachers can complete a profile, submit qualifications, set weekly availability, accept offers, see only assigned students and their progress, record improvement notes, schedule classes on a weekly timetable, start an in-app Jitsi classroom, record present or absent attendance, request a reschedule, assign and review homework, upload and filter materials with visibility controls, and view earnings, monthly analytics and payouts.

Administrators can verify teachers with review notes, manage subjects, classes and pricing, review requests, offer and replace teachers, approve assignments, verify payments against a bank reference, record payouts and refunds, filter financial reports by date, override the timetable, page through parent, teacher and audit-log lists, send announcements, edit notification templates, and change commission, UPI and grace-period settings. New accounts see an email-verification banner until the address is confirmed. A monthly job notifies administrators of the previous month’s verified collections. A nightly job removes expired sessions and used or expired reset and verification tokens.

Mutating marketplace routes validate request bodies. Private study materials stay unavailable to parents. Payment screenshots still leave a payment awaiting verification.

## Payment workflow

Manual UPI is live in the application. The configured UPI ID is `jyotiagarwal.dev@okhdfcbank` until an administrator changes it. A screenshot does not mark a payment successful. Subscriptions activate only after verification. The default split is ₹1,500 parent payment, ₹500 commission and ₹1,000 teacher payable. Commission is stored in settings, not hardcoded in the payment flow.

There is no automatic bank check and no automatic payout.

## Video

Jitsi rooms are created with unique names when an authorised user joins. Each class keeps one video session. Public `meet.jit.si` is not JWT-protected.

## Notifications

In-app notifications work. Email is sent only when SMTP variables are set. WhatsApp is not connected.

## Database

Migrations `001` through `004` are applied to the local `tuitionconnect` database. Tests apply the same migrations to `tuitionconnect_test`.

## Tests executed

| Check | Result |
| --- | --- |
| `npm run typecheck` | Passed |
| `npm run test -w server` | 14 tests passed, including payment flow, file authorization and private-material downloads |
| `npm run test -w client` | 2 tests passed, including login form validation |
| `npm run test:e2e` | 4 Playwright tests passed |
| `npm run build` | Server and client production builds passed |
| `GET /api/health` | `phase: 5`, `database: connected` |
| Browser | Login validation; admin audit-log pagination; teacher verification, matching, assignment approval and payment verification; parent UPI proof remaining awaiting verification; teacher start class and parent join class in the in-app Jitsi classroom |

## Commands

```bash
npm install
npm run db:migrate
npm run db:seed
npm run bootstrap:admin
npm run dev
npm run build
npm start
```

- Development frontend: http://localhost:5180
- Development API health: http://localhost:4100/api/health
- Local production app: `npm start` serves the API and built frontend on the configured `PORT`

Local admin bootstrap uses the values in `.env`. Do not commit `.env`.

## Remaining external setup

- SMTP credentials if email delivery is required
- An official WhatsApp provider if that channel is required
- A Jitsi JWT deployment if public rooms are not acceptable
- A production host, HTTPS reverse proxy and private upload directory
- Explicit approval before any public deployment
