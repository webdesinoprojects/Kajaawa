import "server-only";
import { getDb } from "@/server/db/prisma";
import { ApiError } from "@/server/utils/api-error";

/**
 * Refuses to publish at an address that is redirected: the proxy redirects first, so the
 * page would be published but never seen. (An unpublished page may be redirected, which is
 * how a duplicate is retired: unpublish it, then redirect its address.)
 */
export async function assertNotRedirected(path: string): Promise<void> {
  const redirect = await getDb().redirect.findUnique({ where: { fromPath: path }, select: { toPath: true } });
  if (redirect) throw ApiError.conflict(`${path} is redirected to ${redirect.toPath}, so nobody would see this page. Remove that redirect first, then publish.`);
}
