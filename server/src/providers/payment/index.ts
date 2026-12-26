import { env } from "../../config/env.js";
import { GatewayPaymentProvider } from "./gateway.provider.js";
import { ManualUpiPaymentProvider } from "./manual-upi.provider.js";
import type { PaymentProvider } from "./types.js";

export function getPaymentProvider(): PaymentProvider {
  if (env.PAYMENT_PROVIDER === "gateway") {
    return new GatewayPaymentProvider();
  }
  return new ManualUpiPaymentProvider();
}

export type { PaymentProvider } from "./types.js";
