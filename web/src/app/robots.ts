import type { MetadataRoute } from "next";

import { site } from "@/lib/site";

// Even with HIDE_FROM_SEARCH=true this keeps allowing crawling: a search engine that may not fetch a
// page can't see its "noindex", and could keep an earlier listing.
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/account", "/admin", "/checkout", "/cart", "/api/"] },
    sitemap: `${site.url.replace(/\/$/, "")}/sitemap.xml`,
    host: site.url,
  };
}
