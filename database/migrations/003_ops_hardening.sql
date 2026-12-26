-- Duplicate payout prevention and qualification document links.

CREATE UNIQUE INDEX IF NOT EXISTS teacher_payouts_payment_uidx
  ON teacher_payouts (payment_id)
  WHERE payment_id IS NOT NULL;

ALTER TABLE teacher_qualifications
  ADD COLUMN IF NOT EXISTS file_id UUID REFERENCES uploaded_files(id);

CREATE INDEX IF NOT EXISTS reschedule_requests_status_idx
  ON reschedule_requests (status);

CREATE INDEX IF NOT EXISTS payments_status_idx
  ON payments (status);

CREATE INDEX IF NOT EXISTS class_schedules_teacher_time_idx
  ON class_schedules (teacher_user_id, starts_at, ends_at);
