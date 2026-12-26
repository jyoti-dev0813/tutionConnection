import { createServer } from "node:http";
import { resolve } from "node:path";
import { createApp } from "./app.js";
import { env } from "./config/env.js";
import { bootstrapAdmin } from "./database/bootstrap-admin.js";
import { runMigrations } from "./database/migrate.js";
import { checkDatabaseConnection } from "./database/pool.js";
import { seedFoundation } from "./database/seed.js";
import { attachSockets } from "./sockets/index.js";
import { startScheduler } from "./jobs/scheduler.js";
import { currentModuleFile } from "./utils/module-dir.js";

export async function startTuitionConnect() {
  if (process.env.NETLIFY || process.env.RUN_MIGRATIONS_ON_START === "true") {
    await runMigrations();
    await seedFoundation();
    if (env.ADMIN_EMAIL && env.ADMIN_PASSWORD) {
      await bootstrapAdmin();
    }
  }

  await checkDatabaseConnection();
  const app = createApp();
  const server = createServer(app);
  attachSockets(server);
  startScheduler();

  await new Promise<void>((resolveListen) => {
    server.listen(env.PORT, () => {
      console.log(`TuitionConnect API listening on port ${env.PORT}`);
      resolveListen();
    });
  });

  return server;
}

const isDirectRun = Boolean(process.argv[1] && currentModuleFile() === resolve(process.argv[1]));

if (isDirectRun) {
  startTuitionConnect().catch((error) => {
    console.error("Failed to start TuitionConnect API", error);
    process.exit(1);
  });
}
