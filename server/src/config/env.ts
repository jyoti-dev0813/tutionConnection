import { getConnectionString } from "@netlify/database";
import { config as loadEnv } from "dotenv";
import { resolve } from "node:path";
import { z } from "zod";
import { isNetlifyRuntime } from "../utils/netlify-runtime.js";

if (!isNetlifyRuntime()) {
  loadEnv({ path: resolve(process.cwd(), "../.env") });
  loadEnv();
}

if (!process.env.DATABASE_URL && process.env.NETLIFY_DB_URL) {
  process.env.DATABASE_URL = process.env.NETLIFY_DB_URL;
}
if (!process.env.DATABASE_URL) {
  try {
    process.env.DATABASE_URL = getConnectionString();
  } catch {
    // Local development still uses DATABASE_URL from the environment file.
  }
}
if (!process.env.CLIENT_ORIGIN && process.env.URL) {
  process.env.CLIENT_ORIGIN = process.env.URL;
}
if (isNetlifyRuntime() && !process.env.COOKIE_SECURE) {
  process.env.COOKIE_SECURE = "true";
}
if (isNetlifyRuntime()) {
  process.env.NODE_ENV = "production";
}

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().positive().default(4100),
  CLIENT_ORIGIN: z.string().url().default("http://localhost:5180"),
  DATABASE_URL: z.string().min(1),
  TEST_DATABASE_URL: z.string().min(1).optional(),
  SESSION_SECRET: z.string().min(16),
  SESSION_COOKIE_NAME: z.string().default("tc_session"),
  CSRF_COOKIE_NAME: z.string().default("tc_csrf"),
  SESSION_TTL_HOURS: z.coerce.number().positive().default(12),
  COOKIE_SECURE: z
    .string()
    .optional()
    .transform((value) => value === "true"),
  ADMIN_EMAIL: z.string().email().optional(),
  ADMIN_PASSWORD: z.string().min(10).optional(),
  ADMIN_FULL_NAME: z.string().optional(),
  BCRYPT_ROUNDS: z.coerce.number().int().min(10).max(15).default(12),
  PAYMENTS_LIVE: z
    .string()
    .optional()
    .transform((value) => value === "true"),
  PAYMENT_PROVIDER: z.enum(["manual_upi", "gateway"]).default("manual_upi"),
  VIDEO_PROVIDER: z.enum(["jitsi"]).default("jitsi"),
  VIDEO_ENABLED: z
    .string()
    .optional()
    .transform((value) => value === "true"),
  JITSI_DOMAIN: z.string().default("meet.jit.si"),
  UPLOAD_DIR: z.string().default("./uploads"),
  SMTP_HOST: z.string().optional(),
  SMTP_PORT: z.string().optional(),
  SMTP_USER: z.string().optional(),
  SMTP_PASS: z.string().optional(),
  SMTP_FROM: z.string().optional(),
  SMTP_SECURE: z.string().optional(),
  WHATSAPP_ENABLED: z.string().optional(),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  const details = parsed.error.issues.map((issue) => `${issue.path.join(".")}: ${issue.message}`).join("; ");
  throw new Error(`Invalid environment configuration: ${details}`);
}

export const env = parsed.data;

export const isProduction = env.NODE_ENV === "production";
export const isTest = env.NODE_ENV === "test";
