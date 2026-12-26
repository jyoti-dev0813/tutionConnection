import type { AuthUser } from "./auth.js";

declare global {
  namespace Express {
    interface Request {
      authUser?: AuthUser;
      sessionId?: string;
      requestId?: string;
    }
  }
}

export {};
