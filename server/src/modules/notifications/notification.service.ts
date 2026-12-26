import { query } from "../../database/pool.js";
import { sendEmail } from "./mail.service.js";

export async function notifyUser(input: {
  userId: string;
  title: string;
  body: string;
  category?: string;
  templateCode?: string;
  dedupeKey?: string;
}): Promise<void> {
  await query(
    `INSERT INTO notifications (user_id, title, body, category, template_code, dedupe_key)
     VALUES ($1, $2, $3, $4, $5, $6)
     ON CONFLICT (dedupe_key) WHERE dedupe_key IS NOT NULL DO NOTHING`,
    [
      input.userId,
      input.title,
      input.body,
      input.category ?? "general",
      input.templateCode ?? null,
      input.dedupeKey ?? null,
    ],
  );

  const user = await query<{ email: string }>(`SELECT email FROM users WHERE id = $1`, [input.userId]);
  const email = user.rows[0]?.email;
  if (!email) {
    return;
  }

  try {
    await sendEmail({ to: email, subject: input.title, text: input.body });
  } catch (error) {
    console.error("Email delivery failed; in-app notification was still stored.", error);
  }
}

export async function notifyAdmins(title: string, body: string, category = "admin"): Promise<void> {
  const admins = await query<{ id: string }>(
    `SELECT u.id FROM users u JOIN roles r ON r.id = u.role_id WHERE r.code = 'admin' AND u.status = 'active'`,
  );
  for (const admin of admins.rows) {
    await notifyUser({ userId: admin.id, title, body, category });
  }
}
