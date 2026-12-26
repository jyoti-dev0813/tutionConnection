import axios, { type AxiosError } from "axios";

export const api = axios.create({
  baseURL: "/api",
  withCredentials: true,
  headers: {
    "Content-Type": "application/json",
  },
});

let csrfToken: string | null = null;

export async function ensureCsrfToken(): Promise<string> {
  if (csrfToken) {
    return csrfToken;
  }
  const response = await api.get<{ csrfToken: string }>("/auth/csrf");
  csrfToken = response.data.csrfToken;
  return csrfToken;
}

api.interceptors.request.use(async (config) => {
  const method = config.method?.toUpperCase() ?? "GET";
  if (config.data instanceof FormData) {
    config.headers.delete("Content-Type");
  }
  if (!["GET", "HEAD", "OPTIONS"].includes(method)) {
    const token = await ensureCsrfToken();
    config.headers.set("x-csrf-token", token);
  }
  return config;
});

api.interceptors.response.use(
  (response) => {
    if (response.data?.csrfToken) {
      csrfToken = response.data.csrfToken as string;
    }
    return response;
  },
  (error: AxiosError<{ error?: { message?: string } }>) => {
    if (error.response?.status === 403 && error.response.data?.error?.message?.includes("Security check")) {
      csrfToken = null;
    }
    return Promise.reject(error);
  },
);

export function getApiErrorMessage(error: unknown, fallback = "Something went wrong. Please try again."): string {
  if (axios.isAxiosError(error)) {
    return error.response?.data?.error?.message ?? fallback;
  }
  return fallback;
}

export function resetCsrfToken(): void {
  csrfToken = null;
}
