import { Elysia, t } from "elysia";

import { responseHandler } from "../../plugins/response";

// Example feature: copy this folder to start a new one, then .use() it in src/app.ts.
export const hello = new Elysia({ prefix: "/hello", name: "hello" })
  .use(responseHandler)
  .get(
    "/",
    {
      query: t.Object({
        name: t.Optional(t.String({ minLength: 1, maxLength: 50 })),
      }),
    },
    async ({ requestId, query: { name } }) => {
      return { requestId, name };
    },
  );
