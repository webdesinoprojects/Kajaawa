import { Suspense } from "react";
import { AdminShell } from "@/features/admin-shell/components/admin-shell";
import { ShellSkeleton } from "@/features/admin-shell/components/shell-skeleton";
import { navFor, shellUser } from "@/features/admin-shell/server/nav";
import { requireUser } from "@/features/auth/server/guards";
import { cabsRunningOut } from "@/features/cab-booking/server/cab-dates.service";
import { countNeedingAttention } from "@/features/bookings/server/bookings-admin.service";

/**
 * Frame for every logged-in admin page: sidebar + top bar.
 *
 * The session is read inside <Suspense> (Cache Components rule). This layout is not
 * the security check: layouts don't re-run on every navigation, so each page calls
 * its own guard too. `allowPasswordChange` here, so a user who must change their
 * password can still see the frame around the account page (no redirect loop).
 */
export default function AdminPanelLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<ShellSkeleton />}>
      <Shell>{children}</Shell>
    </Suspense>
  );
}

async function Shell({ children }: { children: React.ReactNode }) {
  const user = await requireUser({ allowPasswordChange: true });
  // While a temporary password must be changed, every section is closed: show none.
  const items = user.mustChangePassword ? [] : navFor(user);
  // Bookings that need the office (payment problems, failed emails): a red count in the sidebar.
  const bookings = items.find((i) => i.id === "bookings");
  // Cabs whose filled dates end soon: the same on Cab inventory.
  const inventory = items.find((i) => i.id === "cab-inventory");
  const [attention, runningOut] = await Promise.all([
    bookings ? countNeedingAttention(user).catch(() => 0) : 0,
    inventory ? cabsRunningOut(user).then((r) => r?.cabs.length ?? 0).catch(() => 0) : 0,
  ]);
  const nav = items.map((i) => (i === bookings && attention ? { ...i, badge: attention } : i === inventory && runningOut ? { ...i, badge: runningOut } : i));
  return (
    <AdminShell user={shellUser(user)} nav={nav} locked={user.mustChangePassword}>
      {children}
    </AdminShell>
  );
}
