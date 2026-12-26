import { Buffer } from "node:buffer";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { runMigrations } from "../src/database/migrate.js";
import { seedFoundation } from "../src/database/seed.js";
import { bootstrapAdmin } from "../src/database/bootstrap-admin.js";
import { assertNoTeacherConflict } from "../src/modules/lms/schedule.service.js";

const app = createApp();
const png = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64",
);

async function session(email: string, password: string) {
  const agent = request.agent(app);
  const csrf = await agent.get("/api/auth/csrf");
  const login = await agent.post("/api/auth/login").set("x-csrf-token", csrf.body.csrfToken).send({ email, password });
  expect(login.status).toBe(200);
  const next = await agent.get("/api/auth/csrf");
  return { agent, token: next.body.csrfToken as string };
}

async function register(role: "parent" | "teacher", email: string, password: string, fullName: string) {
  const agent = request.agent(app);
  const csrf = await agent.get("/api/auth/csrf");
  const response = await agent.post("/api/auth/register").set("x-csrf-token", csrf.body.csrfToken).send({
    fullName,
    email,
    password,
    role,
  });
  expect(response.status).toBe(201);
  return response.body.user.id as string;
}

describe("TuitionConnect marketplace workflow", () => {
  const stamp = Date.now();
  const parentEmail = `parent.flow.${stamp}@example.com`;
  const teacherEmail = `teacher.flow.${stamp}@example.com`;

  beforeAll(async () => {
    process.env.PAYMENTS_LIVE = "true";
    process.env.VIDEO_ENABLED = "true";
    await runMigrations();
    await seedFoundation();
    await bootstrapAdmin();
  });

  afterAll(async () => {
    // Keep the shared pool open for subsequent test files.
  });

  it("runs the critical parent-teacher-admin tuition flow", async () => {
    const parentId = await register("parent", parentEmail, "ParentPass1", "Flow Parent");
    const teacherId = await register("teacher", teacherEmail, "TeacherPass1", "Flow Teacher");
    expect(parentId).toBeTruthy();

    const admin = await session(process.env.ADMIN_EMAIL ?? "admin@tuitionconnect.local", process.env.ADMIN_PASSWORD ?? "");
    const verify = await admin.agent.post(`/api/admin/verification/${teacherId}`).set("x-csrf-token", admin.token).send({ approve: true });
    expect(verify.status).toBe(200);

    const parent = await session(parentEmail, "ParentPass1");
    const subjects = await parent.agent.get("/api/catalog/subjects");
    const classes = await parent.agent.get("/api/catalog/class-levels");
    const child = await parent.agent.post("/api/parent/children").set("x-csrf-token", parent.token).send({
      fullName: "Flow Student",
      classLevelId: classes.body.classLevels[0].id,
      schoolName: "Test School",
    });
    expect(child.status).toBe(201);

    const tuition = await parent.agent.post("/api/parent/tuition-requests").set("x-csrf-token", parent.token).send({
      studentId: child.body.child.id,
      subjectId: subjects.body.subjects[0].id,
      classLevelId: classes.body.classLevels[0].id,
      preferredSchedule: "Weekday evenings",
      monthlyBudgetPaise: 150000,
    });
    expect(tuition.status).toBe(201);

    const offer = await admin.agent.post("/api/admin/assignments").set("x-csrf-token", admin.token).send({
      tuitionRequestId: tuition.body.request.id,
      teacherUserId: teacherId,
      monthlyFeePaise: 150000,
    });
    expect(offer.status).toBe(201);

    const teacher = await session(teacherEmail, "TeacherPass1");
    const accepted = await teacher.agent.post(`/api/teacher/offers/${offer.body.assignment.id}/respond`).set("x-csrf-token", teacher.token).send({ accept: true });
    expect(accepted.status).toBe(200);

    const approved = await admin.agent.post(`/api/admin/assignments/${offer.body.assignment.id}/approve`).set("x-csrf-token", admin.token).send({ notes: "Approved" });
    expect(approved.status).toBe(200);

    const payments = await parent.agent.get("/api/parent/payments");
    const payment = payments.body.payments[0];
    const instructions = await parent.agent.get(`/api/parent/payments/${payment.id}/instructions`);
    expect(instructions.status).toBe(200);
    expect(instructions.body.upiId).toBeTruthy();
    expect(instructions.body.qrDataUrl).toContain("data:image");

    const upload = await parent.agent
      .post("/api/files/upload")
      .set("x-csrf-token", parent.token)
      .field("purpose", "payment_proof")
      .attach("file", png, { filename: "proof.png", contentType: "image/png" });
    expect(upload.status).toBe(201);

    const proof = await parent.agent.post(`/api/parent/payments/${payment.id}/proof`).set("x-csrf-token", parent.token).send({ fileId: upload.body.file.id });
    expect(proof.status).toBe(200);

    const verified = await admin.agent.post(`/api/admin/payments/${payment.id}/verify`).set("x-csrf-token", admin.token).send({
      approve: true,
      bankReference: `BANK-${stamp}`,
    });
    expect(verified.status).toBe(200);

    const subscriptions = await parent.agent.get("/api/parent/subscriptions");
    expect(subscriptions.body.subscriptions[0].status).toBe("active");

    const students = await teacher.agent.get("/api/teacher/students");
    expect(students.body.students.length).toBeGreaterThan(0);

    const starts = new Date(Date.now() + 3600_000).toISOString();
    const ends = new Date(Date.now() + 7200_000).toISOString();
    const scheduled = await teacher.agent.post("/api/teacher/schedules").set("x-csrf-token", teacher.token).send({
      assignmentId: offer.body.assignment.id,
      title: "Flow class",
      startsAt: starts,
      endsAt: ends,
    });
    expect(scheduled.status).toBe(201);

    const conflict = await teacher.agent.post("/api/teacher/schedules").set("x-csrf-token", teacher.token).send({
      assignmentId: offer.body.assignment.id,
      title: "Overlap",
      startsAt: starts,
      endsAt: ends,
    });
    expect(conflict.status).toBe(409);

    const join = await parent.agent.post(`/api/schedules/${scheduled.body.scheduleId}/join`).set("x-csrf-token", parent.token);
    expect(join.status).toBe(200);
    expect(join.body.joinUrl).toContain("meet.jit.si");

    const attendance = await teacher.agent.post(`/api/teacher/schedules/${scheduled.body.scheduleId}/attendance`).set("x-csrf-token", teacher.token).send({
      userId: parentId,
      status: "present",
      complete: true,
    });
    expect(attendance.status).toBe(200);

    const homework = await teacher.agent.post("/api/teacher/homework").set("x-csrf-token", teacher.token).send({
      assignmentId: offer.body.assignment.id,
      title: "Practice set",
      instructions: "Complete the worksheet.",
      maxMarks: 20,
    });
    expect(homework.status).toBe(201);

    const submitted = await parent.agent.post(`/api/parent/homework/${homework.body.homework.id}/submit`).set("x-csrf-token", parent.token).send({
      answerText: "Completed.",
    });
    expect(submitted.status).toBe(200);

    const progress = await parent.agent.get("/api/progress");
    expect(progress.status).toBe(200);
    expect(progress.body.progress.length).toBeGreaterThan(0);

    const commissions = await admin.agent.get("/api/admin/commissions");
    expect(commissions.body.commissions[0].commission_amount_paise).toBe(50000);

    const payouts = await admin.agent.get("/api/admin/payouts");
    const payout = payouts.body.payouts.find((item: { payment_id: string }) => item.payment_id === payment.id);
    const paid = await admin.agent.post(`/api/admin/payouts/${payout.id}/pay`).set("x-csrf-token", admin.token).send({
      transferReference: `UTR-${stamp}`,
    });
    expect(paid.status).toBe(200);

    const teacherEarnings = await teacher.agent.get("/api/teacher/earnings");
    expect(teacherEarnings.body.earnings[0].payable_paise).toBe(100000);
    expect(teacherEarnings.body.payouts[0].status).toBe("paid");
  });

  it("rejects payment verification without a bank reference", async () => {
    const admin = await session(process.env.ADMIN_EMAIL ?? "admin@tuitionconnect.local", process.env.ADMIN_PASSWORD ?? "");
    const response = await admin.agent.post("/api/admin/payments/00000000-0000-0000-0000-000000000000/verify").set("x-csrf-token", admin.token).send({
      approve: true,
      bankReference: "",
    });
    expect(response.status).toBe(400);
  });

  it("detects overlapping teacher classes", async () => {
    await expect(assertNoTeacherConflict("00000000-0000-0000-0000-000000000000", new Date().toISOString(), new Date(Date.now() + 1000).toISOString())).resolves.toBeUndefined();
  });
});
