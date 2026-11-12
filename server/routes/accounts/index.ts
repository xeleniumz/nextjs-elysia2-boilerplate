import { Elysia, t } from "elysia";
import { responseHandler } from "../../plugins/response";

export const accounts = new Elysia({
  name: "accounts",
  prefix: "/accounts",
})
  .use(responseHandler)
  .get("/", ({ requestId }) => ({
    message: "Accounts route",
    requestId,
  }));
