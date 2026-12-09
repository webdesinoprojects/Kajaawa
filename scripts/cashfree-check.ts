/**
 * Checks the Cashfree keys in .env.local (BOOKING_AND_PAYMENT.md 7d), without creating
 * anything: it asks Cashfree for an order that can't exist.
 *
 *   npm run cashfree:check
 *
 *   "not found"   → the keys work (Cashfree accepted them and looked for the order)
 *   401           → wrong keys, or test keys with CASHFREE_ENV=production (or the other way round)
 *
 * Exits 0 when the keys work, 1 otherwise. Never prints the secret.
 */
import { existsSync } from "node:fs";
import { randomBytes } from "node:crypto";

async function main(): Promise<number> {
  for (const file of [".env.local", ".env"]) if (existsSync(file)) process.loadEnvFile(file);

  const { getCashfreeEnv } = await import("@/config/server-env");
  const { API_VERSION, CashfreeError, getOrder } = await import("@/server/payments/cashfree");

  const env = getCashfreeEnv();
  if (!env) return 1;
  const appId = env.CASHFREE_APP_ID;
  console.log(`Cashfree ${env.CASHFREE_ENV}, API version ${API_VERSION}, App ID …${appId.slice(-4)}`);

  const probe = `check-${randomBytes(6).toString("hex")}`;
  try {
    await getOrder(probe);
    console.log("Unexpected: Cashfree returned an order for a made-up id. The keys work.");
    return 0;
  } catch (err) {
    if (!(err instanceof CashfreeError)) throw err;
    if (err.status === 404) {
      console.log("OK: Cashfree accepted the keys.");
      return 0;
    }
    if (err.status === 401 || err.status === 403) {
      console.log(`The keys were refused (${err.status} ${err.code}: ${err.message}).`);
      console.log(`Check CASHFREE_APP_ID and CASHFREE_SECRET_KEY, and that they are ${env.CASHFREE_ENV === "sandbox" ? "test" : "live"} keys (CASHFREE_ENV=${env.CASHFREE_ENV}).`);
      return 1;
    }
    console.log(`Cashfree answered ${err.status} ${err.code}: ${err.message}`);
    return 1;
  }
}

main().then(
  (code) => process.exit(code),
  (error: unknown) => {
    console.error("Cashfree check failed:", error);
    process.exit(1);
  },
);
