import "server-only";
import { treaty } from "@elysia/eden";

import { app } from "@/server/app";

/** Server components / server actions: calls the Elysia app in-process, no HTTP hop. */
export const api = treaty(app).api;
