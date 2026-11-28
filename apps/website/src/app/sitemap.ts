import type { MetadataRoute } from "next";

import { i18n } from "@/lib/i18n";
import { source } from "@/lib/source";

export const dynamic = "force-static";

const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL || "https://payload-kit.pages.dev").replace(
  /\/$/,
  "",
);

export default function sitemap(): MetadataRoute.Sitemap {
  const entries: MetadataRoute.Sitemap = [];

  for (const lang of i18n.languages) {
    entries.push({
      url: `${siteUrl}/${lang}`,
      changeFrequency: "weekly",
      priority: 1,
    });

    for (const page of source.getPages(lang)) {
      entries.push({
        url: `${siteUrl}${page.url}`,
        changeFrequency: "weekly",
        priority: 0.8,
      });
    }
  }

  return entries;
}
