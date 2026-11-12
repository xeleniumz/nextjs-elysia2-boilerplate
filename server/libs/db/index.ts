import "dotenv/config";
import { drizzle } from "drizzle-orm/mysql2";
import mysql from "mysql2";

/** MySQL DATETIME columns store Bangkok local time; DO App runs in UTC. */
const DB_TIMEZONE = process.env.DB_TIMEZONE ?? "+07:00";

function createPool(config: {
  host?: string;
  user?: string;
  password?: string;
  database?: string;
  port?: string;
}) {
  // Callback pool: drizzle-orm sets client.config.supportBigNumbers, which
  // mysql2/promise pools do not expose. Drizzle calls .promise() itself.
  return mysql.createPool({
    host: config.host,
    user: config.user,
    password: config.password,
    database: config.database,
    port: Number(config.port ?? "25060"),
    timezone: DB_TIMEZONE,
    ssl: { rejectUnauthorized: false },
  });
}

const prefixes = ["DB_TXN"];
const isDev = process.env.NODE_ENV !== "production";

for (const prefix of prefixes) {
  const pool = createPool({
    host: process.env[`${prefix}_HOST`],
    user: process.env[`${prefix}_USERNAME`],
    password: process.env[`${prefix}_PASSWORD`],
    database: process.env[`${prefix}_DATABASE`],
    port: process.env[`${prefix}_PORT`],
  });
  const db = drizzle({ client: pool, logger: isDev });
  const name = prefix.replace("DB_", "");
  const dbName = `db${name.charAt(0).toUpperCase() + name.slice(1)}`;
  exports[dbName] = db;
}
