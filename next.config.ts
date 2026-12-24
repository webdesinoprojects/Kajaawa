import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  // The WordPress site uses trailing slashes everywhere (/tours/x/); keep URLs identical for SEO.
  trailingSlash: true,
  poweredByHeader: false,
  // Basic security headers on every response (21 Dec 2026: the test showed none). No
  // Content-Security-Policy yet: Cashfree's checkout and the page scripts would need a tested list.
  // HSTS only counts over https, and leaves subdomains alone.
  headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), browsing-topics=()" },
          { key: "Strict-Transport-Security", value: "max-age=31536000" },
        ],
      },
    ];
  },
  // The job queue (BOOKING_AND_PAYMENT.md 7c) loads its Lua scripts and Redis driver at run time,
  // so it runs as plain Node packages instead of being bundled.
  // heic-convert (iPhone photos in admin uploads) loads WebAssembly at run time, so it isn't bundled either.
  serverExternalPackages: ["bullmq", "ioredis", "heic-convert"],
  // Two addresses kept from the old site (client, 24 Dec 2026):
  //  - /urlmiftah.xml, the sitemap of new pages (NEW_PAGES_SITEMAP_PATH in src/config/site.ts), which
  //    Next.js builds at /new-pages/sitemap.xml;
  //  - /category/blog/, the old blog archive (BLOG_ARCHIVE_PATH in src/content/blog/slugs.ts): the
  //    blog page, whose canonical stays /blog/.
  rewrites() {
    return {
      beforeFiles: [
        { source: "/urlmiftah.xml", destination: "/new-pages/sitemap.xml" },
        { source: "/category/blog", destination: "/blog" },
      ],
      afterFiles: [],
      fallback: [],
    };
  },
  partialPrefetching: true,
  // Optional cap on build workers for low-memory machines: NEXT_BUILD_CPUS=2 npm run build.
  ...(process.env.NEXT_BUILD_CPUS ? { experimental: { cpus: Number(process.env.NEXT_BUILD_CPUS) } } : {}),
  images: {
    // WebP only (client request, 18 Dec 2026; was AVIF first). Source photos are max 975px
    // wide, so there is no point generating anything above 1920.
    formats: ["image/webp"],
    // "Open image in new tab" shows the photo instead of downloading it (Next.js's default is
    // `attachment`). Safe here: SVGs are not allowed through the resizer (dangerouslyAllowSVG off).
    contentDispositionType: "inline",
    deviceSizes: [400, 640, 828, 1080, 1280, 1920],
    imageSizes: [96, 160, 256, 384],
    qualities: [70],
    // No outside photo hosts: every photo is on our own site (/wp-content/uploads/…, 19 Dec 2026).
    remotePatterns: [],
  },
  turbopack: {
    // A stray package-lock.json higher up the disk must not be mistaken for the workspace root.
    root: process.cwd(),
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
