export type RoleCode = "parent" | "teacher" | "admin";

export interface AuthUser {
  id: string;
  email: string;
  fullName: string;
  phone: string | null;
  role: RoleCode;
  status: string;
  emailVerified: boolean;
}

export interface SessionRecord {
  id: string;
  userId: string;
  expiresAt: Date;
}
