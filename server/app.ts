import { Elysia, t } from "elysia";
import { responseHandler, ok } from "./plugins/response";
import { securityHeaders } from "./plugins/security";
import { accounts } from "./routes/accounts";

/** The whole API. Next mounts it in app/api/[[...slugs]]/route.ts; tests call app.handle(). */
export const app = new Elysia({ name: "api", prefix: "/api" })
  .use(responseHandler)
  .use(securityHeaders)
  // Feature routes go in server/routes/<feature>/ (index.ts, service.ts, model.ts) and are .use()d here.
  .get("/", ({ requestId }) => ok("Hello Nextjs", requestId))
  .use(accounts)
  .post(
    "/",
    {
      body: t.Object({
        name: t.String(),
      }),
    },
    ({ body, requestId }) => ok(body, requestId),
  );
