import type { Request } from "express";
import { env } from "../../config/env.js";
import { query, withTransaction } from "../../database/pool.js";
import type { AuthUser, RoleCode } from "../../types/auth.js";
import { createRandomToken, hashPassword, hashToken, verifyPassword } from "../../utils/crypto.js";
import { AppError } from "../../utils/http.js";
import { sendEmail } from "../notifications/mail.service.js";
import { notifyUser } from "../notifications/notification.service.js";

interface UserRow {
  id: string;
  email: string;
  password_hash: string;
  full_name: string;
  phone: string | null;
  status: string;
  role_code: RoleCode;
  email_verified_at?: string | null;
}

function toAuthUser(row: UserRow): AuthUser {
  return {
    id: row.id,
    email: row.email,
    fullName: row.full_name,
    phone: row.phone,
    role: row.role_code,
    status: row.status,
    emailVerified: Boolean(row.email_verified_at),
  };
}

async function writeAudit(actorUserId: string | null, action: string, entityType: string, entityId: string | null, req: Request) {
  await query(
    `INSERT INTO audit_logs (actor_user_id, action, entity_type, entity_id, metadata, ip_address)
     VALUES ($1, $2, $3, $4, $5::jsonb, $6)`,
    [actorUserId, action, entityType, entityId, JSON.stringify({ userAgent: req.header("user-agent") ?? null }), req.ip ?? null],
  );
}

export async function registerUser(
  input: { fullName: string; email: string; phone?: string; password: string; role: "parent" | "teacher" },
  req: Request,
): Promise<{ user: AuthUser; sessionToken: string; csrfToken: string; verificationToken?: string }> {
  if (input.role !== "parent" && input.role !== "teacher") {
    throw new AppError(403, "FORBIDDEN", "Public registration cannot create administrator accounts.");
  }

  const existing = await query(`SELECT id FROM users WHERE lower(email) = lower($1)`, [input.email]);
  if (existing.rowCount) {
    throw new AppError(409, "EMAIL_IN_USE", "An account with this email already exists.");
  }

  const passwordHash = await hashPassword(input.password);
  const sessionToken = createRandomToken();
  const csrfToken = createRandomToken();

  const user = await withTransaction(async (client) => {
    const roleResult = await client.query<{ id: string }>(`SELECT id FROM roles WHERE code = $1`, [input.role]);
    const roleId = roleResult.rows[0]?.id;
    if (!roleId) {
      throw new AppError(500, "ROLE_MISSING", "Required role is not configured.");
    }

    const userResult = await client.query<UserRow>(
      `INSERT INTO users (email, password_hash, full_name, phone, role_id, status)
       VALUES (lower($1), $2, $3, $4, $5, 'active')
       RETURNING id, email, password_hash, full_name, phone, status, email_verified_at, $6::text AS role_code`,
      [input.email, passwordHash, input.fullName, input.phone ?? null, roleId, input.role],
    );
    const created = userResult.rows[0];
    if (!created) {
      throw new AppError(500, "REGISTER_FAILED", "Unable to create the account.");
    }

    if (input.role === "parent") {
      await client.query(`INSERT INTO parent_profiles (user_id) VALUES ($1)`, [created.id]);
    } else {
      await client.query(`INSERT INTO teacher_profiles (user_id) VALUES ($1)`, [created.id]);
    }

    await client.query(
      `INSERT INTO user_sessions (user_id, token_hash, csrf_token_hash, ip_address, user_agent, expires_at)
       VALUES ($1, $2, $3, $4, $5, now() + ($6 || ' hours')::interval)`,
      [created.id, hashToken(sessionToken), hashToken(csrfToken), req.ip ?? null, req.header("user-agent") ?? null, String(env.SESSION_TTL_HOURS)],
    );

    return created;
  });

  await writeAudit(user.id, "auth.register", "user", user.id, req);
  await notifyUser({
    userId: user.id,
    title: "Welcome to TuitionConnect",
    body: "Your account is ready. Complete your profile to continue.",
    category: "account",
  });
  const verification = await createEmailVerification(user.id, user.email);
  return { user: toAuthUser(user), sessionToken, csrfToken, verificationToken: verification.verificationToken };
}

export async function createEmailVerification(userId: string, email: string): Promise<{ verificationToken?: string }> {
  const token = createRandomToken();
  await query(
    `INSERT INTO email_verification_tokens (user_id, token_hash, expires_at)
     VALUES ($1, $2, now() + interval '24 hours')`,
    [userId, hashToken(token)],
  );
  const sent = await sendEmail({
    to: email,
    subject: "Verify your TuitionConnect email",
    text: `Use this verification token: ${token}`,
  }).catch(() => false);
  if (!sent && env.NODE_ENV !== "production") {
    return { verificationToken: token };
  }
  return {};
}

export async function verifyEmail(token: string): Promise<void> {
  const result = await query<{ id: string; user_id: string }>(
    `SELECT id, user_id FROM email_verification_tokens
     WHERE token_hash = $1 AND used_at IS NULL AND expires_at > now()
     LIMIT 1`,
    [hashToken(token)],
  );
  const record = result.rows[0];
  if (!record) {
    throw new AppError(400, "INVALID_VERIFICATION_TOKEN", "This email verification link is invalid or has expired.");
  }
  await withTransaction(async (client) => {
    await client.query(`UPDATE users SET email_verified_at = now() WHERE id = $1`, [record.user_id]);
    await client.query(`UPDATE email_verification_tokens SET used_at = now() WHERE id = $1`, [record.id]);
  });
}

export async function loginUser(
  input: { email: string; password: string },
  req: Request,
): Promise<{ user: AuthUser; sessionToken: string; csrfToken: string }> {
  const result = await query<UserRow>(
    `SELECT u.id, u.email, u.password_hash, u.full_name, u.phone, u.status, u.email_verified_at, r.code AS role_code
     FROM users u
     JOIN roles r ON r.id = u.role_id
     WHERE lower(u.email) = lower($1)
     LIMIT 1`,
    [input.email],
  );

  const user = result.rows[0];
  const passwordOk = user ? await verifyPassword(input.password, user.password_hash) : false;

  if (!user || !passwordOk) {
    throw new AppError(401, "INVALID_CREDENTIALS", "Email or password is incorrect.");
  }
  if (user.status !== "active") {
    throw new AppError(403, "ACCOUNT_INACTIVE", "This account is not active.");
  }

  const sessionToken = createRandomToken();
  const csrfToken = createRandomToken();

  await query(
    `INSERT INTO user_sessions (user_id, token_hash, csrf_token_hash, ip_address, user_agent, expires_at)
     VALUES ($1, $2, $3, $4, $5, now() + ($6 || ' hours')::interval)`,
    [user.id, hashToken(sessionToken), hashToken(csrfToken), req.ip ?? null, req.header("user-agent") ?? null, String(env.SESSION_TTL_HOURS)],
  );
  await query(`UPDATE users SET last_login_at = now() WHERE id = $1`, [user.id]);
  await writeAudit(user.id, "auth.login", "user", user.id, req);

  return { user: toAuthUser(user), sessionToken, csrfToken };
}

export async function logoutUser(sessionId: string | undefined, userId: string | undefined, req: Request): Promise<void> {
  if (sessionId) {
    await query(`UPDATE user_sessions SET revoked_at = now() WHERE id = $1`, [sessionId]);
  }
  if (userId) {
    await writeAudit(userId, "auth.logout", "user", userId, req);
  }
}

export async function requestPasswordReset(email: string): Promise<{ resetToken?: string }> {
  const result = await query<{ id: string }>(`SELECT id FROM users WHERE lower(email) = lower($1) AND status = 'active'`, [email]);
  const user = result.rows[0];
  if (!user) {
    return {};
  }

  const resetToken = createRandomToken();
  await query(
    `INSERT INTO password_reset_tokens (user_id, token_hash, expires_at)
     VALUES ($1, $2, now() + interval '1 hour')`,
    [user.id, hashToken(resetToken)],
  );

  const sent = await sendEmail({
    to: email,
    subject: "Reset your TuitionConnect password",
    text: `Use this password reset token: ${resetToken}`,
  }).catch(() => false);

  if (!sent && env.NODE_ENV !== "production") {
    return { resetToken };
  }
  return {};
}

export async function resetPassword(token: string, password: string): Promise<void> {
  const tokenHash = hashToken(token);
  const result = await query<{ id: string; user_id: string }>(
    `SELECT id, user_id FROM password_reset_tokens
     WHERE token_hash = $1 AND used_at IS NULL AND expires_at > now()
     LIMIT 1`,
    [tokenHash],
  );
  const record = result.rows[0];
  if (!record) {
    throw new AppError(400, "INVALID_RESET_TOKEN", "This password reset link is invalid or has expired.");
  }

  const passwordHash = await hashPassword(password);
  await withTransaction(async (client) => {
    await client.query(`UPDATE users SET password_hash = $1 WHERE id = $2`, [passwordHash, record.user_id]);
    await client.query(`UPDATE password_reset_tokens SET used_at = now() WHERE id = $1`, [record.id]);
    await client.query(`UPDATE user_sessions SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL`, [record.user_id]);
  });
}
