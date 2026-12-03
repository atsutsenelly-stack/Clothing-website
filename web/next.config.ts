import type { NextConfig } from "next";

const API_URL = (process.env.API_URL ?? "http://localhost:8000").replace(/\/$/, "");
const isDev = process.env.NODE_ENV !== "production";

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
    // Same-origin API: cookies stay first-party; the backend sees the client IP via X-Forwarded-For
    // (run uvicorn with --proxy-headers --forwarded-allow-ips=<this server's IP>).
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
        ],
      },
    ];
  },
};

export default nextConfig;
