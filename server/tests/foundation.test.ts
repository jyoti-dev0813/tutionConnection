import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { runMigrations } from "../src/database/migrate.js";
import { seedFoundation } from "../src/database/seed.js";
import { splitTuition } from "../src/utils/money.js";
import { hashPassword, verifyPassword } from "../src/utils/crypto.js";

const app = createApp();

async function csrfAgent() {
  const agent = request.agent(app);
  const csrf = await agent.get("/api/auth/csrf");
  return { agent, token: csrf.body.csrfToken as string };
}

describe("TuitionConnect Phase 1 foundation", () => {
  beforeAll(async () => {
    await runMigrations();
    await seedFoundation();
  });

  afterAll(async () => {
    // Keep the shared pool open for subsequent test files.
  });

  it("reports a healthy API and database connection", async () => {
    const response = await request(app).get("/api/health");
    expect(response.status).toBe(200);
    expect(response.body.ok).toBe(true);
    expect(response.body.database).toBe("connected");
  });

  it("hashes passwords with bcrypt and never stores plain text", async () => {
    const hash = await hashPassword("ParentPass1");
    expect(hash).not.toContain("ParentPass1");
    expect(hash.startsWith("$2")).toBe(true);
    expect(await verifyPassword("ParentPass1", hash)).toBe(true);
  });

  it("splits tuition using configurable commission settings", () => {
    const split = splitTuition(150_000, {
      mode: "fixed",
      fixedPaise: 50_000,
      percentBps: 0,
      taxPaise: 0,
      feePaise: 0,
    });
    expect(split.commissionPaise).toBe(50_000);
    expect(split.teacherPayablePaise).toBe(100_000);
  });

  it("registers a parent and rejects public admin registration", async () => {
    const { agent, token } = await csrfAgent();
    const email = `parent.${Date.now()}@example.com`;

    const registered = await agent
      .post("/api/auth/register")
      .set("x-csrf-token", token)
      .send({
        fullName: "Test Parent",
        email,
        password: "ParentPass1",
        role: "parent",
      });

    expect(registered.status).toBe(201);
    expect(registered.body.user.role).toBe("parent");

    const adminAgent = await csrfAgent();
    const adminAttempt = await adminAgent.agent
      .post("/api/auth/register")
      .set("x-csrf-token", adminAgent.token)
      .send({
        fullName: "Not Allowed",
        email: `admin.${Date.now()}@example.com`,
        password: "AdminPass12",
        role: "admin",
      });

    expect(adminAttempt.status).toBe(400);
  });

  it("logs in, returns the current user, and enforces role checks", async () => {
    const { agent, token } = await csrfAgent();
    const email = `teacher.${Date.now()}@example.com`;

    await agent.post("/api/auth/register").set("x-csrf-token", token).send({
      fullName: "Test Teacher",
      email,
      password: "TeacherPass1",
      role: "teacher",
    });

    const me = await agent.get("/api/auth/me");
    expect(me.status).toBe(200);
    expect(me.body.user.role).toBe("teacher");

    const parentOnly = await agent.get("/api/parent/overview");
    expect(parentOnly.status).toBe(403);

    const teacherOverview = await agent.get("/api/teacher/overview");
    expect(teacherOverview.status).toBe(200);
  });

  it("rejects mutating requests without a CSRF token", async () => {
    const response = await request(app).post("/api/auth/login").send({
      email: "nobody@example.com",
      password: "Whatever12",
    });
    expect(response.status).toBe(403);
  });

  it("returns a null user for unauthenticated session checks", async () => {
    const response = await request(app).get("/api/auth/me");
    expect(response.status).toBe(200);
    expect(response.body.user).toBeNull();
  });

  it("returns public catalogue data without authentication", async () => {
    const subjects = await request(app).get("/api/catalog/subjects");
    const classes = await request(app).get("/api/catalog/class-levels");
    expect(subjects.status).toBe(200);
    expect(subjects.body.subjects.length).toBeGreaterThan(0);
    expect(classes.status).toBe(200);
    expect(classes.body.classLevels.length).toBeGreaterThan(0);
  });
});
