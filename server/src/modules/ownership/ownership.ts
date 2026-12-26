import { query } from "../../database/pool.js";
import { AppError } from "../../utils/http.js";

export async function assertParentOwnsStudent(parentUserId: string, studentId: string): Promise<void> {
  const result = await query(
    `SELECT id FROM student_profiles WHERE id = $1 AND parent_user_id = $2`,
    [studentId, parentUserId],
  );
  if (!result.rowCount) {
    throw new AppError(403, "FORBIDDEN", "You can only access your own student records.");
  }
}

export async function assertTeacherOwnsAssignment(teacherUserId: string, assignmentId: string): Promise<void> {
  const result = await query(
    `SELECT id FROM teacher_assignments WHERE id = $1 AND teacher_user_id = $2`,
    [assignmentId, teacherUserId],
  );
  if (!result.rowCount) {
    throw new AppError(403, "FORBIDDEN", "You can only access your own assignments.");
  }
}
