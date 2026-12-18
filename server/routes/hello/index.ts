import { Elysia, t } from "elysia";

import { ok, responseHandler } from "../../plugins/response";
import { greet } from "./service";

// Example feature: copy this folder to start a new one, then .use() it in server/app.ts.
export const hello = new Elysia({ prefix: "/hello", name: "hello" })
  .use(responseHandler)
  .get(
    "/",
    {
      query: t.Object({
        name: t.Optional(t.String({ minLength: 1, maxLength: 50 })),
      }),
    },
    async ({ requestId, query: { name } }) => ok(await greet(name), requestId),
  );
