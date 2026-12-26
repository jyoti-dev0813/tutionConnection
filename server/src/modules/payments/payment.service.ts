import { randomBytes } from "node:crypto";
import QRCode from "qrcode";
import { withTransaction, query } from "../../database/pool.js";
import { getPaymentSettings } from "../settings/settings.service.js";
import { splitTuition } from "../../utils/money.js";
import { AppError } from "../../utils/http.js";
import { notifyAdmins, notifyUser } from "../notifications/notification.service.js";
import { writeAudit } from "../../utils/audit.js";
import { env } from "../../config/env.js";

function invoiceNumber() {
  return `TC-${new Date().toISOString().slice(0, 10).replaceAll("-", "")}-${randomBytes(3).toString("hex").toUpperCase()}`;
}

function paymentReference() {
  return `TCUPI${Date.now()}${randomBytes(2).toString("hex").toUpperCase()}`;
}

export async function createSubscriptionInvoice(assignmentId: string) {
  const assignment = await query<{
    id: string;
    monthly_fee_paise: number;
    teacher_user_id: string;
    parent_user_id: string;
    student_id: string;
    plan_id: string | null;
  }>(
    `SELECT ta.id, ta.monthly_fee_paise, ta.teacher_user_id, tr.parent_user_id, tr.student_id, tr.plan_id
     FROM teacher_assignments ta
     JOIN tuition_requests tr ON tr.id = ta.tuition_request_id
     WHERE ta.id = $1`,
    [assignmentId],
  );
  const row = assignment.rows[0];
  if (!row) {
    throw new AppError(404, "NOT_FOUND", "Assignment not found.");
  }

  const existing = await query(`SELECT id FROM subscriptions WHERE assignment_id = $1`, [assignmentId]);
  if (existing.rowCount) {
    return existing.rows[0];
  }

  const settings = await getPaymentSettings();
  const split = splitTuition(row.monthly_fee_paise, settings);
  const start = new Date();
  const end = new Date(start);
  end.setMonth(end.getMonth() + 1);

  return withTransaction(async (client) => {
    const subscription = await client.query<{ id: string }>(
      `INSERT INTO subscriptions (assignment_id, parent_user_id, teacher_user_id, student_id, plan_id, monthly_fee_paise, status)
       VALUES ($1, $2, $3, $4, $5, $6, 'pending_payment')
       RETURNING id`,
      [assignmentId, row.parent_user_id, row.teacher_user_id, row.student_id, row.plan_id, row.monthly_fee_paise],
    );
    const subscriptionId = subscription.rows[0]!.id;

    const invoice = await client.query<{ id: string }>(
      `INSERT INTO invoices (
         invoice_number, parent_user_id, assignment_id, billing_period_start, billing_period_end,
         gross_amount_paise, commission_paise, tax_paise, fee_paise, teacher_payable_paise, status, due_date
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 'issued', $4)
       RETURNING id`,
      [
        invoiceNumber(),
        row.parent_user_id,
        assignmentId,
        start.toISOString().slice(0, 10),
        end.toISOString().slice(0, 10),
        split.grossPaise,
        split.commissionPaise,
        split.taxPaise,
        split.feePaise,
        split.teacherPayablePaise,
      ],
    );

    const payment = await client.query<{ id: string }>(
      `INSERT INTO payments (parent_user_id, assignment_id, invoice_id, subscription_id, provider, gross_amount_paise, status, payment_reference)
       VALUES ($1, $2, $3, $4, 'manual_upi', $5, 'pending', $6)
       RETURNING id`,
      [row.parent_user_id, assignmentId, invoice.rows[0]!.id, subscriptionId, split.grossPaise, paymentReference()],
    );

    await client.query(`UPDATE invoices SET payment_id = $1 WHERE id = $2`, [payment.rows[0]!.id, invoice.rows[0]!.id]);
    await client.query(`UPDATE teacher_assignments SET subscription_id = $1 WHERE id = $2`, [subscriptionId, assignmentId]);
    return { subscriptionId, paymentId: payment.rows[0]!.id };
  });
}

export async function getPaymentInstructions(paymentId: string, parentUserId: string) {
  const payment = await query<{
    id: string;
    parent_user_id: string;
    gross_amount_paise: number;
    status: string;
    payment_reference: string;
    invoice_id: string;
  }>(`SELECT * FROM payments WHERE id = $1`, [paymentId]);
  const row = payment.rows[0];
  if (!row || row.parent_user_id !== parentUserId) {
    throw new AppError(404, "NOT_FOUND", "Payment not found.");
  }

  const settings = await getPaymentSettings();
  if (!settings.upiId) {
    throw new AppError(503, "UPI_NOT_CONFIGURED", "Payment instructions are not configured yet.");
  }

  const amount = (row.gross_amount_paise / 100).toFixed(2);
  const upiUri = `upi://pay?pa=${encodeURIComponent(settings.upiId)}&pn=${encodeURIComponent(settings.upiPayeeName ?? "TuitionConnect")}&am=${amount}&tn=${encodeURIComponent(row.payment_reference)}&cu=INR`;
  const qrDataUrl = settings.upiQrUrl || (await QRCode.toDataURL(upiUri, { margin: 1, width: 280 }));

  return {
    paymentId: row.id,
    amountPaise: row.gross_amount_paise,
    status: row.status,
    paymentReference: row.payment_reference,
    upiId: settings.upiId,
    payeeName: settings.upiPayeeName,
    qrDataUrl,
    upiUri,
    note: "Transfer the exact amount and upload the payment screenshot. The subscription activates only after admin verification against the bank record.",
  };
}

export async function submitPaymentProof(paymentId: string, parentUserId: string, fileId: string, note?: string) {
  const payment = await query<{ id: string; status: string; parent_user_id: string }>(
    `SELECT id, status, parent_user_id FROM payments WHERE id = $1`,
    [paymentId],
  );
  const row = payment.rows[0];
  if (!row || row.parent_user_id !== parentUserId) {
    throw new AppError(404, "NOT_FOUND", "Payment not found.");
  }
  if (!["pending", "awaiting_verification", "failed"].includes(row.status)) {
    throw new AppError(409, "PAYMENT_LOCKED", "This payment can no longer accept proof.");
  }

  await query(
    `INSERT INTO payment_proofs (payment_id, file_id, submitted_by, parent_note) VALUES ($1, $2, $3, $4)`,
    [paymentId, fileId, parentUserId, note ?? null],
  );
  await query(`UPDATE payments SET status = 'awaiting_verification', screenshot_file_id = $2 WHERE id = $1`, [paymentId, fileId]);
  await notifyAdmins("Payment verification needed", "A parent submitted UPI payment proof for review.", "payment");
  await notifyUser({
    userId: parentUserId,
    title: "Payment proof received",
    body: "Your payment proof was submitted. The subscription will activate only after admin verification.",
    category: "payment",
  });
}

export async function verifyPayment(paymentId: string, adminUserId: string, bankReference: string, approve: boolean, notes?: string) {
  if (!bankReference.trim()) {
    throw new AppError(400, "BANK_REFERENCE_REQUIRED", "Enter the bank or UPI transaction reference before verification.");
  }

  const payment = await query<{
    id: string;
    status: string;
    parent_user_id: string;
    assignment_id: string;
    invoice_id: string;
    subscription_id: string;
    gross_amount_paise: number;
  }>(`SELECT * FROM payments WHERE id = $1`, [paymentId]);
  const row = payment.rows[0];
  if (!row) {
    throw new AppError(404, "NOT_FOUND", "Payment not found.");
  }
  if (row.status === "verified") {
    throw new AppError(409, "ALREADY_VERIFIED", "This payment is already verified.");
  }
  if (row.status !== "awaiting_verification") {
    throw new AppError(409, "PROOF_REQUIRED", "Payment proof must be submitted before verification.");
  }

  if (!approve) {
    await query(
      `UPDATE payments SET status = 'failed', verified_by = $2, verified_at = now(), verification_notes = $3, bank_reference = $4 WHERE id = $1`,
      [paymentId, adminUserId, notes ?? "Rejected after review", bankReference],
    );
    await notifyUser({
      userId: row.parent_user_id,
      title: "Payment not verified",
      body: "Your payment could not be verified. Please check the transfer and submit proof again.",
      category: "payment",
    });
    await writeAudit(adminUserId, "payment.reject", "payment", paymentId, { bankReference });
    return;
  }

  const settings = await getPaymentSettings();
  const split = splitTuition(row.gross_amount_paise, settings);
  const assignment = await query<{ teacher_user_id: string }>(`SELECT teacher_user_id FROM teacher_assignments WHERE id = $1`, [
    row.assignment_id,
  ]);
  const teacherUserId = assignment.rows[0]?.teacher_user_id;
  if (!teacherUserId) {
    throw new AppError(409, "ASSIGNMENT_MISSING", "The related assignment is missing.");
  }

  await withTransaction(async (client) => {
    await client.query(
      `UPDATE payments
       SET status = 'verified', bank_reference = $2, verified_by = $3, verified_at = now(), verification_notes = $4
       WHERE id = $1`,
      [paymentId, bankReference, adminUserId, notes ?? "Verified against bank record"],
    );
    await client.query(`UPDATE invoices SET status = 'paid' WHERE id = $1`, [row.invoice_id]);
    await client.query(
      `UPDATE subscriptions
       SET status = 'active',
           starts_on = COALESCE(starts_on, CURRENT_DATE),
           ends_on = GREATEST(COALESCE(ends_on, CURRENT_DATE), CURRENT_DATE) + INTERVAL '1 month',
           grace_until = GREATEST(COALESCE(ends_on, CURRENT_DATE), CURRENT_DATE) + INTERVAL '1 month' + ($2 || ' days')::interval
       WHERE id = $1`,
      [row.subscription_id, String(settings.graceDays ?? 5)],
    );
    await client.query(
      `INSERT INTO platform_commissions (payment_id, invoice_id, commission_mode, commission_fixed_paise, commission_percent_bps, commission_amount_paise)
       VALUES ($1, $2, $3, $4, $5, $6)
       ON CONFLICT (payment_id) DO NOTHING`,
      [paymentId, row.invoice_id, settings.mode, settings.fixedPaise, settings.percentBps, split.commissionPaise],
    );
    await client.query(
      `INSERT INTO teacher_earnings (teacher_user_id, payment_id, subscription_id, gross_amount_paise, commission_paise, tax_paise, fee_paise, payable_paise, status)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'payable')
       ON CONFLICT (payment_id) DO NOTHING`,
      [
        teacherUserId,
        paymentId,
        row.subscription_id,
        split.grossPaise,
        split.commissionPaise,
        split.taxPaise,
        split.feePaise,
        split.teacherPayablePaise,
      ],
    );
    await client.query(
      `INSERT INTO teacher_payouts (teacher_user_id, payment_id, amount_paise, status)
       VALUES ($1, $2, $3, 'pending')`,
      [teacherUserId, paymentId, split.teacherPayablePaise],
    );

    const ledger = [
      ["parent_collection", split.grossPaise, "credit"],
      ["platform_commission", split.commissionPaise, "credit"],
      ["teacher_payable", split.teacherPayablePaise, "credit"],
    ] as const;
    for (const [type, amount, direction] of ledger) {
      await client.query(
        `INSERT INTO financial_ledger_entries (entry_type, payment_id, invoice_id, amount_paise, direction, memo, created_by)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [type, paymentId, row.invoice_id, amount, direction, "Verified manual UPI collection", adminUserId],
      );
    }
  });

  await notifyUser({
    userId: row.parent_user_id,
    title: "Payment verified",
    body: "Your tuition payment was verified and the subscription is now active.",
    category: "payment",
  });
  await notifyUser({
    userId: teacherUserId,
    title: "Subscription active",
    body: "A parent payment was verified. The assigned subscription is now active.",
    category: "payment",
  });
  await writeAudit(adminUserId, "payment.verify", "payment", paymentId, { bankReference, live: env.PAYMENTS_LIVE });
}

export async function createRenewalInvoice(subscriptionId: string, parentUserId: string) {
  const subscription = await query<{
    id: string;
    parent_user_id: string;
    assignment_id: string;
    monthly_fee_paise: number;
    status: string;
    ends_on: string | null;
  }>(`SELECT * FROM subscriptions WHERE id = $1`, [subscriptionId]);
  const row = subscription.rows[0];
  if (!row || row.parent_user_id !== parentUserId) {
    throw new AppError(404, "NOT_FOUND", "Subscription not found.");
  }
  if (!["active", "grace", "expired"].includes(row.status)) {
    throw new AppError(409, "RENEWAL_NOT_ALLOWED", "This subscription cannot be renewed yet.");
  }

  const openPayment = await query(
    `SELECT id FROM payments WHERE subscription_id = $1 AND status IN ('pending', 'awaiting_verification')`,
    [subscriptionId],
  );
  if (openPayment.rowCount) {
    throw new AppError(409, "PAYMENT_OPEN", "A payment is already waiting for this subscription.");
  }

  const settings = await getPaymentSettings();
  const split = splitTuition(row.monthly_fee_paise, settings);
  const start = row.ends_on ? new Date(row.ends_on) : new Date();
  const end = new Date(start);
  end.setMonth(end.getMonth() + 1);

  return withTransaction(async (client) => {
    const invoice = await client.query<{ id: string }>(
      `INSERT INTO invoices (
         invoice_number, parent_user_id, assignment_id, billing_period_start, billing_period_end,
         gross_amount_paise, commission_paise, tax_paise, fee_paise, teacher_payable_paise, status, due_date
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 'issued', $4)
       RETURNING id`,
      [
        invoiceNumber(),
        row.parent_user_id,
        row.assignment_id,
        start.toISOString().slice(0, 10),
        end.toISOString().slice(0, 10),
        split.grossPaise,
        split.commissionPaise,
        split.taxPaise,
        split.feePaise,
        split.teacherPayablePaise,
      ],
    );
    const payment = await client.query<{ id: string }>(
      `INSERT INTO payments (parent_user_id, assignment_id, invoice_id, subscription_id, provider, gross_amount_paise, status, payment_reference)
       VALUES ($1, $2, $3, $4, 'manual_upi', $5, 'pending', $6)
       RETURNING id`,
      [row.parent_user_id, row.assignment_id, invoice.rows[0]!.id, subscriptionId, split.grossPaise, paymentReference()],
    );
    await client.query(`UPDATE invoices SET payment_id = $1 WHERE id = $2`, [payment.rows[0]!.id, invoice.rows[0]!.id]);
    await client.query(`UPDATE subscriptions SET status = CASE WHEN status = 'active' THEN status ELSE 'pending_payment' END WHERE id = $1`, [subscriptionId]);
    return { paymentId: payment.rows[0]!.id, invoiceId: invoice.rows[0]!.id };
  });
}
