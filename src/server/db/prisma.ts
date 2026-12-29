import "server-only";
import { PrismaPg } from "@prisma/adapter-pg";
import { serverEnv } from "@/config/server-env";
import { Prisma, PrismaClient } from "@/generated/prisma/client";

/**
 * The one PostgreSQL client (Prisma) for the whole app. Service files call
 * `const db = getDb()` and then `db.enquiry.findMany(...)` and so on.
 *
 * It connects through the standard `pg` driver (@prisma/adapter-pg), not a
 * Neon-only one, so the same code works with any PostgreSQL host at launch.
 * DATABASE_URL is the pooled Neon address.
 *
 * Nothing connects until the first query, so pages that don't need the database
 * still build and load without it. `next dev` reloads this file after each edit,
 * so the client is kept on `globalThis` to avoid opening a new pool every time. After
 * `prisma generate` with other tables or columns a new client is made: no restart needed.
 */
function createClient(url: string) {
  const adapter = new PrismaPg({
    connectionString: url,
    max: 10,
    // Fail fast when the database can't be reached, instead of hanging the request.
    // Neon may take a moment to wake from idle, which stays well inside this.
    connectionTimeoutMillis: 10_000,
  });
  return new PrismaClient({
    adapter,
    // A password hash is left out of every query, so it can't leak into a page or an
    // API reply by accident. Ask for it where needed: `omit: { passwordHash: false }`.
    omit: { adminUser: { passwordHash: true } },
  });
}

export type Db = ReturnType<typeof createClient>;

/** The tables and columns this code was generated for. */
const TABLES = JSON.stringify(Object.entries(Prisma).filter(([name]) => name.endsWith("ScalarFieldEnum")));

const store = globalThis as typeof globalThis & { __kajaawaPrisma?: Db; __kajaawaPrismaTables?: string };

export function getDb(): Db {
  if (store.__kajaawaPrisma && store.__kajaawaPrismaTables === TABLES) return store.__kajaawaPrisma;

  const url = serverEnv.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL must be set in .env.local in the project root.");

  const client = createClient(url);
  store.__kajaawaPrisma = client;
  store.__kajaawaPrismaTables = TABLES;
  return client;
}
