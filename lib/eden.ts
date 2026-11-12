import { treaty } from "@elysia/eden";

import type { app } from "@/server/app";

/**
 * Using `import type` keeps server-only modules (Drizzle, mysql2, node:buffer)
 * out of the client bundle. We only need the compile-time shape of `app`.
 */
const baseUrl =
  typeof window !== "undefined"
    ? window.location.origin
    : (process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000");

export const api = treaty<typeof app>(baseUrl, {
  fetch: {
    credentials: "include",
  },
}).api;
