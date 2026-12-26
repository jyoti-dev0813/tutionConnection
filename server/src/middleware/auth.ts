import type { NextFunction, Request, Response } from "express";
import { env } from "../config/env.js";
import { query } from "../database/pool.js";
import type { AuthUser, RoleCode } from "../types/auth.js";
import { hashToken } from "../utils/crypto.js";
import { AppError } from "../utils/http.js";

interface SessionUserRow {
  session_id: string;
  user_id: string;
  email: string;
  full_name: string;
  phone: string | null;
  status: string;
  role_code: RoleCode;
  email_verified_at: string | null;
}

export async function attachSession(req: Request, _res: Response, next: NextFunction): Promise<void> {
  try {
    const token = req.cookies?.[env.SESSION_COOKIE_NAME] as string | undefined;
    if (!token) {
      next();
      return;
    }

    const result = await query<SessionUserRow>(
      `SELECT s.id AS session_id, u.id AS user_id, u.email, u.full_name, u.phone, u.status, r.code AS role_code, u.email_verified_at
       FROM user_sessions s
       JOIN users u ON u.id = s.user_id
       JOIN roles r ON r.id = u.role_id
       WHERE s.token_hash = $1
         AND s.revoked_at IS NULL
         AND s.expires_at > now()
       LIMIT 1`,
      [hashToken(token)],
    );

    const row = result.rows[0];
    if (!row || row.status !== "active") {
      next();
      return;
    }

    const authUser: AuthUser = {
      id: row.user_id,
      email: row.email,
      fullName: row.full_name,
      phone: row.phone,
      role: row.role_code,
      status: row.status,
      emailVerified: Boolean(row.email_verified_at),
    };

    req.authUser = authUser;
    req.sessionId = row.session_id;

    await query(`UPDATE user_sessions SET last_seen_at = now() WHERE id = $1`, [row.session_id]);
    next();
  } catch (error) {
    next(error);
  }
}

export function requireAuth(req: Request, _res: Response, next: NextFunction): void {
  if (!req.authUser) {
    next(new AppError(401, "UNAUTHENTICATED", "Please sign in to continue."));
    return;
  }
  next();
}

export function requireRole(...roles: RoleCode[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.authUser) {
      next(new AppError(401, "UNAUTHENTICATED", "Please sign in to continue."));
      return;
    }
    if (!roles.includes(req.authUser.role)) {
      next(new AppError(403, "FORBIDDEN", "You do not have permission to perform this action."));
      return;
    }
    next();
  };
}

export function requireOwnership(getOwnerId: (req: Request) => string | undefined) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.authUser) {
      next(new AppError(401, "UNAUTHENTICATED", "Please sign in to continue."));
      return;
    }
    if (req.authUser.role === "admin") {
      next();
      return;
    }
    const ownerId = getOwnerId(req);
    if (!ownerId || ownerId !== req.authUser.id) {
      next(new AppError(403, "FORBIDDEN", "You can only access your own records."));
      return;
    }
    next();
  };
}
