import type { MetadataRoute } from "next";
import { appUrl } from "@/lib/brand";

/**
 * /robots.txt. Roboter får lese alle sider, for det er merket på hver side
 * («noindex») som avgjør om den kan vises i søk, og det merket ser de bare når
 * de får lese siden. Se src/lib/search.ts. Jobbene i vercel.json er ikke sider
 * og holdes utenfor.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/", disallow: "/jobber/" },
    sitemap: `${appUrl()}/sitemap.xml`,
  };
}
