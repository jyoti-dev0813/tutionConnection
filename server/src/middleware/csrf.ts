import type { NextFunction, Request, Response } from "express";
import { env } from "../config/env.js";
import { query } from "../database/pool.js";
import { hashToken, safeEqual } from "../utils/crypto.js";
import { AppError } from "../utils/http.js";

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

export async function csrfProtection(req: Request, _res: Response, next: NextFunction): Promise<void> {
  try {
    if (SAFE_METHODS.has(req.method)) {
      next();
      return;
    }

    const csrfCookie = req.cookies?.[env.CSRF_COOKIE_NAME] as string | undefined;
    const csrfHeader = req.header("x-csrf-token");

    if (!csrfCookie || !csrfHeader || !safeEqual(csrfCookie, csrfHeader)) {
      next(new AppError(403, "CSRF_REJECTED", "Security check failed. Please refresh and try again."));
      return;
    }

    if (req.sessionId) {
      const result = await query<{ csrf_token_hash: string }>(
        `SELECT csrf_token_hash FROM user_sessions WHERE id = $1 AND revoked_at IS NULL`,
        [req.sessionId],
      );
      const stored = result.rows[0]?.csrf_token_hash;
      if (!stored || stored !== hashToken(csrfCookie)) {
        next(new AppError(403, "CSRF_REJECTED", "Security check failed. Please refresh and try again."));
        return;
      }
    }

    next();
  } catch (error) {
    next(error);
  }
}
