"use client";

/**
 * The admin frame: deep-river sidebar (a slide-in drawer on phones) and a top bar
 * with the user menu. Receives plain data from the server (allowed nav items, a few
 * user details); it never decides access itself.
 */
import * as Dialog from "@radix-ui/react-dialog";
import * as Popover from "@radix-ui/react-popover";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { ADMIN_PATHS, STAFF_HINT_COOKIE } from "@/config/admin";
import { ArrowRightIcon, BedIcon, BinocularsIcon, CalendarCheckIcon, CarIcon, ChevronDownIcon, ClockIcon, CrossIcon, DepartIcon, FlagIcon, GridIcon, HomeIcon, SlidersIcon, PinIcon, KeyIcon, StarIcon, LogoutIcon, MailIcon, MenuIcon, PageIcon, PenIcon, PhotoIcon, RupeeCheckIcon, ShieldCheckIcon, SteeringIcon, StockIcon, UsersIcon, WalletIcon } from "@/ui/icons";
import type { NavId, NavItem, ShellUser } from "../admin-nav";
import { ADMIN_API } from "@/config/admin";

const ICONS: Record<NavId, (p: { className?: string }) => React.JSX.Element> = {
  dashboard: GridIcon,
  enquiries: MailIcon,
  "cab-enquiries": CarIcon,
  bookings: RupeeCheckIcon,
  destinations: PinIcon,
  attractions: BinocularsIcon,
  hotels: BedIcon,
  tours: DepartIcon,
  "cab-pages": SteeringIcon,
  "cab-fares": WalletIcon,
  "cab-inventory": StockIcon,
  "taxi-packages": CalendarCheckIcon,
  pages: PageIcon,
  "company-pages": ShieldCheckIcon,
  blog: PenIcon,
  "blog-categories": PageIcon,
  "home-page": HomeIcon,
  "site-settings": SlidersIcon,
  labels: FlagIcon,
  themes: BinocularsIcon,
  gallery: PhotoIcon,
  redirects: ArrowRightIcon,
  reviews: StarIcon,
  staff: UsersIcon,
  activity: ClockIcon,
};

export function AdminShell({ user, nav, locked, children }: { user: ShellUser; nav: NavItem[]; locked: boolean; children: React.ReactNode }) {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const pathname = usePathname();
  // The website's "Edit this page" button looks for this note (set at login too); this also
  // gives it to logins made before the button existed. A week, like a login.
  useEffect(() => {
    document.cookie = `${STAFF_HINT_COOKIE}=1; path=/; max-age=${7 * 24 * 60 * 60}; samesite=lax${location.protocol === "https:" ? "; secure" : ""}`;
  }, []);
  const current = pathname.startsWith(ADMIN_PATHS.account) ? { label: "Account" } : nav.find((item) => (item.href === ADMIN_PATHS.home ? pathname === item.href : pathname.startsWith(item.href)));

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[16.5rem_minmax(0,1fr)] lg:previewing:grid-cols-1 lg:previewing:pr-[var(--preview-w,54vw)]">
      {/* Desktop sidebar */}
      <aside className="sticky top-0 hidden h-dvh lg:block lg:previewing:hidden">
        <Sidebar nav={nav} pathname={pathname} locked={locked} />
      </aside>

      {/* Phone drawer */}
      <Dialog.Root open={drawerOpen} onOpenChange={setDrawerOpen}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-40 bg-river-deep/50 backdrop-blur-[2px] lg:hidden" />
          <Dialog.Content className="fixed inset-y-0 left-0 z-50 w-[min(18rem,85vw)] shadow-[20px_0_60px_-30px_rgb(8_44_41/0.6)] outline-none lg:hidden">
            <Dialog.Title className="sr-only">Admin menu</Dialog.Title>
            <Dialog.Description className="sr-only">Sections of the admin</Dialog.Description>
            <Sidebar nav={nav} pathname={pathname} locked={locked} onNavigate={() => setDrawerOpen(false)} />
            <Dialog.Close
              aria-label="Close menu"
              className="absolute top-4 right-3 grid size-10 place-items-center rounded-full text-[1.1rem] text-cloud/70 hover:bg-white/10 hover:text-cloud"
            >
              <CrossIcon />
            </Dialog.Close>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>

      <div className="flex min-w-0 flex-col">
        <header className="sticky top-0 z-30 border-b border-ink/10 bg-cloud/85 backdrop-blur-md">
          <div className="flex h-16 items-center gap-3 px-4 sm:px-6 lg:px-10">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="Open menu"
              className="-ml-1 grid size-10 place-items-center rounded-xl text-[1.25rem] hover:bg-ink/6 lg:hidden"
            >
              <MenuIcon />
            </button>
            <p className="min-w-0 truncate font-display text-[1.05rem] font-semibold tracking-[-0.01em]">{current?.label ?? "Admin"}</p>
            <div className="ml-auto">
              <UserMenu user={user} />
            </div>
          </div>
        </header>

        <main className="flex-1 px-4 py-8 sm:px-6 lg:px-10 lg:py-10 lg:previewing:px-6">{children}</main>
      </div>
    </div>
  );
}

/** No link here prefetches: every save calls router.refresh(), which makes Next.js prefetch all visible links again. */
function Sidebar({ nav, pathname, locked, onNavigate }: { nav: NavItem[]; pathname: string; locked: boolean; onNavigate?: () => void }) {
  return (
    <nav aria-label="Admin" className="relative isolate flex h-full flex-col overflow-y-auto bg-river-deep px-4 py-6 text-cloud">
      <div aria-hidden="true" className="absolute inset-x-0 bottom-0 -z-10 h-1/2 bg-[radial-gradient(ellipse_at_bottom_left,rgb(147_220_198/0.12),transparent_70%)]" />

      <Link href={ADMIN_PATHS.home} prefetch={false} onClick={onNavigate} className="flex items-baseline gap-2 px-3 pb-8">
        <span className="font-display text-[1.45rem] leading-none font-bold tracking-[-0.03em]">Kajaawa</span>
        <span className="label text-jade">Admin</span>
      </Link>

      {locked ? (
        <div className="mx-1 rounded-xl border border-cloud/10 bg-white/4 p-4 text-[0.9rem] leading-relaxed text-cloud/75">
          <KeyIcon className="mb-2 text-[1.2rem] text-jade" />
          Set your own password to open the rest of the admin.
        </div>
      ) : null}

      <ul className="flex flex-col gap-1">
        {nav.map((item) => {
          const Icon = ICONS[item.id];
          const active = item.href === ADMIN_PATHS.home ? pathname === item.href : pathname.startsWith(item.href);
          const base = "group relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-[0.95rem] transition-colors";
          if (!item.ready) {
            return (
              <li key={item.id}>
                <span aria-disabled="true" className={`${base} cursor-default text-cloud/40`}>
                  <Icon className="text-[1.15rem]" />
                  {item.label}
                  <span className="label ml-auto rounded-full border border-cloud/15 px-2 py-0.5 text-[0.6rem] text-cloud/45">Soon</span>
                </span>
              </li>
            );
          }
          return (
            <li key={item.id}>
              <Link
                href={item.href}
                prefetch={false}
                onClick={onNavigate}
                aria-current={active ? "page" : undefined}
                className={`${base} ${active ? "bg-white/9 text-cloud" : "text-cloud/70 hover:bg-white/5 hover:text-cloud"}`}
              >
                {active ? <span aria-hidden="true" className="absolute inset-y-2 left-0 w-0.75 rounded-full bg-jade" /> : null}
                <Icon className={`text-[1.15rem] ${active ? "text-jade" : ""}`} />
                {item.label}
                {item.badge ? (
                  <span className="ml-auto rounded-full bg-alert px-2 py-0.5 font-mono text-[0.72rem] font-semibold text-white tabular-nums">
                    {item.badge}
                    <span className="sr-only"> need attention</span>
                  </span>
                ) : null}
              </Link>
            </li>
          );
        })}
      </ul>

      <div className="mt-auto px-3 pt-8">
        <Link href="/" prefetch={false} className="label text-cloud/45 transition-colors hover:text-cloud/80">
          ← View the website
        </Link>
      </div>
    </nav>
  );
}

function UserMenu({ user }: { user: ShellUser }) {
  const [loggingOut, setLoggingOut] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const logout = async () => {
    setLoggingOut(true);
    setError(null);
    try {
      const res = await fetch(`${ADMIN_API}/auth/logout/`, { method: "POST", signal: AbortSignal.timeout(15_000) });
      if (!res.ok) throw new Error(String(res.status));
      window.location.assign(ADMIN_PATHS.login);
    } catch {
      setLoggingOut(false);
      setError("Couldn't log out. Try again.");
    }
  };

  return (
    <Popover.Root>
      <Popover.Trigger className="flex items-center gap-2.5 rounded-full py-1 pr-2 pl-1 transition-colors hover:bg-ink/6 data-[state=open]:bg-ink/6">
        <span aria-hidden="true" className="grid size-9 place-items-center rounded-full bg-river text-[0.8rem] font-semibold text-jade">
          {user.initials}
        </span>
        <span className="hidden text-left leading-tight sm:block">
          <span className="block max-w-40 truncate text-[0.9rem] font-medium">{user.name}</span>
          <span className="block text-[0.75rem] text-moss">{user.roleLabel}</span>
        </span>
        <ChevronDownIcon className="text-[0.9rem] text-moss" />
        <span className="sr-only">Account menu</span>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          align="end"
          sideOffset={8}
          className="z-50 w-64 rounded-2xl border border-ink/10 bg-white p-2 text-ink shadow-[0_24px_60px_-28px_rgb(8_44_41/0.45)] outline-none"
        >
          <div className="px-3 pt-2 pb-3">
            <p className="truncate font-medium">{user.name}</p>
            <p className="truncate text-[0.85rem] text-moss">{user.email}</p>
          </div>
          <div className="border-t border-ink/10 pt-2">
            <Popover.Close asChild>
              <Link href={ADMIN_PATHS.account} className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-[0.92rem] transition-colors hover:bg-ink/5">
                <KeyIcon className="text-[1.05rem]" />
                Account & password
              </Link>
            </Popover.Close>
            <button
              type="button"
              onClick={logout}
              disabled={loggingOut}
              className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-[0.92rem] transition-colors hover:bg-ink/5 disabled:opacity-60"
            >
              <LogoutIcon className="text-[1.05rem]" />
              {loggingOut ? "Logging out…" : "Log out"}
            </button>
            {error ? (
              <p role="alert" className="px-3 pt-1 pb-2 text-[0.82rem] text-alert">
                {error}
              </p>
            ) : null}
          </div>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
