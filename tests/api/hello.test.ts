import { expect, test } from "bun:test";
import { app } from "@/server/app";

const get = (query: string) =>
  app.handle(new Request(`http://x/api/hello${query}`));

test("hello greets by name", async () => {
  const res = await get("?name=Ada");
  expect(res.status).toBe(200);
  expect((await res.json()).data).toEqual({ message: "Hello Ada" });
});

test("hello defaults to World", async () => {
  const res = await get("");
  expect((await res.json()).data).toEqual({ message: "Hello World" });
});

test("a service AppError becomes an error response", async () => {
  const res = await get("?name=error");
  expect(res.status).toBe(400);
  expect((await res.json()).error.code).toBe("BAD_REQUEST");
});
