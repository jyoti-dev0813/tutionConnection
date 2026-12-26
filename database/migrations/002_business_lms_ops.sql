-- Phases 2-5: extend the Phase 1 schema without dropping existing tables or data.

-- Student academic fields
ALTER TABLE student_profiles ADD COLUMN IF NOT EXISTS class_level_id UUID REFERENCES class_levels(id);
ALTER TABLE student_profiles ADD COLUMN IF NOT EXISTS preferred_subjects TEXT;
ALTER TABLE student_profiles ADD COLUMN IF NOT EXISTS availability_notes TEXT;

-- Teacher profile expansion
ALTER TABLE teacher_profiles ADD COLUMN IF NOT EXISTS qualification_summary TEXT;
ALTER TABLE teacher_profiles ADD COLUMN IF NOT EXISTS city TEXT;
ALTER TABLE teacher_profiles ADD COLUMN IF NOT EXISTS languages TEXT;

-- Tuition request preferences
ALTER TABLE tuition_requests ADD COLUMN IF NOT EXISTS preferred_teacher_id UUID REFERENCES users(id);
ALTER TABLE tuition_requests ADD COLUMN IF NOT EXISTS preferred_timing TEXT;
ALTER TABLE tuition_requests ADD COLUMN IF NOT EXISTS plan_id UUID;

-- Assignment replacement
ALTER TABLE teacher_assignments ADD COLUMN IF NOT EXISTS replaced_assignment_id UUID REFERENCES teacher_assignments(id);
ALTER TABLE teacher_assignments ADD COLUMN IF NOT EXISTS subscription_id UUID;

-- Payment proof and unique reference
ALTER TABLE payments ADD COLUMN IF NOT EXISTS payment_reference TEXT;
ALTER TABLE payments ADD COLUMN IF NOT EXISTS subscription_id UUID;
ALTER TABLE payments ADD COLUMN IF NOT EXISTS screenshot_file_id UUID;
CREATE UNIQUE INDEX IF NOT EXISTS payments_reference_uidx ON payments (payment_reference) WHERE payment_reference IS NOT NULL;

-- Homework files and marks
ALTER TABLE homework ADD COLUMN IF NOT EXISTS attachment_file_id UUID;
ALTER TABLE homework ADD COLUMN IF NOT EXISTS max_marks INTEGER;

-- Class schedule extras
ALTER TABLE class_schedules ADD COLUMN IF NOT EXISTS title TEXT;
ALTER TABLE class_schedules ADD COLUMN IF NOT EXISTS recurrence_rule TEXT;
ALTER TABLE class_schedules ADD COLUMN IF NOT EXISTS duration_minutes INTEGER;
ALTER TABLE class_schedules ADD COLUMN IF NOT EXISTS cancelled_reason TEXT;

-- Notifications delivery
ALTER TABLE notifications ADD COLUMN IF NOT EXISTS channel TEXT NOT NULL DEFAULT 'in_app';
ALTER TABLE notifications ADD COLUMN IF NOT EXISTS template_code TEXT;
ALTER TABLE notifications ADD COLUMN IF NOT EXISTS dedupe_key TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS notifications_dedupe_uidx ON notifications (dedupe_key) WHERE dedupe_key IS NOT NULL;

-- Support ticket updates
ALTER TABLE support_tickets ADD COLUMN IF NOT EXISTS admin_response TEXT;
ALTER TABLE support_tickets ADD COLUMN IF NOT EXISTS updated_by UUID REFERENCES users(id);

CREATE TABLE IF NOT EXISTS tuition_plans (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  subject_id UUID REFERENCES subjects(id),
  class_level_id UUID REFERENCES class_levels(id),
  monthly_fee_paise INTEGER NOT NULL CHECK (monthly_fee_paise > 0),
  classes_per_week INTEGER NOT NULL DEFAULT 3 CHECK (classes_per_week > 0),
  duration_minutes INTEGER NOT NULL DEFAULT 60 CHECK (duration_minutes > 0),
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  assignment_id UUID NOT NULL UNIQUE REFERENCES teacher_assignments(id),
  parent_user_id UUID NOT NULL REFERENCES users(id),
  teacher_user_id UUID NOT NULL REFERENCES users(id),
  student_id UUID NOT NULL REFERENCES student_profiles(id),
  plan_id UUID REFERENCES tuition_plans(id),
  monthly_fee_paise INTEGER NOT NULL CHECK (monthly_fee_paise > 0),
  status TEXT NOT NULL DEFAULT 'pending_payment'
    CHECK (status IN ('pending_payment', 'active', 'grace', 'expired', 'cancelled', 'replaced')),
  starts_on DATE,
  ends_on DATE,
  grace_until DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS subscriptions_parent_idx ON subscriptions (parent_user_id);
CREATE INDEX IF NOT EXISTS subscriptions_teacher_idx ON subscriptions (teacher_user_id);
CREATE INDEX IF NOT EXISTS subscriptions_status_idx ON subscriptions (status);

CREATE TABLE IF NOT EXISTS uploaded_files (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_user_id UUID NOT NULL REFERENCES users(id),
  purpose TEXT NOT NULL,
  original_name TEXT NOT NULL,
  stored_name TEXT NOT NULL UNIQUE,
  mime_type TEXT NOT NULL,
  size_bytes INTEGER NOT NULL CHECK (size_bytes > 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS payment_proofs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  payment_id UUID NOT NULL REFERENCES payments(id),
  file_id UUID NOT NULL REFERENCES uploaded_files(id),
  submitted_by UUID NOT NULL REFERENCES users(id),
  parent_note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS teacher_earnings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  teacher_user_id UUID NOT NULL REFERENCES users(id),
  payment_id UUID NOT NULL UNIQUE REFERENCES payments(id),
  subscription_id UUID REFERENCES subscriptions(id),
  gross_amount_paise INTEGER NOT NULL,
  commission_paise INTEGER NOT NULL,
  tax_paise INTEGER NOT NULL DEFAULT 0,
  fee_paise INTEGER NOT NULL DEFAULT 0,
  payable_paise INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'payable', 'paid', 'reversed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS teacher_availability (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  teacher_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  weekday INTEGER NOT NULL CHECK (weekday BETWEEN 0 AND 6),
  start_time TIME NOT NULL,
  end_time TIME NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT teacher_availability_time_order CHECK (end_time > start_time)
);

CREATE TABLE IF NOT EXISTS student_availability (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL REFERENCES student_profiles(id) ON DELETE CASCADE,
  weekday INTEGER NOT NULL CHECK (weekday BETWEEN 0 AND 6),
  start_time TIME NOT NULL,
  end_time TIME NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT student_availability_time_order CHECK (end_time > start_time)
);

CREATE TABLE IF NOT EXISTS teacher_class_levels (
  teacher_profile_id UUID NOT NULL REFERENCES teacher_profiles(id) ON DELETE CASCADE,
  class_level_id UUID NOT NULL REFERENCES class_levels(id) ON DELETE CASCADE,
  PRIMARY KEY (teacher_profile_id, class_level_id)
);

CREATE TABLE IF NOT EXISTS homework_submissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  homework_id UUID NOT NULL REFERENCES homework(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES student_profiles(id),
  submitted_by UUID NOT NULL REFERENCES users(id),
  answer_text TEXT,
  file_id UUID REFERENCES uploaded_files(id),
  marks INTEGER,
  feedback TEXT,
  status TEXT NOT NULL DEFAULT 'submitted' CHECK (status IN ('submitted', 'reviewed')),
  submitted_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  reviewed_at TIMESTAMPTZ,
  CONSTRAINT homework_submissions_unique UNIQUE (homework_id, student_id)
);

CREATE TABLE IF NOT EXISTS study_materials (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  teacher_user_id UUID NOT NULL REFERENCES users(id),
  assignment_id UUID REFERENCES teacher_assignments(id),
  subject_id UUID REFERENCES subjects(id),
  class_level_id UUID REFERENCES class_levels(id),
  title TEXT NOT NULL,
  description TEXT,
  file_id UUID NOT NULL REFERENCES uploaded_files(id),
  visibility TEXT NOT NULL DEFAULT 'assigned' CHECK (visibility IN ('assigned', 'private')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS conversations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  assignment_id UUID NOT NULL UNIQUE REFERENCES teacher_assignments(id),
  parent_user_id UUID NOT NULL REFERENCES users(id),
  teacher_user_id UUID NOT NULL REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id UUID NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  sender_user_id UUID NOT NULL REFERENCES users(id),
  body TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS messages_conversation_idx ON messages (conversation_id, created_at);

CREATE TABLE IF NOT EXISTS teacher_feedback (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  assignment_id UUID NOT NULL REFERENCES teacher_assignments(id),
  parent_user_id UUID NOT NULL REFERENCES users(id),
  teacher_user_id UUID NOT NULL REFERENCES users(id),
  rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT teacher_feedback_unique UNIQUE (assignment_id, parent_user_id)
);

CREATE TABLE IF NOT EXISTS student_progress (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL REFERENCES student_profiles(id),
  assignment_id UUID REFERENCES teacher_assignments(id),
  subject_id UUID REFERENCES subjects(id),
  period_month DATE NOT NULL,
  attendance_percent NUMERIC(5,2),
  average_marks NUMERIC(6,2),
  classes_completed INTEGER NOT NULL DEFAULT 0,
  teacher_feedback TEXT,
  improvement_notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT student_progress_unique UNIQUE (student_id, subject_id, period_month)
);

CREATE TABLE IF NOT EXISTS reschedule_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  class_schedule_id UUID NOT NULL REFERENCES class_schedules(id),
  requested_by UUID NOT NULL REFERENCES users(id),
  proposed_starts_at TIMESTAMPTZ NOT NULL,
  proposed_ends_at TIMESTAMPTZ NOT NULL,
  reason TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  reviewed_by UUID REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS notification_templates (
  code TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  channel TEXT NOT NULL DEFAULT 'in_app',
  is_active BOOLEAN NOT NULL DEFAULT true,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS scheduled_job_runs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  job_name TEXT NOT NULL,
  run_key TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('started', 'completed', 'failed')),
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  finished_at TIMESTAMPTZ,
  CONSTRAINT scheduled_job_runs_unique UNIQUE (job_name, run_key)
);

CREATE TABLE IF NOT EXISTS email_verification_tokens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL,
  used_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS announcements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  audience TEXT NOT NULL DEFAULT 'all' CHECK (audience IN ('all', 'parent', 'teacher')),
  created_by UUID REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Helpful indexes
CREATE INDEX IF NOT EXISTS homework_submissions_homework_idx ON homework_submissions (homework_id);
CREATE INDEX IF NOT EXISTS study_materials_teacher_idx ON study_materials (teacher_user_id);
CREATE INDEX IF NOT EXISTS teacher_earnings_teacher_idx ON teacher_earnings (teacher_user_id, status);
CREATE INDEX IF NOT EXISTS uploaded_files_owner_idx ON uploaded_files (owner_user_id);

DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'tuition_plans', 'subscriptions', 'teacher_earnings', 'study_materials',
    'student_progress', 'reschedule_requests'
  ]
  LOOP
    IF NOT EXISTS (
      SELECT 1 FROM pg_trigger WHERE tgname = tbl || '_set_updated_at'
    ) THEN
      EXECUTE format(
        'CREATE TRIGGER %I_set_updated_at BEFORE UPDATE ON %I FOR EACH ROW EXECUTE FUNCTION set_updated_at()',
        tbl, tbl
      );
    END IF;
  END LOOP;
END;
$$;
