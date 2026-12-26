import { create } from "zustand";
import { api, resetCsrfToken } from "@/services/api";
import type { AuthUser } from "@/types/auth";

interface AuthState {
  user: AuthUser | null;
  status: "idle" | "loading" | "ready";
  setUser: (user: AuthUser | null) => void;
  bootstrap: () => Promise<void>;
  login: (email: string, password: string) => Promise<AuthUser>;
  register: (input: {
    fullName: string;
    email: string;
    password: string;
    phone?: string;
    role: "parent" | "teacher";
  }) => Promise<AuthUser>;
  logout: () => Promise<void>;
}

export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  status: "idle",
  setUser: (user) => set({ user }),
  bootstrap: async () => {
    set({ status: "loading" });
    try {
      const response = await api.get<{ user: AuthUser | null }>("/auth/me");
      set({ user: response.data.user, status: "ready" });
    } catch {
      set({ user: null, status: "ready" });
    }
  },
  login: async (email, password) => {
    const response = await api.post<{ user: AuthUser }>("/auth/login", { email, password });
    resetCsrfToken();
    set({ user: response.data.user, status: "ready" });
    return response.data.user;
  },
  register: async (input) => {
    const response = await api.post<{ user: AuthUser }>("/auth/register", input);
    resetCsrfToken();
    set({ user: response.data.user, status: "ready" });
    return response.data.user;
  },
  logout: async () => {
    await api.post("/auth/logout");
    resetCsrfToken();
    set({ user: null, status: "ready" });
  },
}));
