import { drizzle } from "drizzle-orm/mysql2";
import mysql from "mysql2";

/** MySQL DATETIME columns store Bangkok local time; DO App runs in UTC. */
const DB_TIMEZONE = process.env.DB_TIMEZONE ?? "+07:00";
const isDev = process.env.NODE_ENV !== "production";

/** Reads <prefix>_HOST, _USERNAME, _PASSWORD, _DATABASE, _PORT from env. */
function createDb(prefix: string) {
  const env = (key: string) => process.env[`${prefix}_${key}`];
  // Callback pool: drizzle-orm sets client.config.supportBigNumbers, which
  // mysql2/promise pools do not expose. Drizzle calls .promise() itself.
  const pool = mysql.createPool({
    host: env("HOST"),
    user: env("USERNAME"),
    password: env("PASSWORD"),
    database: env("DATABASE"),
    port: Number(env("PORT") ?? "25060"),
    timezone: DB_TIMEZONE,
    ssl: { rejectUnauthorized: false },
  });
  return drizzle({ client: pool, logger: isDev });
}

// One line per database. Import with: import { dbTxn } from "../../libs/db";
export const dbTxn = createDb("DB_EXAMPLE");
