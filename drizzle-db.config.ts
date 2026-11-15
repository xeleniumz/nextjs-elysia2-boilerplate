import "dotenv/config";
import fs from "fs";

import { defineConfig } from "drizzle-kit";

const prefix = "DB_EXAMPLE";
const dbPath = "./server/libs/db/drizzle";
const pathName = prefix.split("_")[1].toLowerCase();

const DB_USERNAME = process.env[`${prefix}_USERNAME`];
const DB_PASSWORD = process.env[`${prefix}_PASSWORD`];
const DB_HOST = process.env[`${prefix}_HOST`];
const DB_PORT = process.env[`${prefix}_PORT`];
const DB_DATABASE = process.env[`${prefix}_DATABASE`];

// check path if not exist create path
if (!fs.existsSync(`${dbPath}/${pathName}`)) {
  fs.mkdirSync(`${dbPath}/${pathName}`, { recursive: true });
}

const DB_URL = `mysql://${DB_USERNAME}:${DB_PASSWORD}@${DB_HOST}:${DB_PORT}/${DB_DATABASE}`;

export default defineConfig({
  out: `${dbPath}/${pathName}`,
  schema: `${dbPath}/${pathName}/schema.ts`,
  dialect: "mysql",
  dbCredentials: {
    url: DB_URL,
  },
});
