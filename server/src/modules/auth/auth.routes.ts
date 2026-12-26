import { Router } from "express";
import { requireAuth } from "../../middleware/auth.js";
import { authRateLimit } from "../../middleware/rate-limit.js";
import { validateBody } from "../../middleware/validate.js";
import { env } from "../../config/env.js";
import { createRandomToken } from "../../utils/crypto.js";
import { forgotPasswordSchema, loginSchema, registerSchema, resetPasswordSchema, verifyEmailSchema } from "../../validators/auth.js";
import { clearAuthCookies, setCsrfCookie, setSessionCookies } from "./cookies.js";
import { createEmailVerification, loginUser, logoutUser, registerUser, requestPasswordReset, resetPassword, verifyEmail } from "./auth.service.js";

export const authRouter = Router();

authRouter.get("/csrf", (req, res) => {
  const existing = req.cookies?.[env.CSRF_COOKIE_NAME] as string | undefined;
  const token = existing || createRandomToken();
  if (!existing) {
    setCsrfCookie(res, token);
  }
  res.json({ csrfToken: token });
});

authRouter.post("/register", authRateLimit, validateBody(registerSchema), async (req, res, next) => {
  try {
    const result = await registerUser(req.body, req);
    setSessionCookies(res, result.sessionToken, result.csrfToken);
    res.status(201).json({
      user: result.user,
      ...(result.verificationToken ? { devVerificationToken: result.verificationToken } : {}),
    });
  } catch (error) {
    next(error);
  }
});

authRouter.post("/login", authRateLimit, validateBody(loginSchema), async (req, res, next) => {
  try {
    const result = await loginUser(req.body, req);
    setSessionCookies(res, result.sessionToken, result.csrfToken);
    res.json({ user: result.user });
  } catch (error) {
    next(error);
  }
});

authRouter.post("/logout", requireAuth, async (req, res, next) => {
  try {
    await logoutUser(req.sessionId, req.authUser?.id, req);
    clearAuthCookies(res);
    res.json({ ok: true });
  } catch (error) {
    next(error);
  }
});

authRouter.get("/me", (req, res) => {
  res.json({ user: req.authUser ?? null });
});

authRouter.post("/forgot-password", authRateLimit, validateBody(forgotPasswordSchema), async (req, res, next) => {
  try {
    const result = await requestPasswordReset(req.body.email);
    res.json({
      ok: true,
      message: "If an account exists for that email, reset instructions will be sent.",
      ...(result.resetToken ? { devResetToken: result.resetToken } : {}),
    });
  } catch (error) {
    next(error);
  }
});

authRouter.post("/reset-password", authRateLimit, validateBody(resetPasswordSchema), async (req, res, next) => {
  try {
    await resetPassword(req.body.token, req.body.password);
    res.json({ ok: true });
  } catch (error) {
    next(error);
  }
});

authRouter.post("/verify-email", authRateLimit, validateBody(verifyEmailSchema), async (req, res, next) => {
  try {
    await verifyEmail(req.body.token);
    res.json({ ok: true });
  } catch (error) {
    next(error);
  }
});

authRouter.post("/resend-verification", requireAuth, authRateLimit, async (req, res, next) => {
  try {
    const result = await createEmailVerification(req.authUser!.id, req.authUser!.email);
    res.json({
      ok: true,
      message: "If email delivery is configured, a verification message will be sent.",
      ...(result.verificationToken ? { devVerificationToken: result.verificationToken } : {}),
    });
  } catch (error) {
    next(error);
  }
});
