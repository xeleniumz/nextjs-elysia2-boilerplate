// Every error the API can return. `code` (the key) is what clients branch on;
// `message` is for humans and can change freely.
export const ERRORS = {
  // 4xx — client problems
  BAD_REQUEST: { status: 400, message: "คำขอไม่ถูกต้อง" },
  VALIDATION_ERROR: { status: 422, message: "ข้อมูลที่ส่งมาไม่ถูกต้อง" },
  INVALID_SIGNATURE: { status: 401, message: "ลายเซ็นไม่ถูกต้อง" },
  NOT_FOUND: { status: 404, message: "ไม่พบเส้นทางที่ร้องขอ" },
  PAYLOAD_TOO_LARGE: { status: 413, message: "ข้อมูลที่ส่งมามีขนาดใหญ่เกินไป" },

  // 5xx — our side or upstream
  UPSTREAM_ERROR: {
    status: 502,
    message: "ระบบตรวจสอบสลิปไม่พร้อมใช้งานชั่วคราว",
  },
  INTERNAL_ERROR: { status: 500, message: "เกิดข้อผิดพลาดภายในระบบ" },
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
