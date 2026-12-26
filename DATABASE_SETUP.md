# Database setup

TuitionConnect uses PostgreSQL with native parameterised SQL. Migrations live in `database/migrations`. The runner records applied files in `schema_migrations`.

## Create the local databases

Use a dedicated role and database. Do not reset unrelated databases on a shared server.

```sql
CREATE ROLE tuitionconnect LOGIN PASSWORD 'choose-a-local-password';
CREATE DATABASE tuitionconnect OWNER tuitionconnect;
CREATE DATABASE tuitionconnect_test OWNER tuitionconnect;
```

Put the connection strings in `.env`:

```text
DATABASE_URL=postgresql://tuitionconnect:choose-a-local-password@127.0.0.1:5432/tuitionconnect
TEST_DATABASE_URL=postgresql://tuitionconnect:choose-a-local-password@127.0.0.1:5432/tuitionconnect_test
```

## Apply schema and seed data

```bash
npm run db:migrate
npm run db:seed
npm run bootstrap:admin
```

Migrations:

- `001_initial_schema.sql` — users, roles, catalogue, requests, payments, classes, audit
- `002_business_lms_ops.sql` — subscriptions, files, earnings, homework submissions, messages, jobs
- `003_ops_hardening.sql` — payout uniqueness, qualification files, schedule indexes
- `004_unique_video_sessions.sql` — one video session per class

Seed data creates roles, subjects, class levels, a standard Mathematics plan at ₹1,500, notification templates, and payment settings. The default commission is ₹500 (50000 paise). The default UPI ID is stored in `platform_settings` and can be changed by an administrator.

## Tables

Core: `users`, `roles`, `permissions`, `role_permissions`, `user_sessions`, `password_reset_tokens`, `parent_profiles`, `teacher_profiles`, `student_profiles`, `subjects`, `class_levels`, `teacher_subjects`, `teacher_qualifications`

Marketplace: `tuition_requests`, `teacher_assignments`, `tuition_plans`, `subscriptions`, `payments`, `payment_proofs`, `invoices`, `platform_commissions`, `teacher_earnings`, `teacher_payouts`, `financial_ledger_entries`, `refunds`, `platform_settings`

Learning: `teacher_availability`, `student_availability`, `teacher_class_levels`, `class_schedules`, `video_sessions`, `attendance`, `homework`, `homework_submissions`, `study_materials`, `student_progress`, `teacher_feedback`, `reschedule_requests`

Operations: `notifications`, `notification_templates`, `conversations`, `messages`, `support_tickets`, `announcements`, `audit_logs`, `uploaded_files`, `scheduled_job_runs`, `email_verification_tokens`, `contact_inquiries`

Money is stored as integer paise. Parent collection, commission, tax, fees and teacher payable stay in separate columns and ledger rows.

## Backup

```bash
pg_dump --format=custom --file=tuitionconnect.dump --dbname="$DATABASE_URL"
```

## Restore

Restore into an empty database. Do not restore over an unrelated database.

```bash
pg_restore --clean --if-exists --dbname="$DATABASE_URL" tuitionconnect.dump
```

After a restore, run `npm run db:migrate` so any newer migrations are applied.

## Retention

Keep financial ledger rows, payments, invoices, commissions, payouts, refunds and audit logs. Do not delete them as part of routine cleanup. Session rows and used password-reset tokens can be removed after they expire. Uploaded files should be deleted only with the related database row and only by an administrator.
