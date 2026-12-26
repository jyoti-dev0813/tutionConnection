import { createServer } from "node:http";
import type { Config } from "@netlify/server";
import { onShutdown, onStart } from "@netlify/server";
import { createApp } from "../../server/src/app.js";
import { env } from "../../server/src/config/env.js";
import { bootstrapAdmin } from "../../server/src/database/bootstrap-admin.js";
import { runMigrations } from "../../server/src/database/migrate.js";
import { checkDatabaseConnection, pool } from "../../server/src/database/pool.js";
import { seedFoundation } from "../../server/src/database/seed.js";
import { startScheduler } from "../../server/src/jobs/scheduler.js";
import { attachSockets } from "../../server/src/sockets/index.js";

onStart(async () => {
  await runMigrations();
  await seedFoundation();
  if (env.ADMIN_EMAIL && env.ADMIN_PASSWORD) {
    await bootstrapAdmin();
  }
  await checkDatabaseConnection();
  startScheduler();
});

const app = createApp();
const server = createServer(app);
attachSockets(server);

onShutdown(async ({ drained }) => {
  await drained;
  await pool.end();
});

export default server;

export const config: Config = {
  includedFiles: ["../../database/migrations/**", "../../client/dist/**"],
};
