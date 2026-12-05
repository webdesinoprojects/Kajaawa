import type { Metadata } from "next";

/**
 * Root of everything under <ADMIN_BASE>/: no public header or footer, and never indexed
 * (also covered by robots.txt and the proxy's X-Robots-Tag header).
 */
export const metadata: Metadata = {
  title: { default: "Admin · Kajaawa", template: "%s · Kajaawa admin" },
  description: "Kajaawa staff area.",
  robots: { index: false, follow: false, nocache: true },
  alternates: { canonical: null },
  openGraph: null,
};

export default function AdminRootLayout({ children }: { children: React.ReactNode }) {
  return <div className="min-h-dvh bg-cloud text-ink">{children}</div>;
}
