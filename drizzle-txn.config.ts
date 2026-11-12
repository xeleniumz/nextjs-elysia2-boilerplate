import "dotenv/config";
import { defineConfig } from "drizzle-kit";

const prefix = "DB_TXN";
const DB_USERNAME = process.env[`${prefix}_USERNAME`];
const DB_PASSWORD = process.env[`${prefix}_PASSWORD`];
const DB_HOST = process.env[`${prefix}_HOST`];
const DB_PORT = process.env[`${prefix}_PORT`];
const DB_DATABASE = process.env[`${prefix}_DATABASE`];

const DB_URL = `mysql://${DB_USERNAME}:${DB_PASSWORD}@${DB_HOST}:${DB_PORT}/${DB_DATABASE}`;

export default defineConfig({
  out: "./drizzle/txn",
  schema: "./drizzle/txn/schema.ts",
  dialect: "mysql",
  dbCredentials: {
    url: DB_URL,
  },
});
