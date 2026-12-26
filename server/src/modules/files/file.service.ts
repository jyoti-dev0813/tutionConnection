import { mkdir, readFile } from "node:fs/promises";
import { createReadStream } from "node:fs";
import { Readable } from "node:stream";
import { extname, resolve } from "node:path";
import { randomUUID } from "node:crypto";
import type { Request } from "express";
import { getStore } from "@netlify/blobs";
import multer from "multer";
import { env } from "../../config/env.js";
import { query } from "../../database/pool.js";
import { AppError } from "../../utils/http.js";
import { isNetlifyRuntime } from "../../utils/netlify-runtime.js";

const ALLOWED_MIME = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
]);

const MAX_BYTES = 5 * 1024 * 1024;

function useBlobStorage(): boolean {
  return isNetlifyRuntime();
}

function uploadStore() {
  return getStore("tuitionconnect-uploads");
}

export async function ensureUploadDir(): Promise<string> {
  const dir = resolve(process.cwd(), env.UPLOAD_DIR.startsWith(".") ? `../${env.UPLOAD_DIR}` : env.UPLOAD_DIR);
  await mkdir(dir, { recursive: true });
  return dir;
}

export const uploadMiddleware = multer({
  storage: useBlobStorage()
    ? multer.memoryStorage()
    : multer.diskStorage({
        destination: async (_req, _file, cb) => {
          try {
            cb(null, await ensureUploadDir());
          } catch (error) {
            cb(error as Error, "");
          }
        },
        filename: (_req, file, cb) => {
          cb(null, `${randomUUID()}${extname(file.originalname).toLowerCase()}`);
        },
      }),
  limits: { fileSize: MAX_BYTES },
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED_MIME.has(file.mimetype)) {
      cb(new AppError(400, "INVALID_FILE_TYPE", "Only PDF, Word and image files are allowed."));
      return;
    }
    cb(null, true);
  },
});

export async function saveUploadedFile(req: Request, purpose: string) {
  if (!req.file || !req.authUser) {
    throw new AppError(400, "FILE_REQUIRED", "Please choose a file to upload.");
  }

  const storedName = req.file.filename || `${randomUUID()}${extname(req.file.originalname).toLowerCase()}`;
  if (useBlobStorage()) {
    const bytes = req.file.buffer ?? (req.file.path ? await readFile(req.file.path) : null);
    if (!bytes) {
      throw new AppError(400, "FILE_REQUIRED", "Please choose a file to upload.");
    }
    await uploadStore().set(storedName, Uint8Array.from(bytes).buffer);
  }

  const result = await query<{ id: string }>(
    `INSERT INTO uploaded_files (owner_user_id, purpose, original_name, stored_name, mime_type, size_bytes)
     VALUES ($1, $2, $3, $4, $5, $6)
     RETURNING id`,
    [req.authUser.id, purpose, req.file.originalname, storedName, req.file.mimetype, req.file.size],
  );

  return { id: result.rows[0]!.id, originalName: req.file.originalname };
}

export async function getAuthorizedFile(fileId: string, userId: string, role: string) {
  const result = await query<{
    id: string;
    owner_user_id: string;
    stored_name: string;
    mime_type: string;
    original_name: string;
    purpose: string;
  }>(`SELECT * FROM uploaded_files WHERE id = $1`, [fileId]);
  const file = result.rows[0];
  if (!file) {
    throw new AppError(404, "NOT_FOUND", "File not found.");
  }

  if (role === "admin" || file.owner_user_id === userId) {
    return file;
  }

  if (file.purpose === "payment_proof" && role === "admin") {
    return file;
  }

  const material = await query(
    `SELECT sm.id
     FROM study_materials sm
     JOIN teacher_assignments ta ON ta.id = sm.assignment_id
     JOIN tuition_requests tr ON tr.id = ta.tuition_request_id
     WHERE sm.file_id = $1
       AND ta.status = 'admin_approved'
       AND (ta.teacher_user_id = $2 OR (tr.parent_user_id = $2 AND sm.visibility = 'assigned'))`,
    [fileId, userId],
  );
  if (material.rowCount) {
    return file;
  }

  const homework = await query(
    `SELECT h.id
     FROM homework h
     JOIN student_profiles sp ON sp.id = h.student_id
     WHERE (h.attachment_file_id = $1 OR EXISTS (
       SELECT 1 FROM homework_submissions hs WHERE hs.homework_id = h.id AND hs.file_id = $1
     ))
     AND (h.teacher_user_id = $2 OR sp.parent_user_id = $2)`,
    [fileId, userId],
  );
  if (homework.rowCount) {
    return file;
  }

  const qualification = await query(
    `SELECT tq.id
     FROM teacher_qualifications tq
     JOIN teacher_profiles tp ON tp.id = tq.teacher_profile_id
     WHERE tq.file_id = $1 AND (tp.user_id = $2 OR $3 = 'admin')`,
    [fileId, userId, role],
  );
  if (qualification.rowCount) {
    return file;
  }

  throw new AppError(403, "FORBIDDEN", "You cannot access this file.");
}

export async function streamStoredFile(storedName: string) {
  if (useBlobStorage()) {
    const data = await uploadStore().get(storedName, { type: "arrayBuffer" });
    if (!data) {
      throw new AppError(404, "NOT_FOUND", "File not found.");
    }
    return Readable.from(Buffer.from(data));
  }

  const dir = await ensureUploadDir();
  return createReadStream(resolve(dir, storedName));
}
