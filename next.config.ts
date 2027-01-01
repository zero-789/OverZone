import os from "node:os";
import type { NextConfig } from "next";

const localAddresses = Object.values(os.networkInterfaces())
  .flat()
  .flatMap((n) => (n && n.family === "IPv4" && !n.internal ? [n.address] : []));

const dev = process.env.NODE_ENV !== "production";
// accounts: the browser talks to this one Supabase project only
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";

// ponytail: 'unsafe-inline' scripts are needed by Next's inline bootstrap; switch to nonces if you add a proxy/middleware
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval' https://apis.google.com https://accounts.google.com/gsi/client${dev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline' https://accounts.google.com/gsi/style",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  "media-src 'self' blob: https:", // VOD review: files from the visitor's own disk, Google Drive and links to a video file anywhere
  // Google: choosing a file from your own Drive in VOD review (lib/gdrive.ts)
  // Audius (songs of Motivation) sends the sound on from its own storage
  `connect-src 'self' https://www.googleapis.com https://accounts.google.com/gsi/ https://api.audius.co https://creatornode.audius.co https://validator.eeba4a6ca56a0d87af802270217c2a51.r2.cloudflarestorage.com ${supabaseUrl}${dev ? " ws: wss:" : ""}`,
  "frame-src https://www.youtube-nocookie.com https://docs.google.com https://accounts.google.com https://open.spotify.com https://embed.music.apple.com",
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

const security = [
  { key: "Content-Security-Policy", value: csp },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin-allow-popups" }, // the Google login has its own window
];

const nextConfig: NextConfig = {
  allowedDevOrigins: localAddresses,
  poweredByHeader: false,
  devIndicators: false, // the round N covered page text; build errors still show
  productionBrowserSourceMaps: false,
  compress: true,
  experimental: { staleTimes: { static: 3600 } }, // a page that was fetched once opens at once for an hour. Pages hold no account data
  images: { formats: ["image/avif", "image/webp"], deviceSizes: [640, 828, 1200, 1600, 2048], minimumCacheTTL: 2678400,
    remotePatterns: [new URL("https://i.ytimg.com/vi/**")] }, // video covers on Saved,
  // the second one: tabs that were open before the map pictures moved (2026-12-25)
  async redirects() {
    return [
      { source: "/signup", destination: "/login", permanent: false }, // the login makes new accounts too
      { source: "/tiles/:map(erangel|miramar|rondo)/:rest*", destination: "/tiles/v2/:map/:rest*", permanent: false },
    ];
  },
  async headers() {
    return [
      { source: "/:path*", headers: security },
      // tiles never change under the same name: cache them for a year
      // these can change: a day from memory, then checked in the background
      { source: "/live/:path*", headers: [{ key: "Cache-Control", value: "public, max-age=86400, stale-while-revalidate=2592000" }] },
      { source: "/i18n/:path*", headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }] },
      { source: "/music/:path*", headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }] },
      { source: "/tiles/:path*", headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }] },
    ];
  },
};

export default nextConfig;
