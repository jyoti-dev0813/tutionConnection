# TuitionConnect architecture

## Shape

TuitionConnect uses a modular monolith:

- One React client
- One Express API
- One PostgreSQL database
- Domain modules for auth, catalogue, dashboards, payments, learning, files, notifications and jobs

Assignment approval, payment verification and audit logging stay in one transactional system.

## Authentication

- Public registration accepts only `parent` and `teacher`
- Passwords are hashed with bcrypt
- Sessions are stored in `user_sessions` as token hashes
- The browser receives an HTTP-only session cookie and a CSRF cookie
- Authorization is enforced by API middleware and ownership checks
- Suspended accounts cannot sign in
- Password reset and email verification tokens are stored as hashes

## Data

The schema uses UUID primary keys, foreign keys, constraints, indexes and timestamps. Money is stored as integer paise. Gross collection, commission, tax, fees and teacher payable remain separate. There is no wallet or escrow table.

## Payments

Manual UPI is the live collection method. The UPI ID, payee name, optional QR image and commission live in `platform_settings`. A screenshot never marks a payment successful. An administrator must enter the bank or UPI reference that was reconciled. Subscriptions activate only after that verification. Teacher payouts are marked paid only after a transfer reference is recorded.

There is no automatic bank verification and no automatic payout provider.

## Video

Teachers schedule classes for active subscriptions. The API rejects overlapping times for the same teacher. Joining a class creates a unique Jitsi room on the configured domain. Only the assigned teacher, the parent of that student, or an administrator can request the join URL. Public `meet.jit.si` rooms are unguessable but not JWT-protected.

## Notifications and jobs

In-app notifications are always written. Email is sent when `SMTP_HOST` and `SMTP_FROM` are set, and a delivery failure does not remove the in-app notice. WhatsApp is not connected.

`node-cron` runs inside the API process. Each run claims a row in `scheduled_job_runs`, which prevents a duplicate run for the same job key. Jobs send reminders and expire subscriptions. They do not activate a subscription without a verified payment.

## Files

Uploads are limited to PDF, Word and images at 5 MB. Files are stored outside the public web root and downloaded through an authorised API route.
