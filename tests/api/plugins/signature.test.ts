import { beforeAll, expect, test } from "bun:test";

// The module reads the secret on import, so set it first.
process.env.API_SECRET_KEY = "test-secret";
let sig: typeof import("@/server/plugins/signature");
beforeAll(async () => {
  sig = await import("@/server/plugins/signature");
});

const PATH = "/api/inquiry";
const BODY = '{"ref":"0041"}';

const headersFor = (body = BODY, overrides: Record<string, string> = {}) =>
  new Headers({ ...sig.generateSignature("POST", PATH, body), ...overrides });

const verify = (headers: Headers, body = BODY) =>
  sig.verifySignature("POST", PATH, async () => body, headers);

const reason = (p: Promise<unknown>) =>
  p.then(
    () => "ok",
    (e) => e.details?.reason ?? e.code,
  );

test("accepts a signed request once, then rejects the replay", async () => {
  const h = headersFor();
  expect(await reason(verify(h))).toBe("ok");
  expect(await reason(verify(h))).toBe("nonce already used");
});

test("rejects a changed body", async () => {
  expect(await reason(verify(headersFor(), BODY + " "))).toBe(
    "signature mismatch",
  );
});

test("rejects an old timestamp", async () => {
  const old = String(Math.floor(Date.now() / 1000) - 301);
  expect(await reason(verify(headersFor(BODY, { "x-timestamp": old })))).toBe(
    "expired timestamp",
  );
});

test("rejects missing headers", async () => {
  expect(await reason(verify(new Headers()))).toBe("missing headers");
});

test("rejects a body over the size limit before reading it", async () => {
  const h = headersFor(BODY, { "content-length": String(11 * 1024 * 1024) });
  expect(await reason(verify(h))).toBe("PAYLOAD_TOO_LARGE");
});

test("guard: excluded paths pass, unsigned paths fail", async () => {
  const { Elysia } = await import("elysia");
  const { responseHandler } = await import("@/server/plugins/response");
  const app = new Elysia()
    .use(responseHandler)
    .use(sig.signatureGuard({ exclude: ["/public/*"] }))
    .get("/public/ping", () => "pong")
    .get("/private", () => "secret");

  const pub = await app.handle(new Request("http://x/public/ping"));
  expect(pub.status).toBe(200);

  const priv = await app.handle(new Request("http://x/private"));
  expect(priv.status).toBe(401);
  expect((await priv.json()).error.code).toBe("INVALID_SIGNATURE");
});
