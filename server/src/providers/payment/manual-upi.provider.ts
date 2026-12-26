import { env } from "../../config/env.js";
import { AppError } from "../../utils/http.js";
import type { CollectionIntent, CollectionIntentInput, PaymentProvider } from "./types.js";

export class ManualUpiPaymentProvider implements PaymentProvider {
  readonly id = "manual_upi" as const;

  async createCollectionIntent(_input: CollectionIntentInput): Promise<CollectionIntent> {
    if (!env.PAYMENTS_LIVE) {
      throw new AppError(503, "PAYMENTS_DISABLED", "Manual UPI collection is not enabled.");
    }

    return {
      provider: this.id,
      status: "pending",
      instructions: "Transfer the invoice amount by UPI and wait for admin verification against the bank record.",
    };
  }

  async verifyPayment(): Promise<never> {
    throw new AppError(400, "USE_ADMIN_VERIFICATION", "Manual verification is performed by an administrator with a bank reference.");
  }

  async handleWebhook(): Promise<never> {
    throw new AppError(501, "WEBHOOKS_NOT_ACTIVE", "Manual UPI does not use gateway webhooks.");
  }

  async refund(): Promise<never> {
    throw new AppError(501, "USE_ADMIN_REFUND", "Refunds are recorded by an administrator after the actual reversal.");
  }

  async initiatePayout(): Promise<never> {
    throw new AppError(501, "USE_ADMIN_PAYOUT", "Payouts are recorded only after an actual transfer is confirmed.");
  }
}
