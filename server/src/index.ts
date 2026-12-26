import { createServer } from "node:http";
import { createApp } from "./app.js";
import { env } from "./config/env.js";
import { checkDatabaseConnection } from "./database/pool.js";
import { attachSockets } from "./sockets/index.js";
import { startScheduler } from "./jobs/scheduler.js";

async function main() {
  await checkDatabaseConnection();
  const app = createApp();
  const server = createServer(app);
  attachSockets(server);
  startScheduler();

  server.listen(env.PORT, () => {
    console.log(`TuitionConnect API listening on http://localhost:${env.PORT}`);
  });
}

main().catch((error) => {
  console.error("Failed to start TuitionConnect API", error);
  process.exit(1);
});
