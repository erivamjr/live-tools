import { readFileSync } from "node:fs";
import { parseEnv } from "node:util";
import { fileURLToPath } from "node:url";
import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "./generated/prisma/client";
import { PrismaClient as PostgresClient } from "./generated/postgres/client";

export function databaseUrl() {
  if (process.env.DATABASE_URL) return process.env.DATABASE_URL;
  try { return parseEnv(readFileSync(new URL("../.env", import.meta.url), "utf8")).DATABASE_URL; }
  catch { return undefined; }
}

const postgresClients = new WeakSet<object>();

export function createDatabase(url = databaseUrl()): PrismaClient {
  if (url?.startsWith("postgres")) {
    const client = new PostgresClient({ adapter: new PrismaPg({ connectionString: url, max: 3, connectionTimeoutMillis: 15000 }) });
    postgresClients.add(client);
    // Both generated clients share the same application models and operations.
    return client as unknown as PrismaClient;
  }
  return new PrismaClient({
    adapter: new PrismaBetterSqlite3({ url: fileURLToPath(new URL("../prisma/live-tools.db", import.meta.url)) }),
  });
}

export const isPostgres = (db: PrismaClient) => postgresClients.has(db);
