import {
  createHash,
  createHmac,
  randomUUID,
  timingSafeEqual,
} from "node:crypto";
import { Elysia } from "elysia";
import { AppError } from "../libs/errors";

const API_SECRET_KEY = process.env.API_SECRET_KEY ?? "";

/** How far a request's x-timestamp may be from server time, in seconds. */
const MAX_CLOCK_SKEW_SEC = 300;

/** Largest body the guard will read before the signature is checked. */
const MAX_BODY_BYTES = 10 * 1024 * 1024;

/*
 * What gets signed (client and server must build exactly the same string):
 *
 *   `${timestamp}.${nonce}.${METHOD}.${path}.${sha256Hex(rawBody)}`
 *
 *   timestamp  unix seconds, also sent as x-timestamp
 *   nonce      random string (UUID), also sent as x-nonce, single-use
 *   METHOD     upper-case HTTP method, e.g. "POST"
 *   path       URL path + query string, e.g. "/api/inquiry" or "/api/inquiry?ref=0041..."
 *   rawBody    the exact bytes sent (for multipart this includes the file)
 *
 *   x-signature = hex(HMAC-SHA256(API_SECRET_KEY, string above))
 */
type RawBody = ArrayBuffer | Uint8Array | string;

const sha256Hex = (body: RawBody) =>
  createHash("sha256")
    .update(body instanceof ArrayBuffer ? new Uint8Array(body) : body)
    .digest("hex");

const sign = (
  ts: string,
  nonce: string,
  method: string,
  path: string,
  body: RawBody,
) => {
  // An empty key lets anyone sign, so refuse instead of signing with it.
  if (!API_SECRET_KEY) throw new Error("API_SECRET_KEY is not set");
  return createHmac("sha256", API_SECRET_KEY)
    .update(`${ts}.${nonce}.${method.toUpperCase()}.${path}.${sha256Hex(body)}`)
    .digest("hex");
};

/** Client side: build the three headers for a request. */
export function generateSignature(method: string, path: string, body: RawBody) {
  const nonce = randomUUID();
  const ts = Math.floor(Date.now() / 1000).toString();
  return {
    "x-signature": sign(ts, nonce, method, path, body),
    "x-timestamp": ts,
    "x-nonce": nonce,
  };
}

// Nonces seen inside the timestamp window. In-memory, so this only blocks
// replays per process — use Redis (SET NX EX) if you run several instances.
const seenNonces = new Map<string, number>(); // nonce -> expiry (ms)
let lastSweep = 0;

const rememberNonce = (nonce: string) => {
  const now = Date.now();
  // Drop expired nonces at most once a minute, not on every request.
  if (now - lastSweep > 60_000) {
    lastSweep = now;
    for (const [n, exp] of seenNonces) if (exp <= now) seenNonces.delete(n);
  }
  if ((seenNonces.get(nonce) ?? 0) > now) return false;
  seenNonces.set(nonce, now + MAX_CLOCK_SKEW_SEC * 2 * 1000);
  return true;
};

const safeEqualHex = (a: string, b: string) => {
  const x = Buffer.from(a, "utf8");
  const y = Buffer.from(b, "utf8");
  return x.length === y.length && timingSafeEqual(x, y);
};

/** Server side: throws INVALID_SIGNATURE unless the request is correctly signed. */
export async function verifySignature(
  method: string,
  path: string,
  readBody: () => Promise<RawBody>,
  headers: Headers,
) {
  const signature = headers.get("x-signature");
  const ts = headers.get("x-timestamp");
  const nonce = headers.get("x-nonce");

  // Cheap header checks first, so bad requests are rejected before reading the body.
  if (!signature || !ts || !nonce || nonce.length > 128) {
    throw new AppError("INVALID_SIGNATURE", { reason: "missing headers" });
  }

  const tsNum = Number(ts);
  if (
    !Number.isInteger(tsNum) ||
    Math.abs(Date.now() / 1000 - tsNum) > MAX_CLOCK_SKEW_SEC
  ) {
    throw new AppError("INVALID_SIGNATURE", { reason: "expired timestamp" });
  }

  // Don't buffer a huge body for a request we can't trust yet.
  const length = Number(headers.get("content-length") ?? 0);
  if (!Number.isFinite(length) || length > MAX_BODY_BYTES) {
    throw new AppError("PAYLOAD_TOO_LARGE");
  }

  const body = await readBody();
  if (!safeEqualHex(signature, sign(ts, nonce, method, path, body))) {
    throw new AppError("INVALID_SIGNATURE", { reason: "signature mismatch" });
  }

  // Only remember nonces of valid requests, so junk can't fill the store.
  if (!rememberNonce(nonce)) {
    throw new AppError("INVALID_SIGNATURE", { reason: "nonce already used" });
  }
}

/** Read a request body, giving up as soon as it passes MAX_BODY_BYTES. */
const readCapped = async (request: Request) => {
  if (!request.body) return new Uint8Array();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for await (const chunk of request.body) {
    size += chunk.byteLength;
    if (size > MAX_BODY_BYTES) {
      throw new AppError("PAYLOAD_TOO_LARGE");
    }
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
};

type SignatureGuardOptions = {
  /** false = skip the check for every request (local dev only). Default true. */
  enabled?: boolean;
  /**
   * Full paths (incl. the /api prefix) that don't need a signature.
   *   "/api"          exactly /api (trailing slash ignored)
   *   "/api/public/*" /api/public and everything under it
   */
  exclude?: string[];
};

// "/api/" and "/api" should match the same exclude entry.
const normalizePath = (p: string) => (p.length > 1 ? p.replace(/\/+$/, "") : p);

const buildMatcher = (exclude: string[]) => {
  const exact = new Set<string>();
  const prefixes: string[] = [];
  for (const entry of exclude) {
    if (entry.endsWith("/*")) prefixes.push(normalizePath(entry.slice(0, -2)));
    else exact.add(normalizePath(entry));
  }
  return (path: string) => {
    const p = normalizePath(path);
    return (
      exact.has(p) ||
      prefixes.some((pre) => p === pre || p.startsWith(pre + "/"))
    );
  };
};

/**
 * Global signature check: register once on the root app, after
 * responseHandler and before any routes. Every request must be signed except
 * `exclude` paths and CORS preflight (OPTIONS).
 *
 *   app.use(responseHandler).use(signatureGuard({ exclude: ["/api"] }))
 *
 * It verifies a clone of the body, so Elysia still parses the original normally.
 */
export const signatureGuard = ({
  enabled = true,
  exclude = [],
}: SignatureGuardOptions = {}) => {
  if (!enabled) {
    console.warn(
      "[signatureGuard] DISABLED — requests are not signature-checked",
    );
  }
  const isExcluded = buildMatcher(exclude);

  return new Elysia({
    name: "signature-guard",
    seed: { enabled, exclude },
  }).onRequest(async ({ request }) => {
    if (!enabled || request.method === "OPTIONS") return;
    const url = new URL(request.url);
    if (isExcluded(url.pathname)) return;

    await verifySignature(
      request.method,
      url.pathname + url.search,
      () => readCapped(request.clone()),
      request.headers,
    );
  });
};
