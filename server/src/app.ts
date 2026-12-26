import { existsSync } from "node:fs";
import { resolve } from "node:path";
import cookieParser from "cookie-parser";
import cors from "cors";
import express from "express";
import helmet from "helmet";
import { env } from "./config/env.js";
import { attachSession } from "./middleware/auth.js";
import { csrfProtection } from "./middleware/csrf.js";
import { errorHandler, notFoundHandler } from "./middleware/error-handler.js";
import { globalRateLimit } from "./middleware/rate-limit.js";
import { apiRouter } from "./routes/index.js";
import { currentModuleDir } from "./utils/module-dir.js";

function clientDistDir(): string | null {
  const moduleDir = currentModuleDir();
  const candidates = [
    resolve(moduleDir, "../../client/dist"),
    resolve(moduleDir, "../../../client/dist"),
    resolve(moduleDir, "../client/dist"),
    resolve(moduleDir, "client/dist"),
    resolve(moduleDir, "../../../../client/dist"),
    resolve(process.cwd(), "../client/dist"),
    resolve(process.cwd(), "client/dist"),
    resolve(process.cwd(), "../../client/dist"),
  ];
  return candidates.find((dir) => existsSync(resolve(dir, "index.html"))) ?? null;
}

export function createApp() {
  const app = express();
  const jitsiOrigin = `https://${env.JITSI_DOMAIN}`;

  app.set("trust proxy", 1);
  app.disable("x-powered-by");
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'"],
          styleSrc: ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
          fontSrc: ["'self'", "https://fonts.gstatic.com", "data:"],
          imgSrc: ["'self'", "data:", "blob:"],
          connectSrc: ["'self'", "ws:", "wss:"],
          frameSrc: ["'self'", jitsiOrigin],
          mediaSrc: ["'self'", "blob:", jitsiOrigin],
          workerSrc: ["'self'", "blob:"],
          objectSrc: ["'none'"],
          baseUri: ["'self'"],
          formAction: ["'self'"],
          upgradeInsecureRequests: null,
        },
      },
      crossOriginEmbedderPolicy: false,
    }),
  );
  app.use(
    cors({
      origin: env.CLIENT_ORIGIN,
      credentials: true,
    }),
  );
  app.use(globalRateLimit);
  app.use(express.json({ limit: "1mb" }));
  app.use(cookieParser());
  app.use(attachSession);
  app.use("/api", csrfProtection);
  app.use("/api", apiRouter);

  const distDir = clientDistDir();
  if (distDir) {
    app.use(express.static(distDir, { index: false, fallthrough: true }));
    app.use((req, res, next) => {
      if (req.method !== "GET" && req.method !== "HEAD") {
        next();
        return;
      }
      if (req.path.startsWith("/api") || req.path.startsWith("/socket.io")) {
        next();
        return;
      }
      res.sendFile(resolve(distDir, "index.html"));
    });
  }

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
