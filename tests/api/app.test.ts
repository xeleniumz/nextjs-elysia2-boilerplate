import { expect, test } from "bun:test";
import { app } from "@/server/app";

const post = (body: string) =>
  app.handle(
    new Request("http://x/api", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body,
    }),
  );

test("bad body returns the error format", async () => {
  const res = await post(JSON.stringify({ name: 1 }));
  expect(res.status).toBe(422);
  const json = await res.json();
  expect(json.success).toBe(false);
  expect(json.error.code).toBe("VALIDATION_ERROR");
  expect(json.meta.requestId).toBe(res.headers.get("x-request-id"));
});

test("unknown route returns the error format", async () => {
  const res = await app.handle(new Request("http://x/api/nope"));
  expect(res.status).toBe(404);
  expect((await res.json()).error.code).toBe("NOT_FOUND");
});

test("request goes through, with security headers", async () => {
  const res = await post(JSON.stringify({ name: "a" }));
  expect(res.status).toBe(200);
  const json = await res.json();
  expect(json.success).toBe(true);
  expect(json.data).toEqual({ name: "a" });
  expect(json.meta.requestId).toBe(res.headers.get("x-request-id"));
  expect(res.headers.get("x-content-type-options")).toBe("nosniff");
  expect(res.headers.get("cross-origin-resource-policy")).toBe("same-origin");
});
