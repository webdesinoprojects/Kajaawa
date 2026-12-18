import type { NextConfig } from "next";

// The gallery's uploads are on Cloudinary (MOVE_PLAN.md 13.1): only this account's photos
// may be resized by next/image. Set at build time.
const cloudinary = process.env.CLOUDINARY_CLOUD_NAME?.trim();

const nextConfig: NextConfig = {
  cacheComponents: true,
  // The WordPress site uses trailing slashes everywhere (/tours/x/); keep URLs identical for SEO.
  trailingSlash: true,
  poweredByHeader: false,
  // The job queue (BOOKING_AND_PAYMENT.md 7c) loads its Lua scripts and Redis driver at run time,
  // so it runs as plain Node packages instead of being bundled.
  serverExternalPackages: ["bullmq", "ioredis"],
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
    remotePatterns: cloudinary ? [{ protocol: "https", hostname: "res.cloudinary.com", pathname: `/${cloudinary}/image/upload/**` }] : [],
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
