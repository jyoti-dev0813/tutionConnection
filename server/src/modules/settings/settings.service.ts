import { query } from "../../database/pool.js";
import type { CommissionSettings } from "../../utils/money.js";

export interface PaymentSettings extends CommissionSettings {
  upiId: string | null;
  upiPayeeName: string | null;
  upiQrUrl: string | null;
  paymentsLive: boolean;
  graceDays: number;
}

const DEFAULTS: PaymentSettings = {
  mode: "fixed",
  fixedPaise: 50_000,
  percentBps: 0,
  taxPaise: 0,
  feePaise: 0,
  upiId: null,
  upiPayeeName: null,
  upiQrUrl: null,
  paymentsLive: false,
  graceDays: 5,
};

function readJson<T>(value: unknown, fallback: T): T {
  if (value === null || value === undefined) {
    return fallback;
  }
  return value as T;
}

export async function getPaymentSettings(): Promise<PaymentSettings> {
  const result = await query<{ key: string; value: unknown }>(
    `SELECT key, value FROM platform_settings WHERE key LIKE 'payment.%' OR key LIKE 'payments.%' OR key LIKE 'subscription.%'`,
  );
  const map = new Map(result.rows.map((row) => [row.key, row.value]));

  return {
    mode: readJson(map.get("payment.commission_mode"), DEFAULTS.mode),
    fixedPaise: Number(readJson(map.get("payment.commission_fixed_paise"), DEFAULTS.fixedPaise)),
    percentBps: Number(readJson(map.get("payment.commission_percent_bps"), DEFAULTS.percentBps)),
    taxPaise: Number(readJson(map.get("payment.tax_paise"), DEFAULTS.taxPaise)),
    feePaise: Number(readJson(map.get("payment.fee_paise"), DEFAULTS.feePaise)),
    upiId: readJson(map.get("payment.upi_id"), DEFAULTS.upiId),
    upiPayeeName: readJson(map.get("payment.upi_payee_name"), DEFAULTS.upiPayeeName),
    upiQrUrl: readJson(map.get("payment.upi_qr_url"), DEFAULTS.upiQrUrl),
    paymentsLive: Boolean(readJson(map.get("payments.live"), false)) || process.env.PAYMENTS_LIVE === "true",
    graceDays: Number(readJson(map.get("subscription.grace_days"), DEFAULTS.graceDays)),
  };
}

export async function updatePaymentSettings(
  input: {
    commissionMode: "fixed" | "percentage";
    commissionFixedPaise: number;
    commissionPercentBps: number;
    taxPaise: number;
    feePaise: number;
    upiId?: string | null;
    upiPayeeName?: string | null;
    upiQrUrl?: string | null;
    graceDays?: number;
  },
  adminUserId: string,
): Promise<PaymentSettings> {
  const entries: Array<[string, unknown, string]> = [
    ["payment.commission_mode", input.commissionMode, "Commission calculation mode"],
    ["payment.commission_fixed_paise", input.commissionFixedPaise, "Fixed platform commission in paise"],
    ["payment.commission_percent_bps", input.commissionPercentBps, "Percentage commission in basis points"],
    ["payment.tax_paise", input.taxPaise, "Tax amount in paise applied to the split"],
    ["payment.fee_paise", input.feePaise, "Fee amount in paise applied to the split"],
    ["payment.upi_id", input.upiId ?? null, "Pilot UPI ID shown only on invoice payment pages"],
    ["payment.upi_payee_name", input.upiPayeeName ?? null, "UPI payee name"],
    ["payment.upi_qr_url", input.upiQrUrl ?? null, "UPI QR image URL for invoice payment pages"],
    ["subscription.grace_days", input.graceDays ?? 5, "Configurable grace period after subscription end"],
  ];

  for (const [key, value, description] of entries) {
    await query(
      `INSERT INTO platform_settings (key, value, description, is_public, updated_by)
       VALUES ($1, $2::jsonb, $3, false, $4)
       ON CONFLICT (key) DO UPDATE
         SET value = EXCLUDED.value,
             description = EXCLUDED.description,
             updated_by = EXCLUDED.updated_by,
             updated_at = now()`,
      [key, JSON.stringify(value), description, adminUserId],
    );
  }

  await query(
    `INSERT INTO audit_logs (actor_user_id, action, entity_type, metadata)
     VALUES ($1, 'settings.payment.update', 'platform_settings', $2::jsonb)`,
    [adminUserId, JSON.stringify({ keys: entries.map(([key]) => key) })],
  );

  return getPaymentSettings();
}
