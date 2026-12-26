import { Router } from "express";
import { requireAuth, requireRole } from "../../middleware/auth.js";
import { validateBody } from "../../middleware/validate.js";
import { paymentSettingsSchema } from "../../validators/auth.js";
import { getPaymentSettings, updatePaymentSettings } from "./settings.service.js";

export const settingsRouter = Router();

settingsRouter.get("/payment", requireAuth, requireRole("admin"), async (_req, res, next) => {
  try {
    const settings = await getPaymentSettings();
    res.json({ settings });
  } catch (error) {
    next(error);
  }
});

settingsRouter.put("/payment", requireAuth, requireRole("admin"), validateBody(paymentSettingsSchema), async (req, res, next) => {
  try {
    const settings = await updatePaymentSettings(req.body, req.authUser!.id);
    res.json({ settings });
  } catch (error) {
    next(error);
  }
});
