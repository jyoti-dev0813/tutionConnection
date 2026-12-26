# TuitionConnect Phases 2–5 implementation plan

Phase 1 already provides authentication, the public site, dashboard shells, and the foundation schema. Phases 2–5 extend that system. Existing tables and routes are reused. New tables are added only where the current schema cannot represent the workflow.

## Order

1. Schema migration `002_business_lms_ops.sql`
2. Shared services: audit, notifications, files, payments, video, jobs
3. Parent, teacher, and admin APIs
4. Working dashboard screens on the existing design system
5. Tests, documentation, and production hardening

## Reused tables

`users`, `parent_profiles`, `teacher_profiles`, `student_profiles`, `subjects`, `class_levels`, `teacher_subjects`, `tuition_requests`, `teacher_assignments`, `payments`, `invoices`, `platform_commissions`, `teacher_payouts`, `class_schedules`, `video_sessions`, `attendance`, `homework`, `notifications`, `support_tickets`, `audit_logs`, `platform_settings`, `refunds`, `financial_ledger_entries`

## Added tables

`tuition_plans`, `subscriptions`, `payment_proofs`, `teacher_earnings`, `teacher_availability`, `student_availability`, `homework_submissions`, `study_materials`, `conversations`, `messages`, `teacher_feedback`, `student_progress`, `notification_templates`, `scheduled_job_runs`, `email_verification_tokens`, `uploaded_files`, `reschedule_requests`, `teacher_class_levels`

## Payment rule

A screenshot never marks a payment successful. Admin verification requires a bank reference. Subscriptions activate only after that verification. Payouts are marked paid only after a transfer reference is recorded.
