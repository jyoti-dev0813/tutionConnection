import { AppError } from "../../utils/http.js";
import type { PaymentProvider } from "./types.js";

/** Placeholder for a future approved payment gateway. Not active in Phase 1. */
export class GatewayPaymentProvider implements PaymentProvider {
  readonly id = "gateway" as const;

  async createCollectionIntent(): Promise<never> {
    throw new AppError(501, "GATEWAY_NOT_CONFIGURED", "An approved payment gateway is not configured.");
  }

  async verifyPayment(): Promise<never> {
    throw new AppError(501, "GATEWAY_NOT_CONFIGURED", "An approved payment gateway is not configured.");
  }

  async handleWebhook(): Promise<never> {
    throw new AppError(501, "GATEWAY_NOT_CONFIGURED", "An approved payment gateway is not configured.");
  }

  async refund(): Promise<never> {
    throw new AppError(501, "GATEWAY_NOT_CONFIGURED", "An approved payment gateway is not configured.");
  }

  async initiatePayout(): Promise<never> {
    throw new AppError(501, "GATEWAY_NOT_CONFIGURED", "An approved payment gateway is not configured.");
  }
}
