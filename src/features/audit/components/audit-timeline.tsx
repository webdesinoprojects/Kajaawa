import Link from "next/link";
import { ADMIN_PATHS } from "@/config/admin";
import { formatDateTime, initialsOf } from "@/features/admin-shell/format";
import { describeAction, describeChange } from "../audit-format";
import type { AuditEntry, AuditTargetType } from "../audit.types";

const TARGET_PATHS: Record<AuditTargetType, string> = {
  enquiry: ADMIN_PATHS.enquiries,
  cab_enquiry: ADMIN_PATHS.cabEnquiries,
  staff: ADMIN_PATHS.staff,
  experience: ADMIN_PATHS.experiences,
  destination: ADMIN_PATHS.destinations,
  tour: ADMIN_PATHS.tours,
  cab_page: ADMIN_PATHS.cabPages,
  page: ADMIN_PATHS.pages,
  redirect: ADMIN_PATHS.redirects,
  // Every setting today belongs to the cab pages (the /cars/ page, the cab form).
  content_setting: ADMIN_PATHS.cabPages,
};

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
                  <Link href={`${TARGET_PATHS[e.target.type]}${e.target.id}/`} className="text-river hover:underline">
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
