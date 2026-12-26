import { Buffer } from "node:buffer";
import request from "supertest";
import { beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { bootstrapAdmin } from "../src/database/bootstrap-admin.js";
import { runMigrations } from "../src/database/migrate.js";
import { seedFoundation } from "../src/database/seed.js";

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

describe("TuitionConnect file upload and authorization", () => {
  const stamp = Date.now();
  const parentEmail = `parent.files.${stamp}@example.com`;
  const teacherEmail = `teacher.files.${stamp}@example.com`;
  const otherEmail = `parent.other.${stamp}@example.com`;

  beforeAll(async () => {
    process.env.PAYMENTS_LIVE = "true";
    process.env.VIDEO_ENABLED = "true";
    await runMigrations();
    await seedFoundation();
    await bootstrapAdmin();
  });

  it("rejects invalid uploads, private materials and unauthorised downloads", async () => {
    const parentId = await register("parent", parentEmail, "ParentPass1", "File Parent");
    const teacherId = await register("teacher", teacherEmail, "TeacherPass1", "File Teacher");
    await register("parent", otherEmail, "ParentPass1", "Other Parent");
    expect(parentId).toBeTruthy();

    const admin = await session(process.env.ADMIN_EMAIL ?? "admin@tuitionconnect.local", process.env.ADMIN_PASSWORD ?? "");
    const verify = await admin.agent.post(`/api/admin/verification/${teacherId}`).set("x-csrf-token", admin.token).send({ approve: true });
    expect(verify.status).toBe(200);

    const parent = await session(parentEmail, "ParentPass1");
    const invalidChild = await parent.agent.post("/api/parent/children").set("x-csrf-token", parent.token).send({ fullName: "A" });
    expect(invalidChild.status).toBe(400);

    const subjects = await parent.agent.get("/api/catalog/subjects");
    expect(subjects.headers["cache-control"]).toContain("max-age=60");
    const classes = await parent.agent.get("/api/catalog/class-levels");
    const child = await parent.agent.post("/api/parent/children").set("x-csrf-token", parent.token).send({
      fullName: "File Student",
      classLevelId: classes.body.classLevels[0].id,
    });
    expect(child.status).toBe(201);

    const tuition = await parent.agent.post("/api/parent/tuition-requests").set("x-csrf-token", parent.token).send({
      studentId: child.body.child.id,
      subjectId: subjects.body.subjects[0].id,
      classLevelId: classes.body.classLevels[0].id,
    });
    expect(tuition.status).toBe(201);

    const offer = await admin.agent.post("/api/admin/assignments").set("x-csrf-token", admin.token).send({
      tuitionRequestId: tuition.body.request.id,
      teacherUserId: teacherId,
      monthlyFeePaise: 150000,
    });
    expect(offer.status).toBe(201);

    const teacher = await session(teacherEmail, "TeacherPass1");
    await teacher.agent.post(`/api/teacher/offers/${offer.body.assignment.id}/respond`).set("x-csrf-token", teacher.token).send({ accept: true });
    await admin.agent.post(`/api/admin/assignments/${offer.body.assignment.id}/approve`).set("x-csrf-token", admin.token).send({ notes: "Approved" });

    const payments = await parent.agent.get("/api/parent/payments");
    const payment = payments.body.payments[0];
    const proofUpload = await parent.agent
      .post("/api/files/upload")
      .set("x-csrf-token", parent.token)
      .field("purpose", "payment_proof")
      .attach("file", png, { filename: "proof.png", contentType: "image/png" });
    expect(proofUpload.status).toBe(201);
    await parent.agent.post(`/api/parent/payments/${payment.id}/proof`).set("x-csrf-token", parent.token).send({ fileId: proofUpload.body.file.id });
    const stillPending = await parent.agent.get("/api/parent/payments");
    expect(stillPending.body.payments[0].status).toBe("awaiting_verification");

    const rejectedType = await teacher.agent
      .post("/api/files/upload")
      .set("x-csrf-token", teacher.token)
      .field("purpose", "study_material")
      .attach("file", Buffer.from("not-a-real-file"), { filename: "notes.exe", contentType: "application/x-msdownload" });
    expect(rejectedType.status).toBe(400);

    const privateUpload = await teacher.agent
      .post("/api/files/upload")
      .set("x-csrf-token", teacher.token)
      .field("purpose", "study_material")
      .attach("file", png, { filename: "private.png", contentType: "image/png" });
    expect(privateUpload.status).toBe(201);

    const privateMaterial = await teacher.agent.post("/api/teacher/materials").set("x-csrf-token", teacher.token).send({
      title: "Private notes",
      assignmentId: offer.body.assignment.id,
      fileId: privateUpload.body.file.id,
      visibility: "private",
    });
    expect(privateMaterial.status).toBe(201);

    const parentPrivate = await parent.agent.get(`/api/files/${privateUpload.body.file.id}`);
    expect(parentPrivate.status).toBe(403);

    const assignedUpload = await teacher.agent
      .post("/api/files/upload")
      .set("x-csrf-token", teacher.token)
      .field("purpose", "study_material")
      .attach("file", png, { filename: "assigned.png", contentType: "image/png" });
    const assignedMaterial = await teacher.agent.post("/api/teacher/materials").set("x-csrf-token", teacher.token).send({
      title: "Assigned notes",
      assignmentId: offer.body.assignment.id,
      fileId: assignedUpload.body.file.id,
      visibility: "assigned",
    });
    expect(assignedMaterial.status).toBe(201);

    const parentAssigned = await parent.agent.get(`/api/files/${assignedUpload.body.file.id}`);
    expect(parentAssigned.status).toBe(200);

    const stranger = await session(otherEmail, "ParentPass1");
    const strangerDownload = await stranger.agent.get(`/api/files/${assignedUpload.body.file.id}`);
    expect(strangerDownload.status).toBe(403);

    const logs = await admin.agent.get("/api/admin/audit-logs?page=1&pageSize=5");
    expect(logs.status).toBe(200);
    expect(Array.isArray(logs.body.logs)).toBe(true);
    expect(logs.body.pageSize).toBe(5);
    expect(logs.body.total).toBeGreaterThan(0);
  });
});
