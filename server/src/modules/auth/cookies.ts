import type { Response } from "express";
import { env } from "../../config/env.js";

const cookieBase = {
  httpOnly: true,
  sameSite: "lax" as const,
  secure: env.COOKIE_SECURE,
  path: "/",
};

export function setSessionCookies(res: Response, sessionToken: string, csrfToken: string): void {
  const maxAge = env.SESSION_TTL_HOURS * 60 * 60 * 1000;

  res.cookie(env.SESSION_COOKIE_NAME, sessionToken, {
    ...cookieBase,
    maxAge,
  });

  res.cookie(env.CSRF_COOKIE_NAME, csrfToken, {
    ...cookieBase,
    httpOnly: false,
    maxAge,
  });
}

export function setCsrfCookie(res: Response, csrfToken: string): void {
  res.cookie(env.CSRF_COOKIE_NAME, csrfToken, {
    ...cookieBase,
    httpOnly: false,
    maxAge: env.SESSION_TTL_HOURS * 60 * 60 * 1000,
  });
}

export function clearAuthCookies(res: Response): void {
  res.clearCookie(env.SESSION_COOKIE_NAME, { ...cookieBase });
  res.clearCookie(env.CSRF_COOKIE_NAME, { ...cookieBase, httpOnly: false });
}
