import type { MetadataRoute } from "next";

import { i18n } from "@/lib/i18n";
import { SITE_URL } from "@/lib/site";
import { source } from "@/lib/source";

export const dynamic = "force-static";

export default function sitemap(): MetadataRoute.Sitemap {
  const entries: MetadataRoute.Sitemap = [];

  for (const lang of i18n.languages) {
    entries.push({
      url: `${SITE_URL}/${lang}`,
      changeFrequency: "weekly",
      priority: 1,
      alternates: {
        languages: {
          en: `${SITE_URL}/en`,
          "pt-PT": `${SITE_URL}/pt`,
          "x-default": `${SITE_URL}/en`,
        },
      },
    });

    for (const page of source.getPages(lang)) {
      const subPath = page.url.slice(lang.length + 1);
      entries.push({
        url: `${SITE_URL}${page.url}`,
        changeFrequency: "weekly",
        priority: 0.8,
        alternates: {
          languages: {
            en: `${SITE_URL}/en${subPath}`,
            "pt-PT": `${SITE_URL}/pt${subPath}`,
            "x-default": `${SITE_URL}/en${subPath}`,
          },
        },
      });
    }
  }

  return entries;
}
