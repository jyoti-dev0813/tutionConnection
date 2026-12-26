import { z } from "zod";

const uuid = z.string().uuid();
const optionalUuid = z.preprocess((value) => (value === "" || value === undefined ? null : value), uuid.nullable().optional());

export const parentProfileSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  phone: z.string().trim().max(30).optional().nullable(),
  city: z.string().trim().max(80).optional().nullable(),
  addressLine: z.string().trim().max(200).optional().nullable(),
});

export const childSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  schoolName: z.string().trim().max(160).optional().nullable(),
  classLevelId: optionalUuid,
  preferredSubjects: z.string().trim().max(200).optional().nullable(),
  notes: z.string().trim().max(2000).optional().nullable(),
  dateOfBirth: z.string().trim().max(20).optional().nullable(),
  availabilityNotes: z.string().trim().max(500).optional().nullable(),
});

export const tuitionRequestSchema = z.object({
  studentId: uuid,
  subjectId: uuid,
  classLevelId: optionalUuid,
  preferredSchedule: z.string().trim().max(200).optional().nullable(),
  preferredTiming: z.string().trim().max(200).optional().nullable(),
  preferredTeacherId: optionalUuid,
  monthlyBudgetPaise: z.coerce.number().int().positive().optional().nullable(),
  notes: z.string().trim().max(2000).optional().nullable(),
  planId: optionalUuid,
});

export const availabilitySchema = z.object({
  studentId: uuid.optional(),
  weekday: z.coerce.number().int().min(0).max(6),
  startTime: z.string().regex(/^\d{2}:\d{2}/),
  endTime: z.string().regex(/^\d{2}:\d{2}/),
});

export const parentAvailabilitySchema = availabilitySchema.extend({
  studentId: uuid,
});

export const paymentProofSchema = z.object({
  fileId: uuid,
  note: z.string().trim().max(500).optional().nullable(),
});

export const feedbackSchema = z.object({
  assignmentId: uuid,
  rating: z.coerce.number().int().min(1).max(5),
  comment: z.string().trim().max(2000).optional().nullable(),
});

export const teacherProfileSchema = z.object({
  fullName: z.string().trim().min(2).max(120).optional(),
  phone: z.string().trim().max(30).optional().nullable(),
  headline: z.string().trim().max(200).optional().nullable(),
  bio: z.string().trim().max(4000).optional().nullable(),
  experienceYears: z.coerce.number().int().min(0).max(60).optional().nullable(),
  qualificationSummary: z.string().trim().max(2000).optional().nullable(),
  city: z.string().trim().max(80).optional().nullable(),
  languages: z.string().trim().max(200).optional().nullable(),
  subjectIds: z.array(uuid).optional(),
  classLevelIds: z.array(uuid).optional(),
});

export const qualificationSchema = z.object({
  title: z.string().trim().min(2).max(160),
  institution: z.string().trim().max(160).optional().nullable(),
  yearCompleted: z.coerce.number().int().min(1950).max(2100).optional().nullable(),
  documentUrl: z.string().trim().max(500).optional().nullable(),
  fileId: optionalUuid,
});

export const offerResponseSchema = z.object({
  accept: z.boolean(),
});

export const progressNotesSchema = z.object({
  improvementNotes: z.string().trim().max(2000).optional().nullable(),
  teacherFeedback: z.string().trim().max(2000).optional().nullable(),
});

export const scheduleSchema = z.object({
  assignmentId: uuid,
  title: z.string().trim().max(160).optional(),
  startsAt: z.string().min(8),
  endsAt: z.string().min(8),
  durationMinutes: z.coerce.number().int().min(15).max(240).optional(),
  recurrenceRule: z.preprocess((value) => (value === "" || value === undefined ? null : value), z.string().trim().max(40).nullable().optional()),
});

export const scheduleMoveSchema = z.object({
  startsAt: z.string().min(8),
  endsAt: z.string().min(8),
  durationMinutes: z.coerce.number().int().min(15).max(240).optional(),
});

export const rescheduleSchema = z.object({
  startsAt: z.string().min(8),
  endsAt: z.string().min(8),
  reason: z.string().trim().max(500).optional().nullable(),
});

export const cancelSchema = z.object({
  reason: z.string().trim().max(500).optional().nullable(),
});

export const attendanceSchema = z.object({
  userId: uuid,
  status: z.enum(["present", "absent", "late", "excused"]),
  complete: z.boolean().optional(),
});

export const homeworkSchema = z.object({
  assignmentId: uuid,
  title: z.string().trim().min(2).max(160),
  instructions: z.string().trim().max(4000).optional().nullable(),
  dueAt: z.preprocess((value) => (value === "" || value === undefined ? null : value), z.string().nullable().optional()),
  maxMarks: z.coerce.number().int().min(1).max(1000).optional().nullable(),
  fileId: optionalUuid,
});

export const homeworkSubmitSchema = z.object({
  answerText: z.string().trim().max(8000).optional().nullable(),
  fileId: optionalUuid,
});

export const homeworkReviewSchema = z.object({
  marks: z.coerce.number().min(0).max(1000),
  feedback: z.string().trim().min(1).max(2000),
});

export const materialSchema = z.object({
  title: z.string().trim().min(2).max(160),
  description: z.string().trim().max(2000).optional().nullable(),
  assignmentId: optionalUuid,
  subjectId: optionalUuid,
  classLevelId: optionalUuid,
  fileId: uuid,
  visibility: z.enum(["assigned", "private"]).optional(),
});

export const messageSchema = z.object({
  body: z.string().trim().min(1).max(4000),
});

export const supportSchema = z.object({
  subject: z.string().trim().min(2).max(160),
  message: z.string().trim().min(2).max(4000),
});

export const userStatusSchema = z.object({
  status: z.enum(["active", "suspended"]),
});

export const verificationSchema = z.object({
  approve: z.boolean(),
  notes: z.string().trim().max(2000).optional().nullable(),
});

export const catalogItemSchema = z.object({
  slug: z.string().trim().min(2).max(80),
  name: z.string().trim().min(2).max(120),
  description: z.string().trim().max(500).optional().nullable(),
});

export const planSchema = z.object({
  name: z.string().trim().min(2).max(120),
  subjectId: optionalUuid,
  classLevelId: optionalUuid,
  monthlyFeePaise: z.coerce.number().int().positive(),
  classesPerWeek: z.coerce.number().int().min(1).max(14).optional(),
  durationMinutes: z.coerce.number().int().min(15).max(240).optional(),
});

export const requestReviewSchema = z.object({
  status: z.enum(["submitted", "under_review", "matching", "assigned", "cancelled"]),
});

export const assignmentOfferSchema = z.object({
  tuitionRequestId: uuid,
  teacherUserId: uuid,
  monthlyFeePaise: z.coerce.number().int().positive(),
});

export const assignmentApproveSchema = z.object({
  notes: z.string().trim().max(500).optional().nullable(),
});

export const assignmentReplaceSchema = z.object({
  teacherUserId: uuid,
  monthlyFeePaise: z.coerce.number().int().positive(),
});

export const paymentVerifySchema = z.object({
  approve: z.boolean(),
  bankReference: z.string().trim().max(120).optional().nullable(),
  notes: z.string().trim().max(500).optional().nullable(),
});

export const payoutPaySchema = z.object({
  transferReference: z.string().trim().min(2).max(120),
});

export const refundSchema = z.object({
  paymentId: uuid,
  amountPaise: z.coerce.number().int().positive(),
  reason: z.string().trim().min(2).max(500),
});

export const supportReplySchema = z.object({
  status: z.enum(["open", "in_progress", "resolved"]).optional(),
  adminResponse: z.string().trim().max(4000).optional().nullable(),
});

export const announcementSchema = z.object({
  title: z.string().trim().min(2).max(160),
  body: z.string().trim().min(2).max(4000),
  audience: z.enum(["all", "parent", "teacher"]).optional(),
});

export const rescheduleReviewSchema = z.object({
  approve: z.boolean(),
});

export const templateSchema = z.object({
  title: z.string().trim().min(2).max(160),
  body: z.string().trim().min(2).max(2000),
  isActive: z.boolean().optional(),
});
