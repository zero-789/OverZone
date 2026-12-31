import type { MetadataRoute } from "next";

// Search engines: the public pages only. The rest needs an account
export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: "*", allow: "/", disallow: ["/maps", "/feed", "/saved", "/start", "/stats", "/plan", "/auth"] } };
}
