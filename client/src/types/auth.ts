export type RoleCode = "parent" | "teacher" | "admin";

export interface AuthUser {
  id: string;
  email: string;
  fullName: string;
  phone: string | null;
  role: RoleCode;
  status: string;
  emailVerified?: boolean;
}

export function dashboardPathForRole(role: RoleCode): string {
  if (role === "admin") return "/admin";
  if (role === "teacher") return "/teacher";
  return "/parent";
}
