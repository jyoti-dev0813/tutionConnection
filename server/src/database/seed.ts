import { pool, query } from "./pool.js";

const permissions = [
  ["parent.manage_children", "Manage own children"],
  ["parent.request_tuition", "Create tuition requests"],
  ["teacher.manage_profile", "Manage own teaching profile"],
  ["teacher.respond_assignments", "Accept or reject assignment offers"],
  ["admin.manage_users", "Manage parents and teachers"],
  ["admin.verify_teachers", "Verify teacher qualifications"],
  ["admin.approve_assignments", "Approve teacher assignments"],
  ["admin.manage_payments", "Manage payments, commissions and payouts"],
  ["admin.manage_settings", "Manage platform settings"],
] as const;

const subjects = [
  ["mathematics", "Mathematics", "Foundational and advanced mathematics support."],
  ["science", "Science", "General science with age-appropriate depth."],
  ["english", "English", "Language, reading comprehension and writing."],
  ["physics", "Physics", "Concept clarity and problem solving in physics."],
  ["chemistry", "Chemistry", "Core chemistry concepts and exam preparation."],
  ["biology", "Biology", "Life sciences with structured revision."],
  ["computer-science", "Computer Science", "Programming fundamentals and computational thinking."],
  ["social-science", "Social Science", "History, geography and civics support."],
  ["hindi", "Hindi", "Language skills, grammar and literature."],
  ["accountancy", "Accountancy", "Commerce accounting fundamentals."],
] as const;

const classLevels = [
  ["class-1", "Class 1", 1],
  ["class-2", "Class 2", 2],
  ["class-3", "Class 3", 3],
  ["class-4", "Class 4", 4],
  ["class-5", "Class 5", 5],
  ["class-6", "Class 6", 6],
  ["class-7", "Class 7", 7],
  ["class-8", "Class 8", 8],
  ["class-9", "Class 9", 9],
  ["class-10", "Class 10", 10],
  ["class-11", "Class 11", 11],
  ["class-12", "Class 12", 12],
] as const;

export async function seedFoundation(): Promise<void> {
  await query(
    `INSERT INTO roles (code, name) VALUES
      ('parent', 'Parent'),
      ('teacher', 'Teacher'),
      ('admin', 'Super Admin')
     ON CONFLICT (code) DO NOTHING`,
  );

  for (const [code, description] of permissions) {
    await query(
      `INSERT INTO permissions (code, description) VALUES ($1, $2) ON CONFLICT (code) DO NOTHING`,
      [code, description],
    );
  }

  await query(`
    INSERT INTO role_permissions (role_id, permission_id)
    SELECT r.id, p.id
    FROM roles r
    JOIN permissions p ON (
      (r.code = 'parent' AND p.code LIKE 'parent.%')
      OR (r.code = 'teacher' AND p.code LIKE 'teacher.%')
      OR (r.code = 'admin')
    )
    ON CONFLICT DO NOTHING
  `);

  for (const [index, subject] of subjects.entries()) {
    await query(
      `INSERT INTO subjects (slug, name, description, sort_order)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (slug) DO NOTHING`,
      [subject[0], subject[1], subject[2], index + 1],
    );
  }

  for (const level of classLevels) {
    await query(
      `INSERT INTO class_levels (slug, name, description, sort_order)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (slug) DO NOTHING`,
      [level[0], level[1], `Tuition support for ${level[1]}.`, level[2]],
    );
  }

  const defaults: Array<[string, unknown, string]> = [
    ["payment.commission_mode", "fixed", "Commission calculation mode"],
    ["payment.commission_fixed_paise", 50000, "Default pilot commission of ₹500, stored as paise and editable by admin"],
    ["payment.commission_percent_bps", 0, "Percentage commission in basis points"],
    ["payment.tax_paise", 0, "Tax amount in paise"],
    ["payment.fee_paise", 0, "Fee amount in paise"],
    ["payment.upi_id", "jyotiagarwal.dev@okhdfcbank", "Configurable platform UPI ID"],
    ["payment.upi_payee_name", "TuitionConnect", "UPI payee name"],
    ["payment.upi_qr_url", null, "Optional uploaded UPI QR URL. A QR is generated from the UPI ID when this is empty."],
    ["payments.live", true, "Manual UPI collection flag"],
    ["subscription.grace_days", 5, "Configurable grace period after subscription end"],
  ];

  for (const [key, value, description] of defaults) {
    await query(
      `INSERT INTO platform_settings (key, value, description, is_public)
       VALUES ($1, $2::jsonb, $3, false)
       ON CONFLICT (key) DO NOTHING`,
      [key, JSON.stringify(value), description],
    );
  }

  await query(
    `UPDATE platform_settings SET value = '"jyotiagarwal.dev@okhdfcbank"'::jsonb
     WHERE key = 'payment.upi_id' AND value = 'null'::jsonb`,
  );
  await query(
    `INSERT INTO tuition_plans (name, subject_id, monthly_fee_paise, classes_per_week, duration_minutes)
     SELECT 'Standard monthly', id, 150000, 3, 60
     FROM subjects WHERE slug = 'mathematics'
     AND NOT EXISTS (SELECT 1 FROM tuition_plans WHERE name = 'Standard monthly')`,
  );
  await query(
    `INSERT INTO notification_templates (code, title, body) VALUES
      ('payment_submitted', 'Payment proof received', 'A parent submitted payment proof.'),
      ('payment_verified', 'Payment verified', 'A tuition payment was verified.'),
      ('class_reminder', 'Class reminder', 'A class is scheduled today.')
     ON CONFLICT (code) DO NOTHING`,
  );

  console.log("Foundation seed completed.");
}

const isDirectRun = process.argv[1]?.includes("seed");

if (isDirectRun) {
  seedFoundation()
    .then(async () => {
      await pool.end();
    })
    .catch(async (error) => {
      console.error(error);
      await pool.end();
      process.exit(1);
    });
}
