import { Elysia, NotFound, ParseError, ValidationError } from "elysia";
import { AppError, type ErrorCode } from "../libs/errors";

type Meta = { requestId: string; timestamp: string };

export type SuccessBody<T> = { success: true; data: T; meta: Meta };
export type ErrorBody = {
  success: false;
  error: { code: ErrorCode; message: string; details?: unknown };
  meta: Meta;
};

const meta = (requestId: string): Meta => ({
  requestId,
  timestamp: new Date().toISOString(),
});

/** Wrap a successful result in the standard envelope. */
export const ok = <T>(data: T, requestId: string): SuccessBody<T> => ({
  success: true,
  data,
  meta: meta(requestId),
});

// Accept a caller-supplied request id only if it looks safe; otherwise make one.
const REQUEST_ID_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;

const toAppError = (error: unknown): AppError => {
  if (error instanceof AppError) return error;

  // Elysia wraps anything thrown while parsing the body in a ParseError —
  // unwrap it to keep our own error code if one is inside.
  if (error instanceof ParseError) {
    const cause = (error as { cause?: unknown }).cause;
    return cause instanceof AppError ? cause : new AppError("BAD_REQUEST");
  }

  // Elysia v2 reports invalid file types as validation errors too.
  if (error instanceof ValidationError) {
    return new AppError(
      "VALIDATION_ERROR",
      error.all?.map((e) => ({ field: e.path, message: e.message })),
    );
  }

  if (error instanceof NotFound) return new AppError("NOT_FOUND");

  return new AppError("INTERNAL_ERROR");
};

/**
 * Register once on the root app. Adds `requestId` to every handler's context,
 * sets the `x-request-id` header, and turns every error into an ErrorBody.
 */
export const responseHandler = new Elysia({ name: "response-handler" })
  .onRequest(({ request, set }) => {
    const incoming = request.headers.get("x-request-id");
    set.headers["x-request-id"] =
      incoming && REQUEST_ID_PATTERN.test(incoming)
        ? incoming
        : crypto.randomUUID();
  })
  .derive("global", ({ set }) => ({
    requestId: set.headers["x-request-id"] as string,
  }))
  .onError("global", ({ error, set }): ErrorBody => {
    const requestId =
      (set.headers["x-request-id"] as string | undefined) ??
      crypto.randomUUID();
    const appError = toAppError(error);

    // Our own AppErrors are expected: one line is enough (the util that threw
    // it already logged the details). Anything else is a crash: log the stack.
    if (error instanceof AppError) {
      if (appError.status >= 500) {
        console.error(`[${requestId}] ${appError.code} (${appError.status})`);
      }
    } else if (appError.status >= 500) {
      console.error(`[${requestId}]`, error);
    }

    set.status = appError.status;
    set.headers["x-request-id"] = requestId;

    return {
      success: false,
      error: {
        code: appError.code,
        message: appError.message,
        ...(appError.details !== undefined && { details: appError.details }),
      },
      meta: meta(requestId),
    };
  });
