import Link from "next/link";
import { ADMIN_PATHS } from "@/config/admin";
import { formatDateTime, initialsOf } from "@/features/admin-shell/format";
import { describeAction, describeChange } from "../audit-format";
import type { AuditEntry, AuditTargetType } from "../audit.types";

const TARGET_PATHS: Record<AuditTargetType, string> = {
  enquiry: ADMIN_PATHS.enquiries,
  cab_enquiry: ADMIN_PATHS.cabEnquiries,
  booking: ADMIN_PATHS.bookings,
  staff: ADMIN_PATHS.staff,
  experience: ADMIN_PATHS.experiences,
  destination: ADMIN_PATHS.destinations,
  tour: ADMIN_PATHS.tours,
  cab_page: ADMIN_PATHS.cabPages,
  page: ADMIN_PATHS.pages,
  redirect: ADMIN_PATHS.redirects,
  review: ADMIN_PATHS.reviews,
  attraction: ADMIN_PATHS.attractions,
  hotel: ADMIN_PATHS.hotels,
  // Single settings have their own screen each (see settingPath).
  content_setting: ADMIN_PATHS.cabPages,
  media: ADMIN_PATHS.gallery,
  blog_post: ADMIN_PATHS.blog,
  // One record type for five lists (see farePath).
  cab_fare: ADMIN_PATHS.cabFares,
  taxi_package: ADMIN_PATHS.taxiPackages,
};

/** Where a single setting is edited, by the name its history entries carry. */
const SETTING_PATHS: Record<string, string> = {
  "the /cars/ page": `${ADMIN_PATHS.cabPages}cars-page/`,
  "the cab booking settings": `${ADMIN_PATHS.cabFares}settings/`,
  "the cab booking terms": `${ADMIN_PATHS.cabFares}terms/`,
  "the cab booking form": `${ADMIN_PATHS.cabPages}form/`,
  "the home page": ADMIN_PATHS.homePage,
  "the /tours/ page": ADMIN_PATHS.toursPage,
  "the /attractions/ page": ADMIN_PATHS.attractionsPage,
  "the /things-to-do/ page": ADMIN_PATHS.thingsPage,
  "the site settings": ADMIN_PATHS.siteSettings,
};

/** Which cab fare list a history label ("route A → B") belongs to. */
const FARE_LISTS = [
  ["cab type ", "vehicles"],
  ["route ", "routes"],
  ["airport transfer ", "transfers"],
  ["hourly package ", "hourly"],
  ["hourly packages ", "hourly"],
  ["service area ", "areas"],
] as const;

function targetHref({ action, target }: AuditEntry): string {
  // Films aren't in the Gallery: the label is the film's own address.
  if (action === "media.film_upload") return target.label;
  if (target.type === "content_setting") return SETTING_PATHS[target.label] ?? TARGET_PATHS.content_setting;
  if (target.type === "cab_fare") {
    if (/^cab (stock of|charges of|city|location) /.test(target.label)) return ADMIN_PATHS.cabInventory;
    const list = FARE_LISTS.find(([start]) => target.label.startsWith(start))?.[1];
    return list ? `${TARGET_PATHS.cab_fare}${list}/${target.id}/` : TARGET_PATHS.cab_fare;
  }
  return `${TARGET_PATHS[target.type]}${target.id}/`;
}

/**
 * A list of audit entries: who, what, the changed fields, when. Server component.
 * `linkTargets` adds a link to each record (Activity page); history panels on a
 * record's own page leave it off.
 */
export function AuditTimeline({ entries, linkTargets = false, emptyText = "No changes recorded yet." }: { entries: AuditEntry[]; linkTargets?: boolean; emptyText?: string }) {
  if (!entries.length) return <p className="text-[0.92rem] text-moss">{emptyText}</p>;
  return (
    <ol className="flex flex-col">
      {entries.map((e, i) => (
        <li key={e.id} className="relative flex gap-3 pb-5 last:pb-0">
          {i < entries.length - 1 ? <span aria-hidden="true" className="absolute top-9 bottom-0 left-[1.0625rem] w-px bg-ink/10" /> : null}
          <span aria-hidden="true" className="grid size-[2.125rem] shrink-0 place-items-center rounded-full bg-fog text-[0.72rem] font-semibold text-river">
            {initialsOf(e.actor.name)}
          </span>
          <div className="min-w-0 pt-1">
            <p className="text-[0.92rem] leading-snug">
              <span className="font-medium">{e.actor.name}</span> {describeAction(e)}
              {linkTargets ? (
                <>
                  {" "}
                  <Link href={targetHref(e)} className="text-river hover:underline">
                    Open
                  </Link>
                </>
              ) : null}
            </p>
            {e.changes.length ? (
              <ul className="mt-1.5 flex flex-col gap-0.5 text-[0.85rem] text-moss">
                {e.changes.map((c) => (
                  <li key={c.field} className="break-words">
                    {describeChange(c)}
                  </li>
                ))}
              </ul>
            ) : null}
            <p className="mt-1 font-mono text-[0.72rem] text-moss">
              <time dateTime={e.at}>{formatDateTime(e.at)}</time>
            </p>
          </div>
        </li>
      ))}
    </ol>
  );
}
