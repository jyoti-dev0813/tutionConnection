import cron from "node-cron";
import { query } from "../database/pool.js";
import { notifyAdmins, notifyUser } from "../modules/notifications/notification.service.js";

async function claimJob(jobName: string, runKey: string): Promise<boolean> {
  const result = await query(
    `INSERT INTO scheduled_job_runs (job_name, run_key, status)
     VALUES ($1, $2, 'started')
     ON CONFLICT (job_name, run_key) DO NOTHING
     RETURNING id`,
    [jobName, runKey],
  );
  return Boolean(result.rowCount);
}

async function finishJob(jobName: string, runKey: string, status: "completed" | "failed", details: Record<string, unknown>) {
  await query(
    `UPDATE scheduled_job_runs SET status=$3, details=$4::jsonb, finished_at=now() WHERE job_name=$1 AND run_key=$2`,
    [jobName, runKey, status, JSON.stringify(details)],
  );
}

export function startScheduler(): void {
  cron.schedule("15 * * * *", async () => {
    const runKey = new Date().toISOString().slice(0, 13);
    if (!(await claimJob("subscription-expiry", runKey))) return;
    try {
      const graceDays = await query<{ value: number }>(`SELECT value FROM platform_settings WHERE key='subscription.grace_days'`);
      const days = Number(graceDays.rows[0]?.value ?? 5);
      await query(
        `UPDATE subscriptions
         SET status='grace', grace_until = ends_on + ($1 || ' days')::interval
         WHERE status='active' AND ends_on < CURRENT_DATE`,
        [String(days)],
      );
      const expired = await query<{ id: string; parent_user_id: string }>(
        `UPDATE subscriptions SET status='expired'
         WHERE status='grace' AND grace_until < CURRENT_DATE
         RETURNING id, parent_user_id`,
      );
      for (const row of expired.rows) {
        await notifyUser({
          userId: row.parent_user_id,
          title: "Subscription expired",
          body: "A tuition subscription has expired. Renew by completing a verified payment.",
          category: "subscription",
          dedupeKey: `subscription-expired:${row.id}`,
        });
      }
      await finishJob("subscription-expiry", runKey, "completed", { expired: expired.rowCount });
    } catch (error) {
      await finishJob("subscription-expiry", runKey, "failed", { message: error instanceof Error ? error.message : "unknown" });
    }
  });

  cron.schedule("0 8 * * *", async () => {
    const runKey = new Date().toISOString().slice(0, 10);
    if (!(await claimJob("daily-reminders", runKey))) return;
    try {
      const classes = await query<{ parent_user_id: string; starts_at: string; id: string }>(
        `SELECT cs.id, cs.starts_at, sp.parent_user_id
         FROM class_schedules cs
         JOIN student_profiles sp ON sp.id = cs.student_id
         WHERE cs.status='scheduled' AND cs.starts_at::date = CURRENT_DATE`,
      );
      for (const row of classes.rows) {
        await notifyUser({
          userId: row.parent_user_id,
          title: "Class today",
          body: `A class is scheduled for ${new Date(row.starts_at).toLocaleString("en-IN")}.`,
          category: "class",
          dedupeKey: `class-reminder:${row.id}:${runKey}`,
        });
      }
      const pending = await query<{ parent_user_id: string; id: string }>(
        `SELECT parent_user_id, id FROM payments WHERE status IN ('pending','awaiting_verification')`,
      );
      for (const row of pending.rows) {
        await notifyUser({
          userId: row.parent_user_id,
          title: "Payment reminder",
          body: "A tuition payment is still waiting for transfer or verification.",
          category: "payment",
          dedupeKey: `payment-reminder:${row.id}:${runKey}`,
        });
      }
      const homework = await query<{ parent_user_id: string; id: string; title: string }>(
        `SELECT h.id, h.title, sp.parent_user_id
         FROM homework h JOIN student_profiles sp ON sp.id = h.student_id
         WHERE h.status='assigned' AND h.due_at::date = CURRENT_DATE + 1`,
      );
      for (const row of homework.rows) {
        await notifyUser({
          userId: row.parent_user_id,
          title: "Homework due tomorrow",
          body: row.title,
          category: "homework",
          dedupeKey: `homework-due:${row.id}:${runKey}`,
        });
      }
      const renewals = await query<{ parent_user_id: string; id: string }>(
        `SELECT id, parent_user_id FROM subscriptions
         WHERE status IN ('active','grace') AND ends_on <= CURRENT_DATE + 3`,
      );
      for (const row of renewals.rows) {
        await notifyUser({
          userId: row.parent_user_id,
          title: "Subscription renewal due",
          body: "A tuition subscription is approaching its end date. Renew with a verified payment.",
          category: "subscription",
          dedupeKey: `renewal-reminder:${row.id}:${runKey}`,
        });
      }
      await finishJob("daily-reminders", runKey, "completed", {
        classes: classes.rowCount,
        payments: pending.rowCount,
        homework: homework.rowCount,
        renewals: renewals.rowCount,
      });
    } catch (error) {
      await finishJob("daily-reminders", runKey, "failed", { message: error instanceof Error ? error.message : "unknown" });
    }
  });

  cron.schedule("0 7 1 * *", async () => {
    const runKey = new Date().toISOString().slice(0, 7);
    if (!(await claimJob("monthly-report", runKey))) return;
    try {
      const collections = await query<{ sum: string }>(
        `SELECT COALESCE(SUM(gross_amount_paise),0)::text AS sum
         FROM payments
         WHERE status='verified' AND verified_at >= date_trunc('month', CURRENT_DATE - INTERVAL '1 month')
           AND verified_at < date_trunc('month', CURRENT_DATE)`,
      );
      const amount = (Number(collections.rows[0]?.sum ?? 0) / 100).toFixed(2);
      await notifyAdmins("Monthly collections report", `Verified collections for the previous month: ₹${amount}.`, "report");
      await finishJob("monthly-report", runKey, "completed", { collectionsPaise: Number(collections.rows[0]?.sum ?? 0) });
    } catch (error) {
      await finishJob("monthly-report", runKey, "failed", { message: error instanceof Error ? error.message : "unknown" });
    }
  });

  cron.schedule("30 3 * * *", async () => {
    const runKey = new Date().toISOString().slice(0, 10);
    if (!(await claimJob("retention-cleanup", runKey))) return;
    try {
      const sessions = await query(`DELETE FROM user_sessions WHERE expires_at < now() OR revoked_at IS NOT NULL`);
      const resets = await query(`DELETE FROM password_reset_tokens WHERE expires_at < now() OR used_at IS NOT NULL`);
      const verifications = await query(`DELETE FROM email_verification_tokens WHERE expires_at < now() OR used_at IS NOT NULL`);
      await finishJob("retention-cleanup", runKey, "completed", {
        sessions: sessions.rowCount,
        resets: resets.rowCount,
        verifications: verifications.rowCount,
      });
    } catch (error) {
      await finishJob("retention-cleanup", runKey, "failed", { message: error instanceof Error ? error.message : "unknown" });
    }
  });
}
