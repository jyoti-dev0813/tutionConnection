import { Router } from "express";
import { requireAuth, requireRole } from "../../middleware/auth.js";
import { query } from "../../database/pool.js";

export const parentRouter = Router();
export const teacherRouter = Router();
export const adminRouter = Router();

parentRouter.use(requireAuth, requireRole("parent"));
teacherRouter.use(requireAuth, requireRole("teacher"));
adminRouter.use(requireAuth, requireRole("admin"));

parentRouter.get("/overview", async (req, res, next) => {
  try {
    const parentId = req.authUser!.id;
    const [children, requests] = await Promise.all([
      query<{ count: string }>(`SELECT count(*)::text AS count FROM student_profiles WHERE parent_user_id = $1`, [parentId]),
      query<{ count: string }>(`SELECT count(*)::text AS count FROM tuition_requests WHERE parent_user_id = $1`, [parentId]),
    ]);
    res.json({
      childrenCount: Number(children.rows[0]?.count ?? 0),
      tuitionRequestCount: Number(requests.rows[0]?.count ?? 0),
      phase: 5,
      notice: "Use the parent dashboard screens for children, requests, payments and classes.",
    });
  } catch (error) {
    next(error);
  }
});

teacherRouter.get("/overview", async (req, res, next) => {
  try {
    const profile = await query(
      `SELECT verification_status, headline FROM teacher_profiles WHERE user_id = $1`,
      [req.authUser!.id],
    );
    res.json({
      profile: profile.rows[0] ?? null,
      phase: 5,
      notice: "Use the teacher dashboard for assignments, classes, homework and earnings.",
    });
  } catch (error) {
    next(error);
  }
});

adminRouter.get("/overview", async (_req, res, next) => {
  try {
    const [parents, teachers, requests] = await Promise.all([
      query<{ count: string }>(
        `SELECT count(*)::text AS count FROM users u JOIN roles r ON r.id = u.role_id WHERE r.code = 'parent'`,
      ),
      query<{ count: string }>(
        `SELECT count(*)::text AS count FROM users u JOIN roles r ON r.id = u.role_id WHERE r.code = 'teacher'`,
      ),
      query<{ count: string }>(`SELECT count(*)::text AS count FROM tuition_requests`),
    ]);
    res.json({
      parentCount: Number(parents.rows[0]?.count ?? 0),
      teacherCount: Number(teachers.rows[0]?.count ?? 0),
      tuitionRequestCount: Number(requests.rows[0]?.count ?? 0),
      phase: 5,
      notice: "Use the admin dashboard for matching, payments, payouts and reports.",
    });
  } catch (error) {
    next(error);
  }
});
