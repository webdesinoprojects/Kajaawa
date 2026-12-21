import "server-only";
import { addressNameProblem, withAddressCode, type AddressCodeKind } from "@/content/address-codes";
import { getDb } from "@/server/db/prisma";
import { ApiError } from "@/server/utils/api-error";

/**
 * The full address for a NEW page: the name part staff wrote plus the next code of its kind
 * ("red-fort" → "red-fort-a101"). See src/content/address-codes.ts.
 *
 * The counter goes up in one database step, so two people adding pages at once never get the
 * same number. Call it right before the page is created: if creating then fails, that number
 * is simply skipped (never reused), which is harmless.
 */
export async function codedAddress(kind: AddressCodeKind, name: string, field = "slug"): Promise<string> {
  const problem = addressNameProblem(name);
  if (problem) throw ApiError.validation({ [field]: problem });
  return withAddressCode(name, kind, await nextAddressNumber(kind));
}

/** The next code number of a kind (101, 102…), taken for good: it is never given out again. */
export async function nextAddressNumber(kind: AddressCodeKind): Promise<number> {
  const row = await getDb().addressCode.update({ where: { kind }, data: { last: { increment: 1 } }, select: { last: true } });
  return row.last;
}
