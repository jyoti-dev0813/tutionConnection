import { query } from "../../database/pool.js";
import { AppError } from "../../utils/http.js";

export async function assertNoTeacherConflict(
  teacherUserId: string,
  startsAt: string,
  endsAt: string,
  ignoreScheduleId?: string,
): Promise<void> {
  const result = await query(
    `SELECT id FROM class_schedules
     WHERE teacher_user_id = $1
       AND status = 'scheduled'
       AND starts_at < $3
       AND ends_at > $2
       AND ($4::uuid IS NULL OR id <> $4)
     LIMIT 1`,
    [teacherUserId, startsAt, endsAt, ignoreScheduleId ?? null],
  );
  if (result.rowCount) {
    throw new AppError(409, "SCHEDULE_CONFLICT", "This teacher already has a class during the selected time.");
  }
}
