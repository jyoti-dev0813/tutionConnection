import { z } from "zod";

const passwordSchema = z
  .string()
  .min(10, "Password must be at least 10 characters.")
  .max(72, "Password must be at most 72 characters.")
  .regex(/[A-Z]/, "Password must include an uppercase letter.")
  .regex(/[a-z]/, "Password must include a lowercase letter.")
  .regex(/[0-9]/, "Password must include a number.");

export const registerSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  email: z.string().trim().email().max(180),
  phone: z.string().trim().min(8).max(20).optional(),
  password: passwordSchema,
  role: z.enum(["parent", "teacher"]),
});

export const loginSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(1),
});

export const forgotPasswordSchema = z.object({
  email: z.string().trim().email(),
});

export const resetPasswordSchema = z.object({
  token: z.string().min(20),
  password: passwordSchema,
});

export const verifyEmailSchema = z.object({
  token: z.string().min(20),
});

export const contactSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  email: z.string().trim().email().max(180),
  phone: z.string().trim().max(20).optional(),
  topic: z.string().trim().min(2).max(80),
  message: z.string().trim().min(10).max(2000),
});

export const paymentSettingsSchema = z.object({
  commissionMode: z.enum(["fixed", "percentage"]),
  commissionFixedPaise: z.number().int().min(0),
  commissionPercentBps: z.number().int().min(0).max(10_000),
  taxPaise: z.number().int().min(0).default(0),
  feePaise: z.number().int().min(0).default(0),
  upiId: z.string().trim().max(120).optional().nullable(),
  upiPayeeName: z.string().trim().max(120).optional().nullable(),
  upiQrUrl: z.string().trim().max(500).optional().nullable(),
  graceDays: z.number().int().min(0).max(30).optional(),
});
