import { loadEnvConfig } from "@next/env";
import { defineConfig } from "prisma/config";

/**
 * Settings for the Prisma CLI (`prisma generate`, `prisma migrate …`, `prisma studio`).
 * The website itself does not read this file: it connects in src/server/db/prisma.ts.
 *
 * The CLI does not read `.env.local` on its own, so Next's own loader reads it here,
 * the same files `next dev` uses.
 *
 * Migrations use DIRECT_URL (Neon without the pooler): creating and changing tables
 * needs a direct connection. The website uses the pooled DATABASE_URL.
 * DIRECT_URL is read without `env()` on purpose: `prisma generate` (run after every
 * `npm install`) needs no database, so a machine without the variable can still install.
 */
loadEnvConfig(process.cwd());

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations" },
  datasource: { url: process.env.DIRECT_URL },
});
