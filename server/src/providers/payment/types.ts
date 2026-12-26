export type PaymentProviderId = "manual_upi" | "gateway";

export interface CollectionIntentInput {
  paymentId: string;
  amountPaise: number;
  parentUserId: string;
}

export interface CollectionIntent {
  provider: PaymentProviderId;
  status: "pending";
  instructions: string;
}

export interface PaymentVerificationInput {
  paymentId: string;
  bankReference: string;
  verifiedByAdminId: string;
}

export interface PaymentProvider {
  readonly id: PaymentProviderId;
  createCollectionIntent(input: CollectionIntentInput): Promise<CollectionIntent>;
  verifyPayment(input: PaymentVerificationInput): Promise<never>;
  handleWebhook(payload: unknown, signature: string | undefined): Promise<never>;
  refund(paymentId: string, amountPaise: number): Promise<never>;
  initiatePayout(payoutId: string): Promise<never>;
}
