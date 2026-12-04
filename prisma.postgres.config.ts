import { readFileSync } from "node:fs";
import { parseEnv } from "node:util";
import { defineConfig } from "prisma/config";

let local: Record<string, string> = {};
try { local = parseEnv(readFileSync(".env", "utf8")); } catch {}
export default defineConfig({
  schema: "prisma/postgres/schema.prisma",
  migrations: { path: "prisma/postgres/migrations" },
  datasource: { url: process.env.DIRECT_URL ?? local.DIRECT_URL ?? process.env.DATABASE_URL ?? local.DATABASE_URL },
});
