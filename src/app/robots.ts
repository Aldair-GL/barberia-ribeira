import type { MetadataRoute } from "next";
import siteConfig from "@config";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/admin", "/api/", "/cita/"] },
    sitemap: `${siteConfig.negocio.url}/sitemap.xml`,
  };
}
