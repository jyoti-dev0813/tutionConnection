import { env } from "../config/env.js";
import { hashPassword } from "../utils/crypto.js";
import { pool, query, withTransaction } from "./pool.js";

export async function bootstrapAdmin(): Promise<void> {
  if (!env.ADMIN_EMAIL || !env.ADMIN_PASSWORD) {
    throw new Error("ADMIN_EMAIL and ADMIN_PASSWORD must be set to bootstrap the first admin.");
  }

  const existingAdmin = await query(
    `SELECT u.id FROM users u JOIN roles r ON r.id = u.role_id WHERE r.code = 'admin' LIMIT 1`,
  );
  if (existingAdmin.rowCount) {
    console.log("An admin account already exists. Bootstrap skipped.");
    return;
  }

  const existingEmail = await query(`SELECT id FROM users WHERE lower(email) = lower($1)`, [env.ADMIN_EMAIL]);
  if (existingEmail.rowCount) {
    throw new Error("ADMIN_EMAIL is already used by a non-admin account.");
  }

  const passwordHash = await hashPassword(env.ADMIN_PASSWORD);

  await withTransaction(async (client) => {
    const role = await client.query<{ id: string }>(`SELECT id FROM roles WHERE code = 'admin'`);
    const roleId = role.rows[0]?.id;
    if (!roleId) {
      throw new Error("Admin role is missing. Run migrations and seed first.");
    }

    await client.query(
      `INSERT INTO users (email, password_hash, full_name, role_id, status, email_verified_at)
       VALUES (lower($1), $2, $3, $4, 'active', now())`,
      [env.ADMIN_EMAIL, passwordHash, env.ADMIN_FULL_NAME ?? "TuitionConnect Admin", roleId],
    );
  });

  console.log(`Admin account created for ${env.ADMIN_EMAIL}.`);
}

const isDirectRun = process.argv[1]?.includes("bootstrap-admin");

if (isDirectRun) {
  bootstrapAdmin()
    .then(async () => {
      await pool.end();
    })
    .catch(async (error) => {
      console.error(error);
      await pool.end();
      process.exit(1);
    });
}
