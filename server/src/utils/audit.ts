import type { Request } from "express";
import { query } from "../database/pool.js";

export async function writeAudit(
  actorUserId: string | null,
  action: string,
  entityType: string,
  entityId: string | null,
  metadata: Record<string, unknown> = {},
  req?: Request,
): Promise<void> {
  await query(
    `INSERT INTO audit_logs (actor_user_id, action, entity_type, entity_id, metadata, ip_address)
     VALUES ($1, $2, $3, $4, $5::jsonb, $6)`,
    [actorUserId, action, entityType, entityId, JSON.stringify(metadata), req?.ip ?? null],
  );
}
