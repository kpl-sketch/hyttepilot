import type { MetadataRoute } from "next";
import { appUrl } from "@/lib/brand";
import { SEARCHABLE_PATHS } from "@/lib/search";

/** /sitemap.xml: bare sidene som er åpne for søk. Se src/lib/search.ts. */
export default function sitemap(): MetadataRoute.Sitemap {
  const base = appUrl();
  return SEARCHABLE_PATHS.map((path) => ({ url: `${base}${path}` }));
}
