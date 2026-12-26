import Link from "next/link";
import { ADMIN_PATHS } from "@/config/admin";
import { BookingsDashboard } from "@/features/bookings/components/bookings-dashboard";
import type { RunningOut } from "@/features/cab-booking/cab-inventory.types";
import { RunningOutNotice } from "@/features/cab-booking/components/admin/running-out";
import type { BookingsSummary } from "@/features/bookings/server/bookings-admin.service";
import { BUSINESS_TIME_ZONE } from "@/ui/business-date";
import { ArrowRightIcon, CarIcon, DepartIcon, MailIcon, PageIcon, PinIcon, SteeringIcon } from "@/ui/icons";

type Counts = { new: number; total: number } | null;
type ContentCounts = { published: number; draft: number } | null;

/** The dashboard's content. Data comes from the page; this only draws it. Each part shows only to users who may see that section. */
export function Dashboard({
  name,
  enquiries,
  cabEnquiries,
  bookings,
  content,
  runningOut,
  now,
}: {
  name: string;
  enquiries: Counts;
  cabEnquiries: Counts;
  /** Today's and tomorrow's pickups etc.; null without the cab enquiries & bookings permission. */
  bookings: BookingsSummary | null;
  /** Published / draft counts per content section, null where the user has no access. */
  content: { tours: ContentCounts; destinations: ContentCounts; cabPages: ContentCounts; pages: ContentCounts };
  /** Cabs whose filled dates end soon; null without the Cab inventory permission. */
  runningOut: RunningOut | null;
  now: Date;
}) {
  const firstName = name.split(/\s+/)[0] || name;
  const cards = [
    enquiries ? { key: "enquiries", label: "Tour enquiries", icon: MailIcon, counts: enquiries, href: ADMIN_PATHS.enquiries } : null,
    cabEnquiries ? { key: "cab", label: "Cab enquiries", icon: CarIcon, counts: cabEnquiries, href: ADMIN_PATHS.cabEnquiries } : null,
  ].filter((c) => c !== null);
  const contentCards = [
    content.tours ? { key: "tours", label: "Tours", icon: DepartIcon, counts: content.tours, href: ADMIN_PATHS.tours } : null,
    content.destinations ? { key: "destinations", label: "Destinations", icon: PinIcon, counts: content.destinations, href: ADMIN_PATHS.destinations } : null,
    content.cabPages ? { key: "cab-pages", label: "Cab pages", icon: SteeringIcon, counts: content.cabPages, href: ADMIN_PATHS.cabPages } : null,
    content.pages ? { key: "pages", label: "Pages", icon: PageIcon, counts: content.pages, href: ADMIN_PATHS.pages } : null,
  ].filter((c) => c !== null);
  const intro = bookings
    ? "Here's today's cabs and what has come in from the website."
    : cards.length
    ? "Here's what has come in from the website."
    : contentCards.length
      ? "Here's the website content you look after."
      : "You don't have access to any sections yet. Ask the site admin to give you the ones you need.";

  return (
    <div className="mx-auto max-w-6xl">
      <p className="label text-moss">{todayLabel(now)}</p>
      <h1 className="mt-2 font-display text-[clamp(1.9rem,3.4vw,2.6rem)] leading-tight font-bold tracking-[-0.03em]">
        {greeting(now)}, {firstName}
      </h1>
      <p className="mt-2 max-w-xl text-moss">{intro}</p>

      <RunningOutNotice data={runningOut} className="mt-8" />

      {bookings ? <BookingsDashboard summary={bookings} /> : null}

      {cards.length ? (
        <ul className="mt-10 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {cards.map(({ key, label, icon: Icon, counts, href }) => (
            <li key={key} className="group relative overflow-clip rounded-2xl border border-ink/10 bg-white p-6 transition-[border-color,translate] hover:-translate-y-0.5 hover:border-ink/25">
              <div className="flex items-center gap-3 text-moss">
                <span className="grid size-9 place-items-center rounded-xl bg-fog text-[1.1rem] text-river">
                  <Icon />
                </span>
                <Link href={href} className="text-[0.95rem] font-medium text-ink after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:rounded-2xl focus-visible:after:outline-2 focus-visible:after:outline-mandarin">
                  {label}
                </Link>
              </div>
              <p className="mt-6 flex items-baseline gap-3">
                <span className="font-display text-[3rem] leading-none font-bold tracking-[-0.04em] tabular-nums">{counts.new}</span>
                <span className="text-moss">new</span>
              </p>
              <p className="mt-2 flex items-center justify-between font-mono text-[0.78rem] text-moss">
                {counts.total} in total
                <span className="inline-flex items-center gap-1 font-sans text-[0.85rem] text-river opacity-0 transition-opacity group-hover:opacity-100">
                  Open <ArrowRightIcon />
                </span>
              </p>
              {counts.new > 0 ? <span aria-hidden="true" className="absolute top-6 right-6 size-2.5 rounded-full bg-mandarin shadow-[0_0_0_4px_rgb(11_160_85/0.15)]" /> : null}
            </li>
          ))}
        </ul>
      ) : null}

      {contentCards.length ? (
        <section aria-labelledby="website-content" className="mt-12">
          <h2 id="website-content" className="font-display text-[1.15rem] font-semibold">
            Website content
          </h2>
          <ul className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {contentCards.map(({ key, label, icon: Icon, counts, href }) => (
              <li key={key} className="group relative rounded-2xl border border-ink/10 bg-white p-5 transition-[border-color,translate] hover:-translate-y-0.5 hover:border-ink/25">
                <div className="flex items-center gap-3">
                  <span className="grid size-9 place-items-center rounded-xl bg-fog text-[1.1rem] text-river">
                    <Icon />
                  </span>
                  <Link href={href} className="text-[0.95rem] font-medium text-ink after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:rounded-2xl focus-visible:after:outline-2 focus-visible:after:outline-mandarin">
                    {label}
                  </Link>
                  <ArrowRightIcon className="ml-auto text-river opacity-0 transition-opacity group-hover:opacity-100" />
                </div>
                <p className="mt-4 text-[0.92rem] text-moss">
                  <span className="font-display text-[1.6rem] font-bold text-ink tabular-nums">{counts.published}</span> published
                  {counts.draft ? (
                    <>
                      {" · "}
                      <span className="font-medium text-ink tabular-nums">{counts.draft}</span> {counts.draft === 1 ? "draft" : "drafts"}
                    </>
                  ) : null}
                </p>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section aria-labelledby="coming-next" className="mt-12 rounded-2xl border border-dashed border-ink/15 p-6">
        <h2 id="coming-next" className="font-display text-[1.15rem] font-semibold">
          Being added to the admin
        </h2>
        <ul className="mt-4 grid gap-3 text-[0.95rem] text-moss sm:grid-cols-2">
          <li>Editing the other old-site pages (taxi and places pages)</li>
          <li>Uploading photos</li>
        </ul>
      </section>
    </div>
  );
}

/** India time: "Good morning" before 12, "Good afternoon" before 17, then "Good evening". */
function greeting(now: Date): string {
  const hour = Number(new Intl.DateTimeFormat("en-GB", { hour: "numeric", hourCycle: "h23", timeZone: BUSINESS_TIME_ZONE }).format(now));
  return hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
}

/** "Friday, 4 December" in India time. */
function todayLabel(now: Date): string {
  return new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: BUSINESS_TIME_ZONE }).format(now);
}
