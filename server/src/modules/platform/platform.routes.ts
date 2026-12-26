import { Router } from "express";
import { requireAuth, requireRole } from "../../middleware/auth.js";
import { query } from "../../database/pool.js";
import { AppError, routeParam } from "../../utils/http.js";
import { writeAudit } from "../../utils/audit.js";
import { parsePagination } from "../../utils/pagination.js";
import { notifyAdmins, notifyUser } from "../notifications/notification.service.js";
import { getAuthorizedFile, saveUploadedFile, streamStoredFile, uploadMiddleware } from "../files/file.service.js";
import {
  createRenewalInvoice,
  createSubscriptionInvoice,
  getPaymentInstructions,
  submitPaymentProof,
  verifyPayment,
} from "../payments/payment.service.js";
import { getVideoProvider } from "../../providers/video/jitsi.provider.js";
import { assertNoTeacherConflict } from "../lms/schedule.service.js";
import { getPaymentSettings } from "../settings/settings.service.js";
import PDFDocument from "pdfkit";
import { env } from "../../config/env.js";
import { validateBody } from "../../middleware/validate.js";
import {
  announcementSchema,
  assignmentApproveSchema,
  assignmentOfferSchema,
  assignmentReplaceSchema,
  attendanceSchema,
  availabilitySchema,
  cancelSchema,
  catalogItemSchema,
  childSchema,
  feedbackSchema,
  homeworkReviewSchema,
  homeworkSchema,
  homeworkSubmitSchema,
  materialSchema,
  messageSchema,
  offerResponseSchema,
  parentAvailabilitySchema,
  parentProfileSchema,
  paymentProofSchema,
  paymentVerifySchema,
  payoutPaySchema,
  planSchema,
  progressNotesSchema,
  qualificationSchema,
  refundSchema,
  requestReviewSchema,
  rescheduleReviewSchema,
  rescheduleSchema,
  scheduleMoveSchema,
  scheduleSchema,
  supportReplySchema,
  supportSchema,
  teacherProfileSchema,
  templateSchema,
  tuitionRequestSchema,
  userStatusSchema,
  verificationSchema,
} from "../../validators/platform.js";

export const filesRouter = Router();
export const parentApiRouter = Router();
export const teacherApiRouter = Router();
export const adminApiRouter = Router();
export const sharedApiRouter = Router();

function reportRange(queryParams: Record<string, unknown>) {
  return {
    from: String(queryParams.from ?? "1970-01-01"),
    to: String(queryParams.to ?? "2999-12-31"),
  };
}

async function refreshStudentProgress(studentId: string, assignmentId: string, subjectId: string | null, feedback: string | null) {
  const stats = await query<{ attendance_percent: string; average_marks: string; classes_completed: string }>(
    `SELECT
       COALESCE(AVG(CASE WHEN a.status='present' THEN 100 ELSE 0 END),0)::text AS attendance_percent,
       COALESCE(AVG(hs.marks),0)::text AS average_marks,
       COUNT(DISTINCT CASE WHEN cs.status='completed' THEN cs.id END)::text AS classes_completed
     FROM student_profiles sp
     LEFT JOIN class_schedules cs ON cs.student_id = sp.id
     LEFT JOIN attendance a ON a.class_schedule_id = cs.id
     LEFT JOIN homework h ON h.student_id = sp.id
     LEFT JOIN homework_submissions hs ON hs.homework_id = h.id
     WHERE sp.id=$1`,
    [studentId],
  );
  await query(
    `INSERT INTO student_progress (student_id, assignment_id, subject_id, period_month, attendance_percent, average_marks, classes_completed, teacher_feedback)
     VALUES ($1,$2,$3, date_trunc('month', CURRENT_DATE)::date, $4,$5,$6,$7)
     ON CONFLICT (student_id, subject_id, period_month)
     DO UPDATE SET assignment_id=EXCLUDED.assignment_id, attendance_percent=EXCLUDED.attendance_percent, average_marks=EXCLUDED.average_marks, classes_completed=EXCLUDED.classes_completed, teacher_feedback=EXCLUDED.teacher_feedback, updated_at=now()`,
    [
      studentId,
      assignmentId,
      subjectId,
      Number(stats.rows[0]?.attendance_percent ?? 0),
      Number(stats.rows[0]?.average_marks ?? 0),
      Number(stats.rows[0]?.classes_completed ?? 0),
      feedback,
    ],
  );
}

filesRouter.use(requireAuth);
parentApiRouter.use(requireAuth, requireRole("parent"));
teacherApiRouter.use(requireAuth, requireRole("teacher"));
adminApiRouter.use(requireAuth, requireRole("admin"));
sharedApiRouter.use(requireAuth);

filesRouter.post("/upload", uploadMiddleware.single("file"), async (req, res, next) => {
  try {
    const purpose = String(req.body.purpose ?? "general");
    const file = await saveUploadedFile(req, purpose);
    res.status(201).json({ file });
  } catch (error) {
    next(error);
  }
});

filesRouter.get("/:id", async (req, res, next) => {
  try {
    const file = await getAuthorizedFile(req.params.id, req.authUser!.id, req.authUser!.role);
    res.setHeader("Content-Type", file.mime_type);
    res.setHeader("Content-Disposition", `inline; filename="${file.original_name}"`);
    (await streamStoredFile(file.stored_name)).pipe(res);
  } catch (error) {
    next(error);
  }
});

parentApiRouter.get("/profile", async (req, res, next) => {
  try {
    const result = await query(
      `SELECT u.full_name, u.email, u.phone, p.city, p.address_line
       FROM users u JOIN parent_profiles p ON p.user_id = u.id WHERE u.id = $1`,
      [req.authUser!.id],
    );
    res.json({ profile: result.rows[0] });
  } catch (error) {
    next(error);
  }
});

parentApiRouter.put("/profile", validateBody(parentProfileSchema), async (req, res, next) => {
  try {
    await query(`UPDATE users SET full_name = $2, phone = $3 WHERE id = $1`, [
      req.authUser!.id,
      req.body.fullName,
      req.body.phone ?? null,
    ]);
    await query(`UPDATE parent_profiles SET city = $2, address_line = $3 WHERE user_id = $1`, [
      req.authUser!.id,
      req.body.city ?? null,
      req.body.addressLine ?? null,
    ]);
    res.json({ ok: true });
  } catch (error) {
    next(error);
  }
});

parentApiRouter.get("/children", async (req, res, next) => {
  try {
    const result = await query(
      `SELECT sp.*, cl.name AS class_name
       FROM student_profiles sp
       LEFT JOIN class_levels cl ON cl.id = sp.class_level_id
       WHERE sp.parent_user_id = $1
       ORDER BY sp.created_at DESC`,
      [req.authUser!.id],
    );
    res.json({ children: result.rows });
  } catch (error) {
    next(error);
  }
});

parentApiRouter.post("/children", validateBody(childSchema), async (req, res, next) => {
  try {
    const result = await query(
      `INSERT INTO student_profiles (parent_user_id, full_name, date_of_birth, grade_level, school_name, notes, class_level_id, preferred_subjects, availability_notes)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *`,
      [
        req.authUser!.id,
        req.body.fullName,
        req.body.dateOfBirth || null,
        req.body.gradeLevel || null,
        req.body.schoolName || null,
        req.body.notes || null,
        req.body.classLevelId || null,
        req.body.preferredSubjects || null,
        req.body.availabilityNotes || null,
      ],
    );
    res.status(201).json({ child: result.rows[0] });
  } catch (error) {
    next(error);
  }
});

parentApiRouter.put("/children/:id", validateBody(childSchema), async (req, res, next) => {
  try {
    const result = await query(
      `UPDATE student_profiles
       SET full_name=$3, date_of_birth=$4, grade_level=$5, school_name=$6, notes=$7, class_level_id=$8, preferred_subjects=$9, availability_notes=$10
       WHERE id=$1 AND parent_user_id=$2 RETURNING *`,
      [
        req.params.id,
        req.authUser!.id,
        req.body.fullName,
        req.body.dateOfBirth || null,
        req.body.gradeLevel || null,
        req.body.schoolName || null,
        req.body.notes || null,
        req.body.classLevelId || null,
        req.body.preferredSubjects || null,
        req.body.availabilityNotes || null,
      ],
    );
    if (!result.rowCount) throw new AppError(404, "NOT_FOUND", "Student not found.");
    res.json({ child: result.rows[0] });
  } catch (error) {
    next(error);
  }
});

parentApiRouter.get("/tuition-requests", async (req, res, next) => {
  try {
    const result = await query(
      `SELECT tr.*, sp.full_name AS student_name, s.name AS subject_name, cl.name AS class_name
       FROM tuition_requests tr
       JOIN student_profiles sp ON sp.id = tr.student_id
       JOIN subjects s ON s.id = tr.subject_id
       LEFT JOIN class_levels cl ON cl.id = tr.class_level_id
       WHERE tr.parent_user_id = $1
       ORDER BY tr.created_at DESC`,
      [req.authUser!.id],
    );
    res.json({ requests: result.rows });
  } catch (error) {
    next(error);
  }
});

parentApiRouter.post("/tuition-requests", validateBody(tuitionRequestSchema), async (req, res, next) => {
  try {
    const student = await query(`SELECT id FROM student_profiles WHERE id=$1 AND parent_user_id=$2`, [
      req.body.studentId,
      req.authUser!.id,
    ]);
    if (!student.rowCount) throw new AppError(403, "FORBIDDEN", "You can only request tuition for your own child.");
    const result = await query(
      `INSERT INTO tuition_requests (parent_user_id, student_id, subject_id, class_level_id, preferred_schedule, preferred_timing, preferred_teacher_id, monthly_budget_paise, notes, plan_id, status)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,'submitted') RETURNING *`,
      [
        req.authUser!.id,
        req.body.studentId,
        req.body.subjectId,
        req.body.classLevelId || null,
        req.body.preferredSchedule || null,
        req.body.preferredTiming || null,
        req.body.preferredTeacherId || null,
        req.body.monthlyBudgetPaise || null,
        req.body.notes || null,
        req.body.planId || null,
      ],
    );
    await notifyAdmins("New tuition request", "A parent submitted a tuition request for review.", "request");
    res.status(201).json({ request: result.rows[0] });
  } catch (error) {
    next(error);
  }
});

parentApiRouter.get("/verified-teachers", async (_req, res, next) => {
  try {
    const result = await query(
      `SELECT u.id, u.full_name, tp.headline, tp.experience_years, tp.qualification_summary
       FROM users u JOIN teacher_profiles tp ON tp.user_id = u.id
       WHERE tp.verification_status='verified' AND u.status='active'
       ORDER BY u.full_name`,
    );
    res.json({ teachers: result.rows });
  } catch (error) {
    next(error);
  }
});

parentApiRouter.get("/teachers", async (req, res, next) => {
  try {
    const result = await query(
      `SELECT ta.id AS assignment_id, ta.status, ta.monthly_fee_paise, u.full_name, u.id AS teacher_user_id,
              tp.headline, tp.bio, tp.experience_years, tp.verification_status, tp.qualification_summary,
              sp.full_name AS student_name, s.name AS subject_name
       FROM teacher_assignments ta
       JOIN tuition_requests tr ON tr.id = ta.tuition_request_id
       JOIN users u ON u.id = ta.teacher_user_id
       JOIN teacher_profiles tp ON tp.user_id = u.id
       JOIN student_profiles sp ON sp.id = tr.student_id
       JOIN subjects s ON s.id = tr.subject_id
       WHERE tr.parent_user_id = $1
       ORDER BY ta.created_at DESC`,
      [req.authUser!.id],
    );
    res.json({ teachers: result.rows });
  } catch (error) {
    next(error);
  }
});

parentApiRouter.post("/subscriptions/:id/renew", async (req, res, next) => {
  try {
    const created = await createRenewalInvoice(req.params.id, req.authUser!.id);
    res.status(201).json(created);
  } catch (error) {
    next(error);
  }
});

parentApiRouter.get("/availability", async (req, res, next) => {
  try {
    const result = await query(
      `SELECT sa.* FROM student_availability sa
       JOIN student_profiles sp ON sp.id = sa.student_id
       WHERE sp.parent_user_id=$1
       ORDER BY sa.weekday, sa.start_time`,
      [req.authUser!.id],
    );
    res.json({ slots: result.rows });
  } catch (error) {
    next(error);
  }
});

parentApiRouter.post("/availability", validateBody(parentAvailabilitySchema), async (req, res, next) => {
  try {
    const student = await query(`SELECT id FROM student_profiles WHERE id=$1 AND parent_user_id=$2`, [
      req.body.studentId,
      req.authUser!.id,
    ]);
    if (!student.rowCount) throw new AppError(403, "FORBIDDEN", "You can only set availability for your own child.");
    const result = await query(
      `INSERT INTO student_availability (student_id, weekday, start_time, end_time) VALUES ($1,$2,$3,$4) RETURNING *`,
      [req.body.studentId, req.body.weekday, req.body.startTime, req.body.endTime],
    );
    res.status(201).json({ slot: result.rows[0] });
  } catch (error) {
    next(error);
  }
});

parentApiRouter.get("/subscriptions", async (req, res, next) => {
  try {
    const result = await query(
      `SELECT sub.*, sp.full_name AS student_name, u.full_name AS teacher_name
       FROM subscriptions sub
       JOIN student_profiles sp ON sp.id = sub.student_id
       JOIN users u ON u.id = sub.teacher_user_id
       WHERE sub.parent_user_id = $1
       ORDER BY sub.created_at DESC`,
      [req.authUser!.id],
    );
    res.json({ subscriptions: result.rows });
  } catch (error) {
    next(error);
  }
});

parentApiRouter.get("/payments", async (req, res, next) => {
  try {
    const result = await query(
      `SELECT p.*, i.invoice_number, i.status AS invoice_status
       FROM payments p
       LEFT JOIN invoices i ON i.id = p.invoice_id
       WHERE p.parent_user_id = $1
       ORDER BY p.created_at DESC`,
      [req.authUser!.id],
    );
    res.json({ payments: result.rows });
  } catch (error) {
    next(error);
  }
});

parentApiRouter.get("/payments/:id/instructions", async (req, res, next) => {
  try {
    res.json(await getPaymentInstructions(req.params.id, req.authUser!.id));
  } catch (error) {
    next(error);
  }
});

parentApiRouter.post("/payments/:id/proof", validateBody(paymentProofSchema), async (req, res, next) => {
  try {
    await submitPaymentProof(routeParam(req.params.id), req.authUser!.id, req.body.fileId, req.body.note);
    res.json({ ok: true });
  } catch (error) {
    next(error);
  }
});

parentApiRouter.get("/invoices", async (req, res, next) => {
  try {
    const result = await query(`SELECT * FROM invoices WHERE parent_user_id=$1 ORDER BY created_at DESC`, [req.authUser!.id]);
    res.json({ invoices: result.rows });
  } catch (error) {
    next(error);
  }
});

parentApiRouter.get("/invoices/:id/pdf", async (req, res, next) => {
  try {
    const invoice = await query(
      `SELECT i.*, sp.full_name AS student_name, u.full_name AS teacher_name
       FROM invoices i
       LEFT JOIN teacher_assignments ta ON ta.id = i.assignment_id
       LEFT JOIN tuition_requests tr ON tr.id = ta.tuition_request_id
       LEFT JOIN student_profiles sp ON sp.id = tr.student_id
       LEFT JOIN users u ON u.id = ta.teacher_user_id
       WHERE i.id=$1 AND i.parent_user_id=$2`,
      [req.params.id, req.authUser!.id],
    );
    if (!invoice.rowCount) throw new AppError(404, "NOT_FOUND", "Invoice not found.");
    const row = invoice.rows[0]!;
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `attachment; filename="${row.invoice_number}.pdf"`);
    const doc = new PDFDocument();
    doc.pipe(res);
    doc.fontSize(18).text("TuitionConnect Invoice");
    doc.moveDown();
    doc.fontSize(12).text(`Invoice: ${row.invoice_number}`);
    doc.text(`Student: ${row.student_name || "Student"}`);
    doc.text(`Teacher: ${row.teacher_name || "Teacher"}`);
    doc.text(`Period: ${row.billing_period_start} to ${row.billing_period_end}`);
    doc.text(`Gross: ${(Number(row.gross_amount_paise) / 100).toFixed(2)} INR`);
    doc.text(`Commission: ${(Number(row.commission_paise) / 100).toFixed(2)} INR`);
    doc.text(`Teacher payable: ${(Number(row.teacher_payable_paise) / 100).toFixed(2)} INR`);
    doc.text(`Status: ${row.status}`);
    doc.end();
  } catch (error) {
    next(error);
  }
});

parentApiRouter.post("/feedback", validateBody(feedbackSchema), async (req, res, next) => {
  try {
    const assignment = await query(
      `SELECT ta.id, ta.teacher_user_id FROM teacher_assignments ta
       JOIN tuition_requests tr ON tr.id = ta.tuition_request_id
       WHERE ta.id=$1 AND tr.parent_user_id=$2 AND ta.status='admin_approved'`,
      [req.body.assignmentId, req.authUser!.id],
    );
    if (!assignment.rowCount) throw new AppError(403, "FORBIDDEN", "You can only review your assigned teacher.");
    await query(
      `INSERT INTO teacher_feedback (assignment_id, parent_user_id, teacher_user_id, rating, comment)
       VALUES ($1,$2,$3,$4,$5)
       ON CONFLICT (assignment_id, parent_user_id) DO UPDATE SET rating=EXCLUDED.rating, comment=EXCLUDED.comment`,
      [req.body.assignmentId, req.authUser!.id, assignment.rows[0]!.teacher_user_id, req.body.rating, req.body.comment ?? null],
    );
    res.json({ ok: true });
  } catch (error) {
    next(error);
  }
});

teacherApiRouter.get("/profile", async (req, res, next) => {
  try {
    const profile = await query(`SELECT tp.*, u.full_name, u.email, u.phone FROM teacher_profiles tp JOIN users u ON u.id = tp.user_id WHERE tp.user_id=$1`, [req.authUser!.id]);
    const subjects = await query(
      `SELECT s.id, s.name FROM teacher_subjects ts JOIN teacher_profiles tp ON tp.id = ts.teacher_profile_id JOIN subjects s ON s.id = ts.subject_id WHERE tp.user_id=$1`,
      [req.authUser!.id],
    );
    const classes = await query(
      `SELECT cl.id, cl.name FROM teacher_class_levels tcl JOIN teacher_profiles tp ON tp.id = tcl.teacher_profile_id JOIN class_levels cl ON cl.id = tcl.class_level_id WHERE tp.user_id=$1`,
      [req.authUser!.id],
    );
    const qualifications = await query(
      `SELECT tq.* FROM teacher_qualifications tq JOIN teacher_profiles tp ON tp.id = tq.teacher_profile_id WHERE tp.user_id=$1 ORDER BY tq.created_at DESC`,
      [req.authUser!.id],
    );
    res.json({ profile: profile.rows[0], subjects: subjects.rows, classLevels: classes.rows, qualifications: qualifications.rows });
  } catch (error) {
    next(error);
  }
});

teacherApiRouter.put("/profile", validateBody(teacherProfileSchema), async (req, res, next) => {
  try {
    await query(`UPDATE users SET full_name=$2, phone=$3 WHERE id=$1`, [req.authUser!.id, req.body.fullName, req.body.phone ?? null]);
    await query(
      `UPDATE teacher_profiles SET headline=$2, bio=$3, experience_years=$4, qualification_summary=$5, city=$6, languages=$7 WHERE user_id=$1`,
      [req.authUser!.id, req.body.headline ?? null, req.body.bio ?? null, req.body.experienceYears ?? null, req.body.qualificationSummary ?? null, req.body.city ?? null, req.body.languages ?? null],
    );
    const profile = await query<{ id: string }>(`SELECT id FROM teacher_profiles WHERE user_id=$1`, [req.authUser!.id]);
    if (Array.isArray(req.body.subjectIds)) {
      await query(`DELETE FROM teacher_subjects WHERE teacher_profile_id=$1`, [profile.rows[0]!.id]);
      for (const subjectId of req.body.subjectIds) {
        await query(`INSERT INTO teacher_subjects (teacher_profile_id, subject_id) VALUES ($1,$2) ON CONFLICT DO NOTHING`, [profile.rows[0]!.id, subjectId]);
      }
    }
    if (Array.isArray(req.body.classLevelIds)) {
      await query(`DELETE FROM teacher_class_levels WHERE teacher_profile_id=$1`, [profile.rows[0]!.id]);
      for (const classLevelId of req.body.classLevelIds) {
        await query(`INSERT INTO teacher_class_levels (teacher_profile_id, class_level_id) VALUES ($1,$2) ON CONFLICT DO NOTHING`, [profile.rows[0]!.id, classLevelId]);
      }
    }
    res.json({ ok: true });
  } catch (error) {
    next(error);
  }
});

teacherApiRouter.post("/qualifications", validateBody(qualificationSchema), async (req, res, next) => {
  try {
    const profile = await query<{ id: string }>(`SELECT id FROM teacher_profiles WHERE user_id=$1`, [req.authUser!.id]);
    const result = await query(
      `INSERT INTO teacher_qualifications (teacher_profile_id, title, institution, year_completed, document_url, file_id)
       VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`,
      [profile.rows[0]!.id, req.body.title, req.body.institution ?? null, req.body.yearCompleted ?? null, req.body.documentUrl ?? null, req.body.fileId ?? null],
    );
    res.status(201).json({ qualification: result.rows[0] });
  } catch (error) {
    next(error);
  }
});

teacherApiRouter.post("/verification/submit", async (req, res, next) => {
  try {
    await query(`UPDATE teacher_profiles SET verification_status='pending' WHERE user_id=$1`, [req.authUser!.id]);
    await notifyAdmins("Teacher verification submitted", "A teacher submitted qualifications for review.", "verification");
    res.json({ ok: true });
  } catch (error) {
    next(error);
  }
});

teacherApiRouter.get("/availability", async (req, res, next) => {
  try {
    const result = await query(`SELECT * FROM teacher_availability WHERE teacher_user_id=$1 ORDER BY weekday, start_time`, [req.authUser!.id]);
    res.json({ slots: result.rows });
  } catch (error) {
    next(error);
  }
});

teacherApiRouter.post("/availability", validateBody(availabilitySchema), async (req, res, next) => {
  try {
    const result = await query(
      `INSERT INTO teacher_availability (teacher_user_id, weekday, start_time, end_time) VALUES ($1,$2,$3,$4) RETURNING *`,
      [req.authUser!.id, req.body.weekday, req.body.startTime, req.body.endTime],
    );
    res.status(201).json({ slot: result.rows[0] });
  } catch (error) {
    next(error);
  }
});

teacherApiRouter.get("/offers", async (req, res, next) => {
  try {
    const result = await query(
      `SELECT ta.*, sp.full_name AS student_name, s.name AS subject_name
       FROM teacher_assignments ta
       JOIN tuition_requests tr ON tr.id = ta.tuition_request_id
       JOIN student_profiles sp ON sp.id = tr.student_id
       JOIN subjects s ON s.id = tr.subject_id
       WHERE ta.teacher_user_id=$1
       ORDER BY ta.created_at DESC`,
      [req.authUser!.id],
    );
    res.json({ offers: result.rows });
  } catch (error) {
    next(error);
  }
});

teacherApiRouter.post("/offers/:id/respond", validateBody(offerResponseSchema), async (req, res, next) => {
  try {
    const status = req.body.accept ? "accepted" : "rejected";
    const result = await query(
      `UPDATE teacher_assignments SET status=$3, teacher_responded_at=now()
       WHERE id=$1 AND teacher_user_id=$2 AND status='offered' RETURNING *`,
      [req.params.id, req.authUser!.id, status],
    );
    if (!result.rowCount) throw new AppError(404, "NOT_FOUND", "Offer not found.");
    await notifyAdmins("Teacher responded to an offer", `A teacher ${status} an assignment offer.`, "assignment");
    res.json({ offer: result.rows[0] });
  } catch (error) {
    next(error);
  }
});

teacherApiRouter.get("/students", async (req, res, next) => {
  try {
    const result = await query(
      `SELECT ta.id AS assignment_id, sp.*, s.name AS subject_name, sub.status AS subscription_status, sp.parent_user_id, cl.name AS class_name
       FROM teacher_assignments ta
       JOIN tuition_requests tr ON tr.id = ta.tuition_request_id
       JOIN student_profiles sp ON sp.id = tr.student_id
       JOIN subjects s ON s.id = tr.subject_id
       LEFT JOIN class_levels cl ON cl.id = sp.class_level_id
       LEFT JOIN subscriptions sub ON sub.assignment_id = ta.id
       WHERE ta.teacher_user_id=$1 AND ta.status='admin_approved'
       ORDER BY sp.full_name`,
      [req.authUser!.id],
    );
    res.json({ students: result.rows });
  } catch (error) {
    next(error);
  }
});

teacherApiRouter.put("/progress/:studentId", validateBody(progressNotesSchema), async (req, res, next) => {
  try {
    const assignment = await query<{ id: string; subject_id: string }>(
      `SELECT ta.id, tr.subject_id
       FROM teacher_assignments ta
       JOIN tuition_requests tr ON tr.id = ta.tuition_request_id
       WHERE tr.student_id=$1 AND ta.teacher_user_id=$2 AND ta.status='admin_approved'
       ORDER BY ta.created_at DESC LIMIT 1`,
      [req.params.studentId, req.authUser!.id],
    );
    if (!assignment.rowCount) throw new AppError(403, "FORBIDDEN", "You can update progress only for assigned students.");
    await refreshStudentProgress(routeParam(req.params.studentId), assignment.rows[0]!.id, assignment.rows[0]!.subject_id, req.body.teacherFeedback ?? null);
    await query(
      `UPDATE student_progress SET improvement_notes=$3, updated_at=now()
       WHERE student_id=$1 AND subject_id=$2 AND period_month=date_trunc('month', CURRENT_DATE)::date`,
      [req.params.studentId, assignment.rows[0]!.subject_id, req.body.improvementNotes ?? null],
    );
    res.json({ ok: true });
  } catch (error) {
    next(error);
  }
});

teacherApiRouter.get("/analytics", async (req, res, next) => {
  try {
    const students = await query<{ count: string }>(
      `SELECT count(*)::text AS count FROM teacher_assignments WHERE teacher_user_id=$1 AND status='admin_approved'`,
      [req.authUser!.id],
    );
    const classes = await query<{ conducted: string; cancelled: string }>(
      `SELECT
         count(*) FILTER (WHERE status='completed')::text AS conducted,
         count(*) FILTER (WHERE status='cancelled')::text AS cancelled
       FROM class_schedules WHERE teacher_user_id=$1`,
      [req.authUser!.id],
    );
    const attendance = await query<{ percent: string }>(
      `SELECT COALESCE(AVG(CASE WHEN a.status='present' THEN 100 ELSE 0 END),0)::text AS percent
       FROM attendance a JOIN class_schedules cs ON cs.id = a.class_schedule_id
       WHERE cs.teacher_user_id=$1`,
      [req.authUser!.id],
    );
    const rating = await query<{ rating: string }>(
      `SELECT COALESCE(AVG(rating),0)::text AS rating FROM teacher_feedback WHERE teacher_user_id=$1`,
      [req.authUser!.id],
    );
    const active = await query<{ count: string }>(
      `SELECT count(*)::text AS count
       FROM teacher_assignments ta
       JOIN subscriptions s ON s.assignment_id = ta.id
       WHERE ta.teacher_user_id=$1 AND ta.status='admin_approved' AND s.status IN ('active','grace')`,
      [req.authUser!.id],
    );
    const monthlyEarnings = await query<{ sum: string }>(
      `SELECT COALESCE(SUM(payable_paise),0)::text AS sum
       FROM teacher_earnings
       WHERE teacher_user_id=$1 AND created_at >= date_trunc('month', CURRENT_DATE)`,
      [req.authUser!.id],
    );
    res.json({
      assignedStudents: Number(students.rows[0]?.count ?? 0),
      activeStudents: Number(active.rows[0]?.count ?? 0),
      classesConducted: Number(classes.rows[0]?.conducted ?? 0),
      classesCancelled: Number(classes.rows[0]?.cancelled ?? 0),
      attendancePercent: Number(attendance.rows[0]?.percent ?? 0),
      monthlyEarningsPaise: Number(monthlyEarnings.rows[0]?.sum ?? 0),
      rating: Number(rating.rows[0]?.rating ?? 0),
    });
  } catch (error) {
    next(error);
  }
});

teacherApiRouter.get("/earnings", async (req, res, next) => {
  try {
    const earnings = await query(`SELECT * FROM teacher_earnings WHERE teacher_user_id=$1 ORDER BY created_at DESC`, [req.authUser!.id]);
    const payouts = await query(`SELECT * FROM teacher_payouts WHERE teacher_user_id=$1 ORDER BY created_at DESC`, [req.authUser!.id]);
    res.json({ earnings: earnings.rows, payouts: payouts.rows });
  } catch (error) {
    next(error);
  }
});

async function listSchedules(userId: string, role: string) {
  if (role === "teacher") {
    return query(
      `SELECT cs.*, sp.full_name AS student_name, sp.parent_user_id, vs.room_name, vs.status AS video_status
       FROM class_schedules cs
       JOIN student_profiles sp ON sp.id = cs.student_id
       LEFT JOIN video_sessions vs ON vs.class_schedule_id = cs.id
       WHERE cs.teacher_user_id=$1
       ORDER BY cs.starts_at`,
      [userId],
    );
  }
  if (role === "parent") {
    return query(
      `SELECT cs.*, sp.full_name AS student_name, u.full_name AS teacher_name, vs.room_name, vs.status AS video_status
       FROM class_schedules cs
       JOIN student_profiles sp ON sp.id = cs.student_id
       JOIN users u ON u.id = cs.teacher_user_id
       LEFT JOIN video_sessions vs ON vs.class_schedule_id = cs.id
       WHERE sp.parent_user_id=$1
       ORDER BY cs.starts_at`,
      [userId],
    );
  }
  return query(
    `SELECT cs.*, sp.full_name AS student_name, u.full_name AS teacher_name, vs.room_name
     FROM class_schedules cs
     JOIN student_profiles sp ON sp.id = cs.student_id
     JOIN users u ON u.id = cs.teacher_user_id
     LEFT JOIN video_sessions vs ON vs.class_schedule_id = cs.id
     ORDER BY cs.starts_at DESC`,
  );
}

sharedApiRouter.get("/schedules", async (req, res, next) => {
  try {
    const result = await listSchedules(req.authUser!.id, req.authUser!.role);
    res.json({ schedules: result.rows });
  } catch (error) {
    next(error);
  }
});

teacherApiRouter.post("/schedules", validateBody(scheduleSchema), async (req, res, next) => {
  try {
    const assignment = await query<{ id: string; student_id: string }>(
      `SELECT ta.id, tr.student_id
       FROM teacher_assignments ta
       JOIN tuition_requests tr ON tr.id = ta.tuition_request_id
       JOIN subscriptions sub ON sub.assignment_id = ta.id
       WHERE ta.id=$1 AND ta.teacher_user_id=$2 AND ta.status='admin_approved' AND sub.status IN ('active','grace')`,
      [req.body.assignmentId, req.authUser!.id],
    );
    if (!assignment.rowCount) throw new AppError(403, "FORBIDDEN", "You can schedule classes only for active assigned students.");
    const weeks = req.body.recurrenceRule === "weekly" ? 4 : 1;
    let firstId = "";
    for (let week = 0; week < weeks; week += 1) {
      const startsAt = new Date(new Date(req.body.startsAt).getTime() + week * 7 * 24 * 3600_000).toISOString();
      const endsAt = new Date(new Date(req.body.endsAt).getTime() + week * 7 * 24 * 3600_000).toISOString();
      await assertNoTeacherConflict(req.authUser!.id, startsAt, endsAt);
      const schedule = await query<{ id: string }>(
        `INSERT INTO class_schedules (assignment_id, teacher_user_id, student_id, starts_at, ends_at, title, duration_minutes, recurrence_rule)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id`,
        [req.body.assignmentId, req.authUser!.id, assignment.rows[0]!.student_id, startsAt, endsAt, req.body.title ?? "Tuition class", req.body.durationMinutes ?? 60, req.body.recurrenceRule ?? null],
      );
      if (!firstId) firstId = schedule.rows[0]!.id;
    }
    const parent = await query<{ parent_user_id: string }>(
      `SELECT tr.parent_user_id FROM teacher_assignments ta JOIN tuition_requests tr ON tr.id = ta.tuition_request_id WHERE ta.id=$1`,
      [req.body.assignmentId],
    );
    await notifyUser({ userId: parent.rows[0]!.parent_user_id, title: "Class scheduled", body: "A new class has been added to the timetable.", category: "class" });
    res.status(201).json({ scheduleId: firstId });
  } catch (error) {
    next(error);
  }
});

sharedApiRouter.post("/schedules/:id/cancel", validateBody(cancelSchema), async (req, res, next) => {
  try {
    const schedule = await query<{ id: string; teacher_user_id: string; student_id: string }>(`SELECT * FROM class_schedules WHERE id=$1`, [req.params.id]);
    const row = schedule.rows[0];
    if (!row) throw new AppError(404, "NOT_FOUND", "Class not found.");
    if (req.authUser!.role !== "admin" && row.teacher_user_id !== req.authUser!.id) {
      throw new AppError(403, "FORBIDDEN", "You cannot cancel this class.");
    }
    await query(`UPDATE class_schedules SET status='cancelled', cancelled_reason=$2 WHERE id=$1`, [req.params.id, req.body.reason ?? null]);
    await query(`UPDATE video_sessions SET status='cancelled' WHERE class_schedule_id=$1`, [req.params.id]);
    res.json({ ok: true });
  } catch (error) {
    next(error);
  }
});

sharedApiRouter.post("/schedules/:id/reschedule", validateBody(rescheduleSchema), async (req, res, next) => {
  try {
    const schedule = await query<{ teacher_user_id: string; parent_user_id: string }>(
      `SELECT cs.teacher_user_id, sp.parent_user_id
       FROM class_schedules cs JOIN student_profiles sp ON sp.id = cs.student_id
       WHERE cs.id=$1`,
      [req.params.id],
    );
    const row = schedule.rows[0];
    const allowed = Boolean(row) && (req.authUser!.role === "admin" || row!.teacher_user_id === req.authUser!.id || row!.parent_user_id === req.authUser!.id);
    if (!allowed) throw new AppError(403, "FORBIDDEN", "You can request a reschedule only for your own class.");
    await query(
      `INSERT INTO reschedule_requests (class_schedule_id, requested_by, proposed_starts_at, proposed_ends_at, reason)
       VALUES ($1,$2,$3,$4,$5)`,
      [req.params.id, req.authUser!.id, req.body.startsAt, req.body.endsAt, req.body.reason ?? null],
    );
    await notifyAdmins("Reschedule request", "A class reschedule request needs review.", "class");
    res.status(201).json({ ok: true });
  } catch (error) {
    next(error);
  }
});

sharedApiRouter.post("/schedules/:id/join", async (req, res, next) => {
  try {
    const schedule = await query<{
      id: string;
      teacher_user_id: string;
      student_id: string;
      parent_user_id: string;
      status: string;
    }>(
      `SELECT cs.*, sp.parent_user_id
       FROM class_schedules cs
       JOIN student_profiles sp ON sp.id = cs.student_id
       WHERE cs.id=$1`,
      [req.params.id],
    );
    const row = schedule.rows[0];
    if (!row || row.status === "cancelled") throw new AppError(404, "NOT_FOUND", "Class not found.");
    const allowed =
      req.authUser!.role === "admin" ||
      row.teacher_user_id === req.authUser!.id ||
      row.parent_user_id === req.authUser!.id;
    if (!allowed) throw new AppError(403, "FORBIDDEN", "You cannot join this classroom.");

    let session = await query<{ room_name: string }>(`SELECT room_name FROM video_sessions WHERE class_schedule_id=$1`, [row.id]);
    if (!session.rowCount) {
      const created = await getVideoProvider().createProtectedRoom({
        classScheduleId: row.id,
        teacherUserId: row.teacher_user_id,
        parentUserId: row.parent_user_id,
      });
      await query(
        `INSERT INTO video_sessions (class_schedule_id, provider, room_name, status, started_at)
         VALUES ($1,'jitsi',$2,'live', now())
         ON CONFLICT (class_schedule_id) DO NOTHING`,
        [row.id, created.roomName],
      );
      session = await query<{ room_name: string }>(`SELECT room_name FROM video_sessions WHERE class_schedule_id=$1`, [row.id]);
    }

    await query(
      `INSERT INTO attendance (class_schedule_id, user_id, role_code, joined_at, status)
       VALUES ($1,$2,$3, now(), 'present')
       ON CONFLICT (class_schedule_id, user_id) DO UPDATE SET joined_at = COALESCE(attendance.joined_at, now()), status='present'`,
      [row.id, req.authUser!.id, req.authUser!.role === "teacher" ? "teacher" : "parent"],
    );

    const roomName = session.rows[0]!.room_name;
    res.json({ roomName, joinUrl: `https://${env.JITSI_DOMAIN}/${roomName}` });
  } catch (error) {
    next(error);
  }
});

teacherApiRouter.post("/schedules/:id/attendance", validateBody(attendanceSchema), async (req, res, next) => {
  try {
    const schedule = await query(`SELECT id FROM class_schedules WHERE id=$1 AND teacher_user_id=$2`, [req.params.id, req.authUser!.id]);
    if (!schedule.rowCount) throw new AppError(403, "FORBIDDEN", "You can record attendance only for your classes.");
    await query(
      `INSERT INTO attendance (class_schedule_id, user_id, role_code, status)
       VALUES ($1,$2,'parent',$3)
       ON CONFLICT (class_schedule_id, user_id) DO UPDATE SET status=EXCLUDED.status`,
      [req.params.id, req.body.userId, req.body.status],
    );
    if (req.body.complete) {
      await query(`UPDATE class_schedules SET status='completed' WHERE id=$1`, [req.params.id]);
      await query(`UPDATE video_sessions SET status='ended', ended_at=now() WHERE class_schedule_id=$1`, [req.params.id]);
    }
    res.json({ ok: true });
  } catch (error) {
    next(error);
  }
});

sharedApiRouter.get("/attendance", async (req, res, next) => {
  try {
    const result =
      req.authUser!.role === "teacher"
        ? await query(
            `SELECT a.*, cs.starts_at, sp.full_name AS student_name
             FROM attendance a JOIN class_schedules cs ON cs.id = a.class_schedule_id
             JOIN student_profiles sp ON sp.id = cs.student_id
             WHERE cs.teacher_user_id=$1 ORDER BY cs.starts_at DESC`,
            [req.authUser!.id],
          )
        : await query(
            `SELECT a.*, cs.starts_at, sp.full_name AS student_name
             FROM attendance a JOIN class_schedules cs ON cs.id = a.class_schedule_id
             JOIN student_profiles sp ON sp.id = cs.student_id
             WHERE sp.parent_user_id=$1 ORDER BY cs.starts_at DESC`,
            [req.authUser!.id],
          );
    res.json({ attendance: result.rows });
  } catch (error) {
    next(error);
  }
});

teacherApiRouter.post("/homework", validateBody(homeworkSchema), async (req, res, next) => {
  try {
    const assignment = await query<{ student_id: string }>(
      `SELECT tr.student_id FROM teacher_assignments ta JOIN tuition_requests tr ON tr.id = ta.tuition_request_id
       WHERE ta.id=$1 AND ta.teacher_user_id=$2 AND ta.status='admin_approved'`,
      [req.body.assignmentId, req.authUser!.id],
    );
    if (!assignment.rowCount) throw new AppError(403, "FORBIDDEN", "You can assign homework only to your students.");
    const result = await query(
      `INSERT INTO homework (assignment_id, teacher_user_id, student_id, title, instructions, due_at, attachment_file_id, max_marks)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`,
      [req.body.assignmentId, req.authUser!.id, assignment.rows[0]!.student_id, req.body.title, req.body.instructions ?? null, req.body.dueAt ?? null, req.body.fileId ?? null, req.body.maxMarks ?? null],
    );
    const parent = await query<{ parent_user_id: string }>(`SELECT parent_user_id FROM student_profiles WHERE id=$1`, [assignment.rows[0]!.student_id]);
    await notifyUser({ userId: parent.rows[0]!.parent_user_id, title: "New homework", body: req.body.title, category: "homework" });
    res.status(201).json({ homework: result.rows[0] });
  } catch (error) {
    next(error);
  }
});

sharedApiRouter.get("/homework", async (req, res, next) => {
  try {
    const result =
      req.authUser!.role === "teacher"
        ? await query(
            `SELECT h.*, sp.full_name AS student_name, hs.status AS submission_status, hs.marks, hs.feedback, hs.id AS submission_id
             FROM homework h JOIN student_profiles sp ON sp.id = h.student_id
             LEFT JOIN homework_submissions hs ON hs.homework_id = h.id
             WHERE h.teacher_user_id=$1 ORDER BY h.created_at DESC`,
            [req.authUser!.id],
          )
        : await query(
            `SELECT h.*, sp.full_name AS student_name, hs.status AS submission_status, hs.marks, hs.feedback, hs.answer_text, hs.id AS submission_id
             FROM homework h JOIN student_profiles sp ON sp.id = h.student_id
             LEFT JOIN homework_submissions hs ON hs.homework_id = h.id
             WHERE sp.parent_user_id=$1 ORDER BY h.created_at DESC`,
            [req.authUser!.id],
          );
    res.json({ homework: result.rows });
  } catch (error) {
    next(error);
  }
});

parentApiRouter.post("/homework/:id/submit", validateBody(homeworkSubmitSchema), async (req, res, next) => {
  try {
    const homework = await query<{ id: string; student_id: string }>(
      `SELECT h.id, h.student_id FROM homework h JOIN student_profiles sp ON sp.id = h.student_id
       WHERE h.id=$1 AND sp.parent_user_id=$2`,
      [req.params.id, req.authUser!.id],
    );
    if (!homework.rowCount) throw new AppError(403, "FORBIDDEN", "You cannot submit this homework.");
    await query(
      `INSERT INTO homework_submissions (homework_id, student_id, submitted_by, answer_text, file_id)
       VALUES ($1,$2,$3,$4,$5)
       ON CONFLICT (homework_id, student_id) DO UPDATE SET answer_text=EXCLUDED.answer_text, file_id=EXCLUDED.file_id, submitted_at=now(), status='submitted'`,
      [req.params.id, homework.rows[0]!.student_id, req.authUser!.id, req.body.answerText ?? null, req.body.fileId ?? null],
    );
    await query(`UPDATE homework SET status='submitted' WHERE id=$1`, [req.params.id]);
    res.json({ ok: true });
  } catch (error) {
    next(error);
  }
});

teacherApiRouter.post("/homework/:id/review", validateBody(homeworkReviewSchema), async (req, res, next) => {
  try {
    const homework = await query<{ student_id: string; assignment_id: string; subject_id: string | null }>(
      `SELECT h.student_id, h.assignment_id, tr.subject_id
       FROM homework h
       JOIN teacher_assignments ta ON ta.id = h.assignment_id
       JOIN tuition_requests tr ON tr.id = ta.tuition_request_id
       WHERE h.id=$1 AND h.teacher_user_id=$2`,
      [req.params.id, req.authUser!.id],
    );
    if (!homework.rowCount) throw new AppError(403, "FORBIDDEN", "You cannot review this homework.");
    await query(
      `UPDATE homework_submissions SET marks=$2, feedback=$3, status='reviewed', reviewed_at=now() WHERE homework_id=$1`,
      [req.params.id, req.body.marks ?? null, req.body.feedback ?? null],
    );
    await query(`UPDATE homework SET status='reviewed' WHERE id=$1`, [req.params.id]);
    const reviewed = homework.rows[0]!;
    await refreshStudentProgress(reviewed.student_id, reviewed.assignment_id, reviewed.subject_id, req.body.feedback ?? null);
    res.json({ ok: true });
  } catch (error) {
    next(error);
  }
});

teacherApiRouter.post("/materials", validateBody(materialSchema), async (req, res, next) => {
  try {
    if (req.body.assignmentId) {
      const assignment = await query(
        `SELECT id FROM teacher_assignments WHERE id=$1 AND teacher_user_id=$2 AND status='admin_approved'`,
        [req.body.assignmentId, req.authUser!.id],
      );
      if (!assignment.rowCount) throw new AppError(403, "FORBIDDEN", "You can share materials only with your assigned students.");
    }
    const result = await query(
      `INSERT INTO study_materials (teacher_user_id, assignment_id, subject_id, class_level_id, title, description, file_id, visibility)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`,
      [req.authUser!.id, req.body.assignmentId ?? null, req.body.subjectId ?? null, req.body.classLevelId ?? null, req.body.title, req.body.description ?? null, req.body.fileId, req.body.visibility ?? "assigned"],
    );
    res.status(201).json({ material: result.rows[0] });
  } catch (error) {
    next(error);
  }
});

sharedApiRouter.get("/materials", async (req, res, next) => {
  try {
    const search = String(req.query.q ?? "");
    const subjectId = String(req.query.subjectId ?? "");
    const classLevelId = String(req.query.classLevelId ?? "");
    const result =
      req.authUser!.role === "teacher"
        ? await query(
            `SELECT * FROM study_materials
             WHERE teacher_user_id=$1 AND ($2='' OR title ILIKE '%'||$2||'%')
               AND ($3='' OR subject_id::text=$3) AND ($4='' OR class_level_id::text=$4)
             ORDER BY created_at DESC`,
            [req.authUser!.id, search, subjectId, classLevelId],
          )
        : req.authUser!.role === "admin"
          ? await query(
              `SELECT * FROM study_materials
               WHERE ($1='' OR title ILIKE '%'||$1||'%')
                 AND ($2='' OR subject_id::text=$2) AND ($3='' OR class_level_id::text=$3)
               ORDER BY created_at DESC`,
              [search, subjectId, classLevelId],
            )
          : await query(
              `SELECT sm.* FROM study_materials sm
               JOIN teacher_assignments ta ON ta.id = sm.assignment_id
               JOIN tuition_requests tr ON tr.id = ta.tuition_request_id
               WHERE tr.parent_user_id=$1 AND sm.visibility='assigned' AND ($2='' OR sm.title ILIKE '%'||$2||'%')
                 AND ($3='' OR sm.subject_id::text=$3) AND ($4='' OR sm.class_level_id::text=$4)
               ORDER BY sm.created_at DESC`,
              [req.authUser!.id, search, subjectId, classLevelId],
            );
    res.json({ materials: result.rows });
  } catch (error) {
    next(error);
  }
});

sharedApiRouter.get("/progress", async (req, res, next) => {
  try {
    const studentFilter = req.authUser!.role === "parent"
      ? `sp.parent_user_id = $1`
      : req.authUser!.role === "teacher"
        ? `ta.teacher_user_id = $1`
        : `TRUE`;
    const params = req.authUser!.role === "admin" ? [] : [req.authUser!.id];
    const result = await query(
      `SELECT sp.id AS student_id, sp.full_name,
              COALESCE(AVG(CASE WHEN a.status='present' THEN 100 ELSE 0 END),0) AS attendance_percent,
              COALESCE(AVG(hs.marks),0) AS average_marks,
              COUNT(DISTINCT CASE WHEN cs.status='completed' THEN cs.id END) AS classes_completed
       FROM student_profiles sp
       LEFT JOIN tuition_requests tr ON tr.student_id = sp.id
       LEFT JOIN teacher_assignments ta ON ta.tuition_request_id = tr.id
       LEFT JOIN class_schedules cs ON cs.student_id = sp.id
       LEFT JOIN attendance a ON a.class_schedule_id = cs.id
       LEFT JOIN homework h ON h.student_id = sp.id
       LEFT JOIN homework_submissions hs ON hs.homework_id = h.id
       WHERE ${studentFilter}
       GROUP BY sp.id, sp.full_name
       ORDER BY sp.full_name`,
      params,
    );
    const monthly = await query(
      `SELECT spg.student_id, sp.full_name, spg.period_month, spg.attendance_percent, spg.average_marks, spg.classes_completed, spg.teacher_feedback, spg.improvement_notes, s.name AS subject_name
       FROM student_progress spg
       JOIN student_profiles sp ON sp.id = spg.student_id
       LEFT JOIN subjects s ON s.id = spg.subject_id
       LEFT JOIN teacher_assignments ta ON ta.id = spg.assignment_id
       WHERE ${req.authUser!.role === "parent" ? "sp.parent_user_id = $1" : req.authUser!.role === "teacher" ? "ta.teacher_user_id = $1" : "TRUE"}
       ORDER BY spg.period_month DESC, sp.full_name`,
      params,
    );
    res.json({ progress: result.rows, monthly: monthly.rows });
  } catch (error) {
    next(error);
  }
});

parentApiRouter.get("/progress/:studentId/report", async (req, res, next) => {
  try {
    const student = await query(`SELECT * FROM student_profiles WHERE id=$1 AND parent_user_id=$2`, [req.params.studentId, req.authUser!.id]);
    if (!student.rowCount) throw new AppError(404, "NOT_FOUND", "Student not found.");
    const progress = await query(
      `SELECT COALESCE(AVG(CASE WHEN a.status='present' THEN 100 ELSE 0 END),0) AS attendance_percent,
              COALESCE(AVG(hs.marks),0) AS average_marks
       FROM student_profiles sp
       LEFT JOIN class_schedules cs ON cs.student_id = sp.id
       LEFT JOIN attendance a ON a.class_schedule_id = cs.id
       LEFT JOIN homework h ON h.student_id = sp.id
       LEFT JOIN homework_submissions hs ON hs.homework_id = h.id
       WHERE sp.id=$1`,
      [req.params.studentId],
    );
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `attachment; filename="progress-${req.params.studentId}.pdf"`);
    const doc = new PDFDocument();
    doc.pipe(res);
    doc.fontSize(18).text("TuitionConnect Progress Report");
    doc.moveDown();
    doc.fontSize(12).text(`Student: ${student.rows[0]!.full_name}`);
    doc.text(`Attendance: ${Number(progress.rows[0]?.attendance_percent ?? 0).toFixed(1)}%`);
    doc.text(`Average marks: ${Number(progress.rows[0]?.average_marks ?? 0).toFixed(1)}`);
    doc.end();
  } catch (error) {
    next(error);
  }
});

sharedApiRouter.get("/conversations", async (req, res, next) => {
  try {
    const result = await query(
      `SELECT c.*, pu.full_name AS parent_name, tu.full_name AS teacher_name
       FROM conversations c
       JOIN users pu ON pu.id = c.parent_user_id
       JOIN users tu ON tu.id = c.teacher_user_id
       WHERE c.parent_user_id=$1 OR c.teacher_user_id=$1
       ORDER BY c.created_at DESC`,
      [req.authUser!.id],
    );
    res.json({ conversations: result.rows });
  } catch (error) {
    next(error);
  }
});

sharedApiRouter.get("/conversations/:id/messages", async (req, res, next) => {
  try {
    const conversation = await query(`SELECT * FROM conversations WHERE id=$1 AND (parent_user_id=$2 OR teacher_user_id=$2)`, [req.params.id, req.authUser!.id]);
    if (!conversation.rowCount) throw new AppError(403, "FORBIDDEN", "You cannot open this conversation.");
    const messages = await query(`SELECT m.*, u.full_name FROM messages m JOIN users u ON u.id = m.sender_user_id WHERE conversation_id=$1 ORDER BY created_at`, [req.params.id]);
    res.json({ messages: messages.rows });
  } catch (error) {
    next(error);
  }
});

sharedApiRouter.post("/conversations/:id/messages", validateBody(messageSchema), async (req, res, next) => {
  try {
    const conversation = await query<{ parent_user_id: string; teacher_user_id: string }>(
      `SELECT * FROM conversations WHERE id=$1 AND (parent_user_id=$2 OR teacher_user_id=$2)`,
      [req.params.id, req.authUser!.id],
    );
    if (!conversation.rowCount) throw new AppError(403, "FORBIDDEN", "You cannot send messages here.");
    await query(`INSERT INTO messages (conversation_id, sender_user_id, body) VALUES ($1,$2,$3)`, [req.params.id, req.authUser!.id, req.body.body]);
    const recipient = conversation.rows[0]!.parent_user_id === req.authUser!.id ? conversation.rows[0]!.teacher_user_id : conversation.rows[0]!.parent_user_id;
    await notifyUser({ userId: recipient, title: "New message", body: "You received a new message.", category: "message" });
    res.status(201).json({ ok: true });
  } catch (error) {
    next(error);
  }
});

sharedApiRouter.get("/notifications", async (req, res, next) => {
  try {
    const result = await query(`SELECT * FROM notifications WHERE user_id=$1 ORDER BY created_at DESC LIMIT 100`, [req.authUser!.id]);
    res.json({ notifications: result.rows });
  } catch (error) {
    next(error);
  }
});

sharedApiRouter.post("/notifications/:id/read", async (req, res, next) => {
  try {
    await query(`UPDATE notifications SET read_at=now() WHERE id=$1 AND user_id=$2`, [req.params.id, req.authUser!.id]);
    res.json({ ok: true });
  } catch (error) {
    next(error);
  }
});

sharedApiRouter.get("/support", async (req, res, next) => {
  try {
    const result =
      req.authUser!.role === "admin"
        ? await query(`SELECT st.*, u.full_name FROM support_tickets st JOIN users u ON u.id = st.user_id ORDER BY st.created_at DESC`)
        : await query(`SELECT * FROM support_tickets WHERE user_id=$1 ORDER BY created_at DESC`, [req.authUser!.id]);
    res.json({ tickets: result.rows });
  } catch (error) {
    next(error);
  }
});

sharedApiRouter.post("/support", validateBody(supportSchema), async (req, res, next) => {
  try {
    const result = await query(`INSERT INTO support_tickets (user_id, subject, message) VALUES ($1,$2,$3) RETURNING *`, [
      req.authUser!.id,
      req.body.subject,
      req.body.message,
    ]);
    await notifyAdmins("New support ticket", req.body.subject, "support");
    res.status(201).json({ ticket: result.rows[0] });
  } catch (error) {
    next(error);
  }
});

adminApiRouter.get("/analytics", async (_req, res, next) => {
  try {
    const [parents, students, teachers, verified, subscriptions, requests, collections, commission, payable, payouts, pendingPayments] = await Promise.all([
      query<{ count: string }>(`SELECT count(*)::text AS count FROM users u JOIN roles r ON r.id=u.role_id WHERE r.code='parent'`),
      query<{ count: string }>(`SELECT count(*)::text AS count FROM student_profiles`),
      query<{ count: string }>(`SELECT count(*)::text AS count FROM users u JOIN roles r ON r.id=u.role_id WHERE r.code='teacher'`),
      query<{ count: string }>(`SELECT count(*)::text AS count FROM teacher_profiles WHERE verification_status='verified'`),
      query<{ count: string }>(`SELECT count(*)::text AS count FROM subscriptions WHERE status='active'`),
      query<{ count: string }>(`SELECT count(*)::text AS count FROM tuition_requests WHERE status IN ('submitted','under_review','matching')`),
      query<{ sum: string }>(`SELECT COALESCE(SUM(gross_amount_paise),0)::text AS sum FROM payments WHERE status='verified'`),
      query<{ sum: string }>(`SELECT COALESCE(SUM(commission_amount_paise),0)::text AS sum FROM platform_commissions`),
      query<{ sum: string }>(`SELECT COALESCE(SUM(payable_paise),0)::text AS sum FROM teacher_earnings WHERE status='payable'`),
      query<{ count: string }>(`SELECT count(*)::text AS count FROM teacher_payouts WHERE status IN ('pending','approved','processing')`),
      query<{ count: string }>(`SELECT count(*)::text AS count FROM payments WHERE status='awaiting_verification'`),
    ]);
    const monthly = await query(
      `SELECT to_char(date_trunc('month', verified_at), 'YYYY-MM') AS month, COALESCE(SUM(gross_amount_paise),0) AS collections
       FROM payments WHERE status='verified' AND verified_at IS NOT NULL
       GROUP BY 1 ORDER BY 1`,
    );
    const growth = await query(
      `SELECT to_char(date_trunc('month', created_at), 'YYYY-MM') AS month, count(*) AS subscriptions
       FROM subscriptions GROUP BY 1 ORDER BY 1`,
    );
    const parentGrowth = await query(
      `SELECT to_char(date_trunc('month', u.created_at), 'YYYY-MM') AS month, count(*) AS count
       FROM users u JOIN roles r ON r.id = u.role_id WHERE r.code='parent' GROUP BY 1 ORDER BY 1`,
    );
    const teacherGrowth = await query(
      `SELECT to_char(date_trunc('month', u.created_at), 'YYYY-MM') AS month, count(*) AS count
       FROM users u JOIN roles r ON r.id = u.role_id WHERE r.code='teacher' GROUP BY 1 ORDER BY 1`,
    );
    const conversion = await query<{ requests: string; assigned: string }>(
      `SELECT
         (SELECT count(*)::text FROM tuition_requests) AS requests,
         (SELECT count(*)::text FROM tuition_requests WHERE status='assigned') AS assigned`,
    );
    const renewals = await query<{ active: string; expired: string }>(
      `SELECT
         (SELECT count(*)::text FROM subscriptions WHERE status='active') AS active,
         (SELECT count(*)::text FROM subscriptions WHERE status='expired') AS expired`,
    );
    const popularSubjects = await query(
      `SELECT s.name, count(*) AS requests FROM tuition_requests tr JOIN subjects s ON s.id = tr.subject_id GROUP BY s.name ORDER BY requests DESC LIMIT 8`,
    );
    const popularClasses = await query(
      `SELECT COALESCE(cl.name, 'Unassigned') AS name, count(*) AS requests
       FROM tuition_requests tr LEFT JOIN class_levels cl ON cl.id = tr.class_level_id
       GROUP BY 1 ORDER BY requests DESC LIMIT 8`,
    );
    const teacherDemand = await query(
      `SELECT u.full_name AS name, count(*) AS assignments
       FROM teacher_assignments ta JOIN users u ON u.id = ta.teacher_user_id
       GROUP BY u.full_name ORDER BY assignments DESC LIMIT 8`,
    );
    const retention = await query<{ parents: string; retained: string }>(
      `SELECT
         (SELECT count(DISTINCT parent_user_id)::text FROM subscriptions) AS parents,
         (SELECT count(DISTINCT parent_user_id)::text FROM subscriptions WHERE status IN ('active','grace')) AS retained`,
    );
    const mrr = await query<{ sum: string }>(
      `SELECT COALESCE(SUM(monthly_fee_paise),0)::text AS sum FROM subscriptions WHERE status IN ('active','grace')`,
    );
    const commissionGrowth = await query(
      `SELECT to_char(date_trunc('month', created_at), 'YYYY-MM') AS month, COALESCE(SUM(commission_amount_paise),0) AS commission
       FROM platform_commissions GROUP BY 1 ORDER BY 1`,
    );
    const renewalRate = await query<{ renewed: string; ended: string }>(
      `SELECT
         (SELECT count(*)::text FROM subscriptions WHERE status IN ('active','grace')) AS renewed,
         (SELECT count(*)::text FROM subscriptions WHERE status IN ('active','grace','expired')) AS ended`,
    );
    res.json({
      totals: {
        parents: Number(parents.rows[0]?.count ?? 0),
        students: Number(students.rows[0]?.count ?? 0),
        teachers: Number(teachers.rows[0]?.count ?? 0),
        verifiedTeachers: Number(verified.rows[0]?.count ?? 0),
        activeSubscriptions: Number(subscriptions.rows[0]?.count ?? 0),
        pendingRequests: Number(requests.rows[0]?.count ?? 0),
        monthlyCollectionsPaise: Number(collections.rows[0]?.sum ?? 0),
        commissionPaise: Number(commission.rows[0]?.sum ?? 0),
        teacherPayablePaise: Number(payable.rows[0]?.sum ?? 0),
        pendingPayouts: Number(payouts.rows[0]?.count ?? 0),
        paymentVerificationRequests: Number(pendingPayments.rows[0]?.count ?? 0),
      },
      revenue: monthly.rows,
      subscriptionGrowth: growth.rows,
      parentGrowth: parentGrowth.rows,
      teacherGrowth: teacherGrowth.rows,
      conversion: {
        requests: Number(conversion.rows[0]?.requests ?? 0),
        assigned: Number(conversion.rows[0]?.assigned ?? 0),
      },
      renewal: {
        active: Number(renewals.rows[0]?.active ?? 0),
        expired: Number(renewals.rows[0]?.expired ?? 0),
      },
      popularSubjects: popularSubjects.rows,
      popularClasses: popularClasses.rows,
      teacherDemand: teacherDemand.rows,
      retention: {
        parents: Number(retention.rows[0]?.parents ?? 0),
        retained: Number(retention.rows[0]?.retained ?? 0),
      },
      mrrPaise: Number(mrr.rows[0]?.sum ?? 0),
      commissionGrowth: commissionGrowth.rows,
      renewalRate: {
        renewed: Number(renewalRate.rows[0]?.renewed ?? 0),
        total: Number(renewalRate.rows[0]?.ended ?? 0),
      },
    });
  } catch (error) {
    next(error);
  }
});

adminApiRouter.get("/users/:role", async (req, res, next) => {
  try {
    const { pageSize, offset } = parsePagination(req.query as Record<string, unknown>);
    const result = await query(
      `SELECT u.id, u.full_name, u.email, u.phone, u.status, u.created_at, tp.verification_status
       FROM users u JOIN roles r ON r.id = u.role_id
       LEFT JOIN teacher_profiles tp ON tp.user_id = u.id
       WHERE r.code=$1
       ORDER BY u.created_at DESC LIMIT $2 OFFSET $3`,
      [req.params.role, pageSize, offset],
    );
    const total = await query<{ count: string }>(
      `SELECT count(*)::text AS count FROM users u JOIN roles r ON r.id = u.role_id WHERE r.code=$1`,
      [req.params.role],
    );
    res.json({ users: result.rows, pageSize, total: Number(total.rows[0]?.count ?? 0) });
  } catch (error) {
    next(error);
  }
});

adminApiRouter.post("/users/:id/status", validateBody(userStatusSchema), async (req, res, next) => {
  try {
    await query(`UPDATE users SET status=$2 WHERE id=$1`, [req.params.id, req.body.status]);
    await writeAudit(req.authUser!.id, "user.status", "user", routeParam(req.params.id), { status: req.body.status }, req);
    res.json({ ok: true });
  } catch (error) {
    next(error);
  }
});

adminApiRouter.get("/students", async (_req, res, next) => {
  try {
    const result = await query(
      `SELECT sp.*, u.full_name AS parent_name FROM student_profiles sp JOIN users u ON u.id = sp.parent_user_id ORDER BY sp.created_at DESC`,
    );
    res.json({ students: result.rows });
  } catch (error) {
    next(error);
  }
});

adminApiRouter.get("/verification", async (_req, res, next) => {
  try {
    const result = await query(
      `SELECT tp.*, u.full_name, u.email FROM teacher_profiles tp JOIN users u ON u.id = tp.user_id
       WHERE tp.verification_status IN ('pending','rejected','verified','unsubmitted')
       ORDER BY tp.updated_at DESC`,
    );
    const qualifications = await query(
      `SELECT tq.*, tp.user_id
       FROM teacher_qualifications tq
       JOIN teacher_profiles tp ON tp.id = tq.teacher_profile_id
       ORDER BY tq.created_at DESC`,
    );
    res.json({
      teachers: result.rows.map((teacher) => ({
        ...teacher,
        qualifications: qualifications.rows.filter((item) => item.user_id === teacher.user_id),
      })),
    });
  } catch (error) {
    next(error);
  }
});

adminApiRouter.post("/verification/:userId", validateBody(verificationSchema), async (req, res, next) => {
  try {
    const status = req.body.approve ? "verified" : "rejected";
    await query(
      `UPDATE teacher_profiles SET verification_status=$2, verification_notes=$3, verified_at=CASE WHEN $2='verified' THEN now() ELSE verified_at END, verified_by=$4 WHERE user_id=$1`,
      [req.params.userId, status, req.body.notes ?? null, req.authUser!.id],
    );
    await notifyUser({
      userId: routeParam(req.params.userId),
      title: status === "verified" ? "Profile verified" : "Verification update",
      body: status === "verified" ? "Your teaching profile has been verified." : "Your verification was not approved. Please review the notes and resubmit.",
      category: "verification",
    });
    await writeAudit(req.authUser!.id, "teacher.verify", "teacher_profile", routeParam(req.params.userId), { status }, req);
    res.json({ ok: true });
  } catch (error) {
    next(error);
  }
});

adminApiRouter.get("/catalog/subjects", async (_req, res, next) => {
  try {
    res.json({ subjects: (await query(`SELECT * FROM subjects ORDER BY sort_order, name`)).rows });
  } catch (error) {
    next(error);
  }
});

adminApiRouter.post("/catalog/subjects", validateBody(catalogItemSchema), async (req, res, next) => {
  try {
    const result = await query(
      `INSERT INTO subjects (slug, name, description, sort_order) VALUES ($1,$2,$3,$4) RETURNING *`,
      [req.body.slug, req.body.name, req.body.description ?? null, req.body.sortOrder ?? 0],
    );
    res.status(201).json({ subject: result.rows[0] });
  } catch (error) {
    next(error);
  }
});

adminApiRouter.get("/catalog/classes", async (_req, res, next) => {
  try {
    res.json({ classLevels: (await query(`SELECT * FROM class_levels ORDER BY sort_order`)).rows });
  } catch (error) {
    next(error);
  }
});

adminApiRouter.post("/catalog/classes", validateBody(catalogItemSchema), async (req, res, next) => {
  try {
    const result = await query(
      `INSERT INTO class_levels (slug, name, description, sort_order) VALUES ($1,$2,$3,$4) RETURNING *`,
      [req.body.slug, req.body.name, req.body.description ?? null, req.body.sortOrder ?? 0],
    );
    res.status(201).json({ classLevel: result.rows[0] });
  } catch (error) {
    next(error);
  }
});

adminApiRouter.get("/plans", async (_req, res, next) => {
  try {
    res.json({ plans: (await query(`SELECT * FROM tuition_plans ORDER BY created_at DESC`)).rows });
  } catch (error) {
    next(error);
  }
});

adminApiRouter.post("/plans", validateBody(planSchema), async (req, res, next) => {
  try {
    const result = await query(
      `INSERT INTO tuition_plans (name, subject_id, class_level_id, monthly_fee_paise, classes_per_week, duration_minutes)
       VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`,
      [req.body.name, req.body.subjectId || null, req.body.classLevelId || null, req.body.monthlyFeePaise, req.body.classesPerWeek ?? 3, req.body.durationMinutes ?? 60],
    );
    res.status(201).json({ plan: result.rows[0] });
  } catch (error) {
    next(error);
  }
});

adminApiRouter.get("/tuition-requests", async (_req, res, next) => {
  try {
    const result = await query(
      `SELECT tr.*, sp.full_name AS student_name, u.full_name AS parent_name, s.name AS subject_name
       FROM tuition_requests tr
       JOIN student_profiles sp ON sp.id = tr.student_id
       JOIN users u ON u.id = tr.parent_user_id
       JOIN subjects s ON s.id = tr.subject_id
       ORDER BY tr.created_at DESC`,
    );
    res.json({ requests: result.rows });
  } catch (error) {
    next(error);
  }
});

adminApiRouter.post("/tuition-requests/:id/review", validateBody(requestReviewSchema), async (req, res, next) => {
  try {
    await query(`UPDATE tuition_requests SET status=$2, reviewed_by=$3, reviewed_at=now() WHERE id=$1`, [
      req.params.id,
      req.body.status ?? "under_review",
      req.authUser!.id,
    ]);
    res.json({ ok: true });
  } catch (error) {
    next(error);
  }
});

adminApiRouter.get("/matching", async (_req, res, next) => {
  try {
    const teachers = await query(
      `SELECT u.id, u.full_name, tp.verification_status, tp.experience_years
       FROM users u JOIN teacher_profiles tp ON tp.user_id = u.id
       WHERE tp.verification_status='verified' AND u.status='active'`,
    );
    res.json({ teachers: teachers.rows });
  } catch (error) {
    next(error);
  }
});

adminApiRouter.post("/assignments", validateBody(assignmentOfferSchema), async (req, res, next) => {
  try {
    const teacher = await query(`SELECT verification_status FROM teacher_profiles WHERE user_id=$1`, [req.body.teacherUserId]);
    if (teacher.rows[0]?.verification_status !== "verified") {
      throw new AppError(409, "TEACHER_NOT_VERIFIED", "Only verified teachers can be assigned.");
    }
    const result = await query(
      `INSERT INTO teacher_assignments (tuition_request_id, teacher_user_id, proposed_by, monthly_fee_paise, status)
       VALUES ($1,$2,$3,$4,'offered') RETURNING *`,
      [req.body.tuitionRequestId, req.body.teacherUserId, req.authUser!.id, req.body.monthlyFeePaise],
    );
    await query(`UPDATE tuition_requests SET status='proposed' WHERE id=$1`, [req.body.tuitionRequestId]);
    await notifyUser({ userId: req.body.teacherUserId, title: "New assignment offer", body: "You received a tuition assignment offer.", category: "assignment" });
    res.status(201).json({ assignment: result.rows[0] });
  } catch (error) {
    next(error);
  }
});

adminApiRouter.get("/assignments", async (_req, res, next) => {
  try {
    const result = await query(
      `SELECT ta.*, tu.full_name AS teacher_name, pu.full_name AS parent_name, sp.full_name AS student_name
       FROM teacher_assignments ta
       JOIN users tu ON tu.id = ta.teacher_user_id
       JOIN tuition_requests tr ON tr.id = ta.tuition_request_id
       JOIN users pu ON pu.id = tr.parent_user_id
       JOIN student_profiles sp ON sp.id = tr.student_id
       ORDER BY ta.created_at DESC`,
    );
    res.json({ assignments: result.rows });
  } catch (error) {
    next(error);
  }
});

adminApiRouter.post("/assignments/:id/approve", validateBody(assignmentApproveSchema), async (req, res, next) => {
  try {
    const assignment = await query<{ id: string; tuition_request_id: string; teacher_user_id: string; status: string }>(
      `SELECT * FROM teacher_assignments WHERE id=$1`,
      [req.params.id],
    );
    const row = assignment.rows[0];
    if (!row) throw new AppError(404, "NOT_FOUND", "Assignment not found.");
    if (!["offered", "accepted"].includes(row.status)) {
      throw new AppError(409, "INVALID_STATUS", "This assignment cannot be approved in its current state.");
    }
    await query(
      `UPDATE teacher_assignments SET status='admin_approved', admin_reviewed_by=$2, admin_reviewed_at=now(), admin_notes=$3 WHERE id=$1`,
      [req.params.id, req.authUser!.id, req.body.notes ?? null],
    );
    await query(`UPDATE tuition_requests SET status='assigned' WHERE id=$1`, [row.tuition_request_id]);
    const created = await createSubscriptionInvoice(row.id);
    const request = await query<{ parent_user_id: string }>(`SELECT parent_user_id FROM tuition_requests WHERE id=$1`, [row.tuition_request_id]);
    await query(
      `INSERT INTO conversations (assignment_id, parent_user_id, teacher_user_id)
       VALUES ($1,$2,$3) ON CONFLICT (assignment_id) DO NOTHING`,
      [row.id, request.rows[0]!.parent_user_id, row.teacher_user_id],
    );
    await notifyUser({ userId: request.rows[0]!.parent_user_id, title: "Teacher assigned", body: "A teacher has been assigned. Please complete the monthly payment to activate tuition.", category: "assignment" });
    await notifyUser({ userId: row.teacher_user_id, title: "Assignment approved", body: "An administrator approved your assignment. Classes can start after payment verification.", category: "assignment" });
    await writeAudit(req.authUser!.id, "assignment.approve", "teacher_assignment", row.id, created as Record<string, unknown>, req);
    res.json({ ok: true, ...created });
  } catch (error) {
    next(error);
  }
});

adminApiRouter.post("/assignments/:id/replace", validateBody(assignmentReplaceSchema), async (req, res, next) => {
  try {
    const current = await query<{ tuition_request_id: string }>(`SELECT tuition_request_id FROM teacher_assignments WHERE id=$1`, [req.params.id]);
    if (!current.rowCount) throw new AppError(404, "NOT_FOUND", "Assignment not found.");
    await query(`UPDATE teacher_assignments SET status='cancelled' WHERE id=$1`, [req.params.id]);
    await query(`UPDATE subscriptions SET status='replaced' WHERE assignment_id=$1`, [req.params.id]);
    const created = await query(
      `INSERT INTO teacher_assignments (tuition_request_id, teacher_user_id, proposed_by, monthly_fee_paise, status, replaced_assignment_id)
       VALUES ($1,$2,$3,$4,'offered',$5) RETURNING *`,
      [current.rows[0]!.tuition_request_id, req.body.teacherUserId, req.authUser!.id, req.body.monthlyFeePaise, req.params.id],
    );
    res.json({ assignment: created.rows[0] });
  } catch (error) {
    next(error);
  }
});

adminApiRouter.get("/subscriptions", async (_req, res, next) => {
  try {
    res.json({
      subscriptions: (
        await query(
          `SELECT sub.*, sp.full_name AS student_name, pu.full_name AS parent_name, tu.full_name AS teacher_name
           FROM subscriptions sub
           JOIN student_profiles sp ON sp.id = sub.student_id
           JOIN users pu ON pu.id = sub.parent_user_id
           JOIN users tu ON tu.id = sub.teacher_user_id
           ORDER BY sub.created_at DESC`,
        )
      ).rows,
    });
  } catch (error) {
    next(error);
  }
});

adminApiRouter.get("/payments", async (_req, res, next) => {
  try {
    res.json({
      payments: (
        await query(
          `SELECT p.*, u.full_name AS parent_name, i.invoice_number
           FROM payments p JOIN users u ON u.id = p.parent_user_id
           LEFT JOIN invoices i ON i.id = p.invoice_id
           ORDER BY p.created_at DESC`,
        )
      ).rows,
    });
  } catch (error) {
    next(error);
  }
});

adminApiRouter.post("/payments/:id/verify", validateBody(paymentVerifySchema), async (req, res, next) => {
  try {
    await verifyPayment(routeParam(req.params.id), req.authUser!.id, String(req.body.bankReference ?? ""), Boolean(req.body.approve), req.body.notes);
    res.json({ ok: true });
  } catch (error) {
    next(error);
  }
});

adminApiRouter.get("/commissions", async (_req, res, next) => {
  try {
    res.json({ commissions: (await query(`SELECT * FROM platform_commissions ORDER BY created_at DESC`)).rows });
  } catch (error) {
    next(error);
  }
});

adminApiRouter.get("/payouts", async (_req, res, next) => {
  try {
    res.json({
      payouts: (
        await query(
          `SELECT tp.*, u.full_name AS teacher_name FROM teacher_payouts tp JOIN users u ON u.id = tp.teacher_user_id ORDER BY tp.created_at DESC`,
        )
      ).rows,
    });
  } catch (error) {
    next(error);
  }
});

adminApiRouter.post("/payouts/:id/pay", validateBody(payoutPaySchema), async (req, res, next) => {
  try {
    if (!req.body.transferReference) {
      throw new AppError(400, "TRANSFER_REFERENCE_REQUIRED", "Record the actual transfer reference before marking a payout paid.");
    }
    const payout = await query<{ id: string; status: string; teacher_user_id: string; payment_id: string; amount_paise: number }>(
      `SELECT * FROM teacher_payouts WHERE id=$1`,
      [req.params.id],
    );
    if (!payout.rowCount) throw new AppError(404, "NOT_FOUND", "Payout not found.");
    if (payout.rows[0]!.status === "paid") throw new AppError(409, "ALREADY_PAID", "This payout is already marked paid.");
    await query(
      `UPDATE teacher_payouts SET status='paid', transfer_reference=$2, confirmed_by=$3, confirmed_at=now(), notes=$4 WHERE id=$1`,
      [req.params.id, req.body.transferReference, req.authUser!.id, req.body.notes ?? null],
    );
    await query(`UPDATE teacher_earnings SET status='paid' WHERE payment_id=$1`, [payout.rows[0]!.payment_id]);
    await query(
      `INSERT INTO financial_ledger_entries (entry_type, payment_id, payout_id, amount_paise, direction, memo, created_by)
       VALUES ('teacher_payout', $1, $2, $3, 'debit', 'Teacher payout confirmed', $4)`,
      [payout.rows[0]!.payment_id, req.params.id, payout.rows[0]!.amount_paise, req.authUser!.id],
    );
    await notifyUser({ userId: payout.rows[0]!.teacher_user_id, title: "Payout recorded", body: "Your payout was recorded after transfer confirmation.", category: "payout" });
    await writeAudit(req.authUser!.id, "payout.pay", "teacher_payout", routeParam(req.params.id), { transferReference: req.body.transferReference }, req);
    res.json({ ok: true });
  } catch (error) {
    next(error);
  }
});

adminApiRouter.get("/refunds", async (_req, res, next) => {
  try {
    res.json({ refunds: (await query(`SELECT * FROM refunds ORDER BY created_at DESC`)).rows });
  } catch (error) {
    next(error);
  }
});

adminApiRouter.post("/refunds", validateBody(refundSchema), async (req, res, next) => {
  try {
    const result = await query(
      `INSERT INTO refunds (payment_id, amount_paise, reason, status) VALUES ($1,$2,$3,'requested') RETURNING *`,
      [req.body.paymentId, req.body.amountPaise, req.body.reason],
    );
    res.status(201).json({ refund: result.rows[0] });
  } catch (error) {
    next(error);
  }
});

adminApiRouter.post("/refunds/:id/process", async (req, res, next) => {
  try {
    await query(`UPDATE refunds SET status='processed', processed_by=$2, processed_at=now() WHERE id=$1`, [req.params.id, req.authUser!.id]);
    const refund = await query<{ payment_id: string; amount_paise: number }>(`SELECT payment_id, amount_paise FROM refunds WHERE id=$1`, [req.params.id]);
    await query(`UPDATE payments SET status='refunded' WHERE id=$1`, [refund.rows[0]!.payment_id]);
    await query(
      `INSERT INTO financial_ledger_entries (entry_type, payment_id, amount_paise, direction, memo, created_by)
       VALUES ('refund', $1, $2, 'debit', 'Refund processed', $3)`,
      [refund.rows[0]!.payment_id, refund.rows[0]!.amount_paise, req.authUser!.id],
    );
    res.json({ ok: true });
  } catch (error) {
    next(error);
  }
});

adminApiRouter.get("/reports", async (req, res, next) => {
  try {
    const { from, to } = reportRange(req.query as Record<string, unknown>);
    const collections = await query(
      `SELECT COALESCE(SUM(gross_amount_paise),0) AS collections FROM payments WHERE status='verified' AND verified_at::date BETWEEN $1 AND $2`,
      [from, to],
    );
    const bySubject = await query(
      `SELECT s.name, COALESCE(SUM(p.gross_amount_paise),0) AS collections
       FROM payments p
       JOIN teacher_assignments ta ON ta.id = p.assignment_id
       JOIN tuition_requests tr ON tr.id = ta.tuition_request_id
       JOIN subjects s ON s.id = tr.subject_id
       WHERE p.status='verified' AND p.verified_at::date BETWEEN $1 AND $2
       GROUP BY s.name ORDER BY collections DESC`,
      [from, to],
    );
    const byClass = await query(
      `SELECT COALESCE(cl.name, 'Unassigned') AS name, COALESCE(SUM(p.gross_amount_paise),0) AS collections
       FROM payments p
       JOIN teacher_assignments ta ON ta.id = p.assignment_id
       JOIN tuition_requests tr ON tr.id = ta.tuition_request_id
       LEFT JOIN class_levels cl ON cl.id = tr.class_level_id
       WHERE p.status='verified' AND p.verified_at::date BETWEEN $1 AND $2
       GROUP BY 1 ORDER BY collections DESC`,
      [from, to],
    );
    const byTeacher = await query(
      `SELECT u.full_name AS name, COALESCE(SUM(p.gross_amount_paise),0) AS collections
       FROM payments p
       JOIN teacher_assignments ta ON ta.id = p.assignment_id
       JOIN users u ON u.id = ta.teacher_user_id
       WHERE p.status='verified' AND p.verified_at::date BETWEEN $1 AND $2
       GROUP BY u.full_name ORDER BY collections DESC`,
      [from, to],
    );
    const extras = await query(
      `SELECT
         COALESCE((SELECT SUM(pc.commission_amount_paise) FROM platform_commissions pc JOIN payments p ON p.id = pc.payment_id WHERE p.verified_at::date BETWEEN $1 AND $2),0) AS commission,
         COALESCE((SELECT SUM(te.payable_paise) FROM teacher_earnings te JOIN payments p ON p.id = te.payment_id WHERE p.verified_at::date BETWEEN $1 AND $2),0) AS teacher_earnings,
         COALESCE((SELECT SUM(amount_paise) FROM teacher_payouts WHERE status='paid' AND confirmed_at::date BETWEEN $1 AND $2),0) AS payouts,
         COALESCE((SELECT SUM(amount_paise) FROM teacher_payouts WHERE status <> 'paid' AND created_at::date BETWEEN $1 AND $2),0) AS pending_payouts,
         COALESCE((SELECT SUM(amount_paise) FROM refunds WHERE status='processed' AND COALESCE(processed_at, created_at)::date BETWEEN $1 AND $2),0) AS refunds,
         COALESCE((SELECT SUM(gross_amount_paise) FROM payments WHERE status IN ('pending','awaiting_verification') AND created_at::date BETWEEN $1 AND $2),0) AS outstanding`,
      [from, to],
    );
    const periods = await query(
      `SELECT
         COALESCE(SUM(gross_amount_paise) FILTER (WHERE verified_at::date = CURRENT_DATE),0) AS daily,
         COALESCE(SUM(gross_amount_paise) FILTER (WHERE verified_at >= date_trunc('week', CURRENT_DATE)),0) AS weekly,
         COALESCE(SUM(gross_amount_paise) FILTER (WHERE verified_at >= date_trunc('month', CURRENT_DATE)),0) AS monthly,
         COALESCE(SUM(gross_amount_paise) FILTER (WHERE verified_at >= date_trunc('year', CURRENT_DATE)),0) AS yearly
       FROM payments WHERE status='verified'`,
    );
    res.json({
      collectionsPaise: Number(collections.rows[0]?.collections ?? 0),
      bySubject: bySubject.rows,
      byClass: byClass.rows,
      byTeacher: byTeacher.rows,
      commissionPaise: Number(extras.rows[0]?.commission ?? 0),
      teacherEarningsPaise: Number(extras.rows[0]?.teacher_earnings ?? 0),
      payoutsPaise: Number(extras.rows[0]?.payouts ?? 0),
      pendingPayoutsPaise: Number(extras.rows[0]?.pending_payouts ?? 0),
      refundsPaise: Number(extras.rows[0]?.refunds ?? 0),
      outstandingPaise: Number(extras.rows[0]?.outstanding ?? 0),
      dailyPaise: Number(periods.rows[0]?.daily ?? 0),
      weeklyPaise: Number(periods.rows[0]?.weekly ?? 0),
      monthlyPaise: Number(periods.rows[0]?.monthly ?? 0),
      yearlyPaise: Number(periods.rows[0]?.yearly ?? 0),
    });
  } catch (error) {
    next(error);
  }
});

adminApiRouter.get("/reports.csv", async (req, res, next) => {
  try {
    const { from, to } = reportRange(req.query as Record<string, unknown>);
    const rows = await query(
      `SELECT invoice_number, gross_amount_paise, commission_paise, teacher_payable_paise, status
       FROM invoices WHERE created_at::date BETWEEN $1 AND $2 ORDER BY created_at DESC`,
      [from, to],
    );
    const csv = ["invoice_number,gross_paise,commission_paise,teacher_payable_paise,status"]
      .concat(rows.rows.map((row) => `${row.invoice_number},${row.gross_amount_paise},${row.commission_paise},${row.teacher_payable_paise},${row.status}`))
      .join("\n");
    res.setHeader("Content-Type", "text/csv");
    res.setHeader("Content-Disposition", "attachment; filename=tuitionconnect-report.csv");
    res.send(csv);
  } catch (error) {
    next(error);
  }
});

adminApiRouter.get("/reports.pdf", async (req, res, next) => {
  try {
    const { from, to } = reportRange(req.query as Record<string, unknown>);
    const collections = await query(
      `SELECT COALESCE(SUM(gross_amount_paise),0) AS collections FROM payments WHERE status='verified' AND verified_at::date BETWEEN $1 AND $2`,
      [from, to],
    );
    const commission = await query(
      `SELECT COALESCE(SUM(pc.commission_amount_paise),0) AS commission
       FROM platform_commissions pc JOIN payments p ON p.id = pc.payment_id
       WHERE p.verified_at::date BETWEEN $1 AND $2`,
      [from, to],
    );
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", "attachment; filename=tuitionconnect-report.pdf");
    const doc = new PDFDocument();
    doc.pipe(res);
    doc.fontSize(18).text("TuitionConnect financial report");
    doc.moveDown();
    doc.fontSize(12).text(`Period: ${from} to ${to}`);
    doc.text(`Verified collections: ${(Number(collections.rows[0]?.collections ?? 0) / 100).toFixed(2)} INR`);
    doc.text(`Platform commission: ${(Number(commission.rows[0]?.commission ?? 0) / 100).toFixed(2)} INR`);
    doc.end();
  } catch (error) {
    next(error);
  }
});

adminApiRouter.get("/audit-logs", async (req, res, next) => {
  try {
    const { page, pageSize, offset } = parsePagination(req.query as Record<string, unknown>);
    const result = await query(`SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT $1 OFFSET $2`, [pageSize, offset]);
    const total = await query<{ count: string }>(`SELECT count(*)::text AS count FROM audit_logs`);
    res.json({ logs: result.rows, page, pageSize, total: Number(total.rows[0]?.count ?? 0) });
  } catch (error) {
    next(error);
  }
});

adminApiRouter.post("/support/:id", validateBody(supportReplySchema), async (req, res, next) => {
  try {
    await query(`UPDATE support_tickets SET status=$2, admin_response=$3, updated_by=$4 WHERE id=$1`, [
      req.params.id,
      req.body.status ?? "in_progress",
      req.body.adminResponse ?? null,
      req.authUser!.id,
    ]);
    res.json({ ok: true });
  } catch (error) {
    next(error);
  }
});

adminApiRouter.post("/announcements", validateBody(announcementSchema), async (req, res, next) => {
  try {
    await query(`INSERT INTO announcements (title, body, audience, created_by) VALUES ($1,$2,$3,$4)`, [
      req.body.title,
      req.body.body,
      req.body.audience ?? "all",
      req.authUser!.id,
    ]);
    const users = await query<{ id: string }>(
      `SELECT u.id FROM users u JOIN roles r ON r.id = u.role_id
       WHERE u.status='active' AND ($1='all' OR r.code=$1)`,
      [req.body.audience ?? "all"],
    );
    for (const user of users.rows) {
      await notifyUser({ userId: user.id, title: req.body.title, body: req.body.body, category: "announcement" });
    }
    res.status(201).json({ ok: true });
  } catch (error) {
    next(error);
  }
});

adminApiRouter.post("/schedules", validateBody(scheduleSchema), async (req, res, next) => {
  try {
    const assignment = await query<{ id: string; teacher_user_id: string; student_id: string; parent_user_id: string }>(
      `SELECT ta.id, ta.teacher_user_id, tr.student_id, tr.parent_user_id
       FROM teacher_assignments ta
       JOIN tuition_requests tr ON tr.id = ta.tuition_request_id
       JOIN subscriptions sub ON sub.assignment_id = ta.id
       WHERE ta.id=$1 AND ta.status='admin_approved' AND sub.status IN ('active','grace')`,
      [req.body.assignmentId],
    );
    if (!assignment.rowCount) throw new AppError(409, "ASSIGNMENT_INACTIVE", "Classes can be scheduled only for an active approved assignment.");
    const row = assignment.rows[0]!;
    await assertNoTeacherConflict(row.teacher_user_id, req.body.startsAt, req.body.endsAt);
    const schedule = await query<{ id: string }>(
      `INSERT INTO class_schedules (assignment_id, teacher_user_id, student_id, starts_at, ends_at, title, duration_minutes)
       VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id`,
      [row.id, row.teacher_user_id, row.student_id, req.body.startsAt, req.body.endsAt, req.body.title ?? "Tuition class", req.body.durationMinutes ?? 60],
    );
    await notifyUser({ userId: row.parent_user_id, title: "Class scheduled", body: "An administrator added a class to the timetable.", category: "class" });
    await notifyUser({ userId: row.teacher_user_id, title: "Class scheduled", body: "An administrator added a class to the timetable.", category: "class" });
    await writeAudit(req.authUser!.id, "schedule.override", "class_schedule", schedule.rows[0]!.id, { action: "create" }, req);
    res.status(201).json({ scheduleId: schedule.rows[0]!.id });
  } catch (error) {
    next(error);
  }
});

adminApiRouter.put("/schedules/:id", validateBody(scheduleMoveSchema), async (req, res, next) => {
  try {
    const schedule = await query<{ id: string; teacher_user_id: string; student_id: string }>(`SELECT id, teacher_user_id, student_id FROM class_schedules WHERE id=$1`, [req.params.id]);
    if (!schedule.rowCount) throw new AppError(404, "NOT_FOUND", "Class not found.");
    await assertNoTeacherConflict(schedule.rows[0]!.teacher_user_id, req.body.startsAt, req.body.endsAt, routeParam(req.params.id));
    await query(`UPDATE class_schedules SET starts_at=$2, ends_at=$3, duration_minutes=$4 WHERE id=$1`, [
      req.params.id,
      req.body.startsAt,
      req.body.endsAt,
      req.body.durationMinutes ?? 60,
    ]);
    const parent = await query<{ parent_user_id: string }>(`SELECT parent_user_id FROM student_profiles WHERE id=$1`, [schedule.rows[0]!.student_id]);
    await notifyUser({ userId: parent.rows[0]!.parent_user_id, title: "Class rescheduled", body: "An administrator changed a class time.", category: "class" });
    await notifyUser({ userId: schedule.rows[0]!.teacher_user_id, title: "Class rescheduled", body: "An administrator changed a class time.", category: "class" });
    await writeAudit(req.authUser!.id, "schedule.override", "class_schedule", routeParam(req.params.id), { action: "move" }, req);
    res.json({ ok: true });
  } catch (error) {
    next(error);
  }
});

adminApiRouter.get("/reschedule-requests", async (_req, res, next) => {
  try {
    const result = await query(
      `SELECT rr.*, cs.title, cs.starts_at, cs.ends_at, u.full_name AS requested_by_name
       FROM reschedule_requests rr
       JOIN class_schedules cs ON cs.id = rr.class_schedule_id
       JOIN users u ON u.id = rr.requested_by
       ORDER BY rr.created_at DESC`,
    );
    res.json({ requests: result.rows });
  } catch (error) {
    next(error);
  }
});

adminApiRouter.post("/reschedule-requests/:id/review", validateBody(rescheduleReviewSchema), async (req, res, next) => {
  try {
    const requestRow = await query<{
      id: string;
      class_schedule_id: string;
      proposed_starts_at: string;
      proposed_ends_at: string;
      teacher_user_id: string;
      status: string;
    }>(
      `SELECT rr.*, cs.teacher_user_id
       FROM reschedule_requests rr
       JOIN class_schedules cs ON cs.id = rr.class_schedule_id
       WHERE rr.id=$1`,
      [req.params.id],
    );
    const row = requestRow.rows[0];
    if (!row) throw new AppError(404, "NOT_FOUND", "Reschedule request not found.");
    if (row.status !== "pending") throw new AppError(409, "ALREADY_REVIEWED", "This request was already reviewed.");
    if (req.body.approve) {
      await assertNoTeacherConflict(row.teacher_user_id, row.proposed_starts_at, row.proposed_ends_at, row.class_schedule_id);
      await query(`UPDATE class_schedules SET starts_at=$2, ends_at=$3 WHERE id=$1`, [
        row.class_schedule_id,
        row.proposed_starts_at,
        row.proposed_ends_at,
      ]);
    }
    await query(`UPDATE reschedule_requests SET status=$2, reviewed_by=$3 WHERE id=$1`, [
      req.params.id,
      req.body.approve ? "approved" : "rejected",
      req.authUser!.id,
    ]);
    res.json({ ok: true });
  } catch (error) {
    next(error);
  }
});

adminApiRouter.get("/notification-templates", async (_req, res, next) => {
  try {
    res.json({ templates: (await query(`SELECT * FROM notification_templates ORDER BY code`)).rows });
  } catch (error) {
    next(error);
  }
});

adminApiRouter.put("/notification-templates/:code", validateBody(templateSchema), async (req, res, next) => {
  try {
    await query(
      `UPDATE notification_templates SET title=$2, body=$3, is_active=$4, updated_at=now() WHERE code=$1`,
      [req.params.code, req.body.title, req.body.body, req.body.isActive ?? true],
    );
    res.json({ ok: true });
  } catch (error) {
    next(error);
  }
});

adminApiRouter.get("/settings/platform", async (_req, res, next) => {
  try {
    res.json({ settings: await getPaymentSettings() });
  } catch (error) {
    next(error);
  }
});

sharedApiRouter.get("/plans", async (_req, res, next) => {
  try {
    res.json({ plans: (await query(`SELECT * FROM tuition_plans WHERE is_active=true ORDER BY monthly_fee_paise`)).rows });
  } catch (error) {
    next(error);
  }
});
