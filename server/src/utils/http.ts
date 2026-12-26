export class AppError extends Error {
  readonly statusCode: number;
  readonly code: string;
  readonly details?: unknown;

  constructor(statusCode: number, code: string, message: string, details?: unknown) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

export function assertFound<T>(value: T | null | undefined, message = "Resource not found"): T {
  if (value === null || value === undefined) {
    throw new AppError(404, "NOT_FOUND", message);
  }
  return value;
}

export function routeParam(value: string | string[] | undefined, message = "A valid identifier is required."): string {
  if (typeof value === "string" && value.length > 0) {
    return value;
  }
  throw new AppError(400, "INVALID_ID", message);
}
