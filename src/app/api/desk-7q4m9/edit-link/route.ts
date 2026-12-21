import { editLinkFor } from "@/features/admin-shell/server/edit-link";
import { getSessionUser } from "@/features/auth/server/auth.service";
import { clearStaffHintCookie } from "@/server/auth/session";
import { apiSuccess } from "@/server/utils/api-response";
import { withErrorHandler } from "@/server/utils/with-error-handler";

/**
 * GET ?path=/tours/<slug>/ → { link: { href, label } | null }: the admin editor for that
 * public page, for the "Edit this page" button (client request, 21 Dec 2026). Asked only
 * by browsers carrying the staff note; the real admin login is checked here. No login
 * (expired, logged out elsewhere): no link, and the stale note is cleared so the page
 * stops asking.
 */
export const GET = withErrorHandler(async (request: Request) => {
  if (request.headers.get("sec-fetch-site") === "cross-site") return apiSuccess({ link: null });
  const user = await getSessionUser();
  if (!user) {
    await clearStaffHintCookie();
    return apiSuccess({ link: null });
  }
  const path = new URL(request.url).searchParams.get("path") ?? "";
  return apiSuccess({ link: await editLinkFor(user, path.slice(0, 300)) });
});
