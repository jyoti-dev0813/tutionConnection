import { existsSync } from "node:fs";
import { readdir, readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { currentModuleDir, currentModuleFile } from "../utils/module-dir.js";
import { pool } from "./pool.js";

const moduleDir = currentModuleDir();
const migrationsDir =
  [
    resolve(moduleDir, "../../../database/migrations"),
    resolve(moduleDir, "../../../../database/migrations"),
    resolve(moduleDir, "../../database/migrations"),
    resolve(moduleDir, "../database/migrations"),
    resolve(moduleDir, "database/migrations"),
    resolve(process.cwd(), "../database/migrations"),
    resolve(process.cwd(), "database/migrations"),
    resolve(process.cwd(), "../../database/migrations"),
  ].find((candidate) => existsSync(candidate)) ?? resolve(moduleDir, "../../../database/migrations");

export async function runMigrations(): Promise<string[]> {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      id TEXT PRIMARY KEY,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )
  `);

  const files = (await readdir(migrationsDir)).filter((file) => file.endsWith(".sql")).sort();
  const applied: string[] = [];

  for (const file of files) {
    const already = await pool.query(`SELECT 1 FROM schema_migrations WHERE id = $1`, [file]);
    if (already.rowCount) {
      continue;
    }

    const sql = await readFile(resolve(migrationsDir, file), "utf8");
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      await client.query(sql);
      await client.query(`INSERT INTO schema_migrations (id) VALUES ($1) ON CONFLICT (id) DO NOTHING`, [file]);
      await client.query("COMMIT");
      applied.push(file);
      console.log(`Applied migration ${file}`);
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  }

  if (applied.length === 0) {
    console.log("No pending migrations.");
  }

  return applied;
}

const isDirectRun = Boolean(process.argv[1] && currentModuleFile() === resolve(process.argv[1]));

if (isDirectRun) {
  runMigrations()
    .then(async () => {
      await pool.end();
    })
    .catch(async (error) => {
      console.error(error);
      await pool.end();
      process.exit(1);
    });
}
