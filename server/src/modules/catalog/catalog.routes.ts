import { Router } from "express";
import { query } from "../../database/pool.js";
import { validateBody } from "../../middleware/validate.js";
import { contactSchema } from "../../validators/auth.js";

export const catalogRouter = Router();

catalogRouter.get("/subjects", async (_req, res, next) => {
  try {
    const result = await query(
      `SELECT id, slug, name, description
       FROM subjects
       WHERE is_active = true
       ORDER BY sort_order, name`,
    );
    res.setHeader("Cache-Control", "public, max-age=60");
    res.json({ subjects: result.rows });
  } catch (error) {
    next(error);
  }
});

catalogRouter.get("/class-levels", async (_req, res, next) => {
  try {
    const result = await query(
      `SELECT id, slug, name, description
       FROM class_levels
       WHERE is_active = true
       ORDER BY sort_order, name`,
    );
    res.setHeader("Cache-Control", "public, max-age=60");
    res.json({ classLevels: result.rows });
  } catch (error) {
    next(error);
  }
});

catalogRouter.post("/contact", validateBody(contactSchema), async (req, res, next) => {
  try {
    await query(
      `INSERT INTO contact_inquiries (full_name, email, phone, topic, message)
       VALUES ($1, $2, $3, $4, $5)`,
      [req.body.fullName, req.body.email, req.body.phone ?? null, req.body.topic, req.body.message],
    );
    res.status(201).json({ ok: true, message: "Thank you. We have received your message." });
  } catch (error) {
    next(error);
  }
});
