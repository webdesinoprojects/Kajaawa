import type { Metadata } from "next";
import Image from "next/image";
// The logo is at its old WordPress address: shown as the file itself, not through /_next/image (19 Dec 2026).
import { isUploadPath } from "@/ui/upload-photos";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { ADMIN_PATHS } from "@/config/admin";
import { home } from "@/content/home";
import { LoginForm } from "@/features/auth/components/login-form";
import { getSessionUser } from "@/features/auth/server/auth.service";

export const metadata: Metadata = { title: "Log in" };

/** <ADMIN_BASE>/login/: brand panel + login form. Already logged in → dashboard. */
export default function AdminLoginPage() {
  return (
    <main className="grid min-h-dvh lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      <BrandPanel />

      <section className="flex flex-col justify-center px-5 py-12 sm:px-10 lg:px-16">
        <div className="mx-auto w-full max-w-sm">
          <Image src={home.brand.logo} alt={home.brand.name} width={300} height={59} preload unoptimized={isUploadPath(home.brand.logo)} className="h-auto w-32" />
          <h1 className="mt-10 font-display text-[2rem] leading-tight font-bold tracking-[-0.03em]">Log in</h1>
          <p className="mt-2 text-moss">Staff access to enquiries and the site.</p>
          <div className="mt-8">
            <LoginForm />
          </div>
          <p className="mt-10 text-[0.82rem] leading-relaxed text-moss">
            No account? Ask the site admin to add you. Forgotten your password? The admin can set a temporary one.
          </p>
        </div>
      </section>

      {/* Reads the session cookie, so it streams in after the static page. */}
      <Suspense fallback={null}>
        <RedirectIfLoggedIn />
      </Suspense>
    </main>
  );
}

async function RedirectIfLoggedIn() {
  // If the database can't be reached, just show the form; logging in will report the problem.
  const user = await getSessionUser().catch(() => null);
  if (user) redirect(user.mustChangePassword ? ADMIN_PATHS.account : ADMIN_PATHS.home);
  return null;
}

/** Deep-river panel with a quiet contour pattern ("Abode of Clouds"). Hidden on phones. */
function BrandPanel() {
  return (
    <aside className="relative isolate hidden overflow-clip bg-river-deep text-cloud lg:flex lg:flex-col lg:justify-between lg:p-14">
      <svg aria-hidden="true" className="absolute inset-0 -z-10 size-full text-jade/9" preserveAspectRatio="xMidYMid slice" viewBox="0 0 600 800">
        {Array.from({ length: 14 }, (_, i) => (
          <path
            key={i}
            fill="none"
            stroke="currentColor"
            strokeWidth="1.2"
            d={`M-20 ${120 + i * 48} C 120 ${70 + i * 48}, 220 ${190 + i * 44}, 340 ${130 + i * 46} S 540 ${80 + i * 50}, 640 ${150 + i * 47}`}
          />
        ))}
      </svg>
      <div className="absolute inset-x-0 bottom-0 -z-10 h-2/3 bg-[radial-gradient(ellipse_at_bottom_left,rgb(147_220_198/0.16),transparent_65%)]" />

      <p className="label text-jade">Kajaawa · Staff</p>
      <div>
        <p className="font-display text-[clamp(2.6rem,4.4vw,4.25rem)] leading-[0.95] font-bold tracking-[-0.04em]">
          Every enquiry,
          <br />
          in one place.
        </p>
        <p className="mt-6 max-w-sm leading-relaxed text-cloud/70">
          Tour and cab enquiries from the website land here. Reply, track their status, and keep the team in step.
        </p>
      </div>
      <p className="label text-cloud/50">Meghalaya · Assam · since 2018</p>
    </aside>
  );
}
