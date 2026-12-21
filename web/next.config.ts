import type { NextConfig } from "next";

/** Accept "host", "host:port" or a full URL (hosting platforms often provide just the host). */
function withScheme(value: string): string {
  const v = value.trim().replace(/\/$/, "");
  return /^https?:\/\//.test(v) ? v : `https://${v}`;
}

// Read at build time: the rewrites below are fixed when the site is built.
const API_URL = withScheme(process.env.API_URL || "http://localhost:8000");
const isDev = process.env.NODE_ENV !== "production";
// Before opening: ask search engines not to list any page (see docs/ENVIRONMENT.md, HIDE_FROM_SEARCH).
const hideFromSearch = process.env.HIDE_FROM_SEARCH === "true";

// Product images are served by the API (and later a CDN); allow that origin for <img>.
const imageOrigins = [new URL(API_URL).origin, process.env.NEXT_PUBLIC_MEDIA_ORIGIN ?? ""].filter(Boolean).join(" ");

const csp = [
  "default-src 'self'",
  // Next.js needs inline scripts for hydration; 'unsafe-eval' only in development (React Refresh).
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""} https://js.paystack.co`,
  "style-src 'self' 'unsafe-inline'",
  `img-src 'self' data: blob: ${imageOrigins}`,
  "font-src 'self'",
  `connect-src 'self'${isDev ? " ws:" : ""}`,
  "frame-src https://checkout.paystack.com",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self' https://checkout.paystack.com",
  "object-src 'none'",
].join("; ");

const nextConfig: NextConfig = {
  cacheComponents: true,
  experimental: {
    // Calls forwarded to the API (/api/v1, /media) wait up to 2 minutes, not the default 30 s: on a
    // free host the API sleeps when idle and takes about a minute to wake.
    proxyTimeout: 120_000,
  },
  partialPrefetching: true,
  poweredByHeader: false,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  // Product photos are pre-optimised to WebP (full + thumbnail) by the backend seed/upload pipeline.
  images: { unoptimized: true },
  async rewrites() {
    // Same-origin API: cookies stay first-party. The visitor's X-Forwarded-For is passed on, and the
    // backend picks the visitor's address out of it with TRUSTED_PROXY_HOPS (see docs/DEPLOYMENT.md).
    // /media lets PUBLIC_API_URL be this site's own origin (single public domain) as well as the API's.
    return [
      { source: "/api/v1/:path*", destination: `${API_URL}/api/v1/:path*` },
      { source: "/media/:path*", destination: `${API_URL}/media/:path*` },
    ];
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Content-Security-Policy", value: csp },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
          ...(isDev ? [] : [{ key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" }]),
          ...(hideFromSearch ? [{ key: "X-Robots-Tag", value: "noindex, nofollow" }] : []),
        ],
      },
    ];
  },
};

export default nextConfig;
