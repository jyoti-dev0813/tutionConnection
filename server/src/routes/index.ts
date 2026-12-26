import { Router } from "express";
import { checkDatabaseConnection } from "../database/pool.js";
import { authRouter } from "../modules/auth/auth.routes.js";
import { catalogRouter } from "../modules/catalog/catalog.routes.js";
import { adminRouter, parentRouter, teacherRouter } from "../modules/dashboard/dashboard.routes.js";
import { settingsRouter } from "../modules/settings/settings.routes.js";
import { adminApiRouter, filesRouter, parentApiRouter, sharedApiRouter, teacherApiRouter } from "../modules/platform/platform.routes.js";

export const apiRouter = Router();

apiRouter.get("/health", async (_req, res, next) => {
  try {
    await checkDatabaseConnection();
    res.json({
      ok: true,
      service: "tuitionconnect-api",
      phase: 5,
      database: "connected",
    });
  } catch (error) {
    next(error);
  }
});

apiRouter.use("/auth", authRouter);
apiRouter.use("/catalog", catalogRouter);
apiRouter.use("/files", filesRouter);
apiRouter.use("/parent", parentApiRouter);
apiRouter.use("/teacher", teacherApiRouter);
apiRouter.use("/admin", adminApiRouter);
apiRouter.use("/", sharedApiRouter);
apiRouter.use("/parent", parentRouter);
apiRouter.use("/teacher", teacherRouter);
apiRouter.use("/admin", adminRouter);
apiRouter.use("/admin/settings", settingsRouter);
