// Every error the API can return. `code` (the key) is what clients branch on;
// `message` is for humans and can change freely.
export const ERRORS = {
  // 4xx — client problems
  BAD_REQUEST: { status: 400, message: "Bad request" },
  VALIDATION_ERROR: { status: 422, message: "Invalid request data" },
  INVALID_SIGNATURE: { status: 401, message: "Invalid request signature" },
  NOT_FOUND: { status: 404, message: "Route not found" },
  PAYLOAD_TOO_LARGE: { status: 413, message: "Payload too large" },

  // 5xx — our side or upstream
  UPSTREAM_ERROR: {
    status: 502,
    message: "Upstream service is temporarily unavailable",
  },
  INTERNAL_ERROR: { status: 500, message: "Internal server error" },
} as const satisfies Record<string, { status: number; message: string }>;

export type ErrorCode = keyof typeof ERRORS;

/** Throw this from any route or util to return a typed error response. */
export class AppError extends Error {
  constructor(
    public code: ErrorCode,
    public details?: unknown,
    message?: string,
  ) {
    super(message ?? ERRORS[code].message);
  }

  get status() {
    return ERRORS[this.code].status;
  }
}
