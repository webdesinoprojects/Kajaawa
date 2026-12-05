import type { Metadata } from "next";
import { Suspense } from "react";
import { PanelSkeleton } from "@/features/admin-shell/components/shell-skeleton";
import { ChangePasswordForm } from "@/features/auth/components/change-password-form";
import { getAccountDetails, type AccountDetails } from "@/features/auth/server/auth.service";
import { requireUser } from "@/features/auth/server/guards";
import { BUSINESS_TIME_ZONE } from "@/ui/business-date";
import { KeyIcon } from "@/ui/icons";

export const metadata: Metadata = { title: "Account" };

/**
 * <ADMIN_BASE>/account/: your details and changing your password. Also the page every
 * user is sent to while they must change a temporary password (first login, or a
 * reset by an admin); the guard lets them in here and nowhere else.
 */
export default function AccountPage() {
  return (
    <Suspense fallback={<PanelSkeleton />}>
      <Account />
    </Suspense>
  );
}

async function Account() {
  const user = await requireUser({ allowPasswordChange: true });
  const details = await getAccountDetails(user);

  return (
    <div className="mx-auto max-w-5xl">
      {details.mustChangePassword ? (
        <div role="alert" className="mb-8 flex gap-4 rounded-2xl border border-mandarin/35 bg-mandarin/10 p-5 sm:p-6">
          <span aria-hidden="true" className="grid size-10 shrink-0 place-items-center rounded-xl bg-mandarin text-[1.2rem] text-ink">
            <KeyIcon />
          </span>
          <div>
            <p className="font-display text-[1.15rem] font-semibold">Choose your own password to continue</p>
            <p className="mt-1 max-w-2xl leading-relaxed text-ink/80">
              You signed in with a temporary password set by an admin. Pick a new one that only you know. The rest of the admin opens as soon as
              it&apos;s saved.
            </p>
          </div>
        </div>
      ) : null}

      <h1 className="font-display text-[clamp(1.9rem,3.4vw,2.6rem)] leading-tight font-bold tracking-[-0.03em]">Your account</h1>
      <p className="mt-2 text-moss">Your details, what you can open, and your password.</p>

      <div className="mt-10 grid items-start gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <Details details={details} />

        <section aria-labelledby="password-heading" className="rounded-2xl border border-ink/10 bg-white p-6 sm:p-8">
          <h2 id="password-heading" className="font-display text-[1.3rem] font-semibold tracking-[-0.01em]">
            {details.mustChangePassword ? "Set your password" : "Change password"}
          </h2>
          <p className="mt-1 mb-6 text-[0.95rem] text-moss">
            {details.mustChangePassword ? "Enter the temporary password you were given, then your new one." : "Enter your current password, then the new one twice."}
          </p>
          <ChangePasswordForm email={details.email} required={details.mustChangePassword} />
        </section>
      </div>
    </div>
  );
}

function Details({ details }: { details: AccountDetails }) {
  return (
    <section aria-labelledby="details-heading" className="rounded-2xl border border-ink/10 bg-white p-6 sm:p-8">
      <h2 id="details-heading" className="sr-only">
        Your details
      </h2>
      <div className="flex items-center gap-4">
        <span aria-hidden="true" className="grid size-14 shrink-0 place-items-center rounded-2xl bg-river font-display text-[1.2rem] font-semibold text-jade">
          {initials(details.name)}
        </span>
        <div className="min-w-0">
          <p className="truncate font-display text-[1.2rem] font-semibold">{details.name}</p>
          <p className="truncate text-[0.92rem] text-moss">{details.email}</p>
        </div>
      </div>

      <dl className="mt-8 flex flex-col gap-5 text-[0.95rem]">
        <Row label="Role">
          <span className="inline-flex rounded-full bg-fog px-3 py-1 text-[0.85rem] font-medium">{details.roleLabel}</span>
        </Row>
        <Row label="Can open">
          {details.isAdmin ? (
            <span>Everything, including staff</span>
          ) : details.access.length ? (
            <ul className="flex flex-col gap-1">
              {details.access.map((a) => (
                <li key={a.section}>
                  {a.section} <span className="text-moss">· {a.access}</span>
                </li>
              ))}
            </ul>
          ) : (
            <span className="text-moss">Nothing yet. Ask the admin for access.</span>
          )}
        </Row>
        <Row label="Last login">{formatWhen(details.lastLoginAt)}</Row>
        <Row label="Password changed">{details.mustChangePassword ? <span className="text-moss">Not yet</span> : formatWhen(details.passwordChangedAt)}</Row>
        <Row label="Account created">{formatWhen(details.createdAt)}</Row>
      </dl>
    </section>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[8.5rem_minmax(0,1fr)] gap-3">
      <dt className="label pt-0.5 text-moss">{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}

function initials(name: string): string {
  return (
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0]!.toUpperCase())
      .join("") || "?"
  );
}

/** "4 Dec 2026, 3:20 pm", India time. */
function formatWhen(date: Date | null): string {
  if (!date) return "—";
  return new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", timeZone: BUSINESS_TIME_ZONE }).format(date);
}
