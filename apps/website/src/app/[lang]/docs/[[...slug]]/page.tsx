import { DocsBody, DocsDescription, DocsPage, DocsTitle } from "fumadocs-ui/layouts/notebook/page";
import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { DocsPageActions } from "@/components/docs-page-actions";
import { SiteFooter } from "@/components/site-footer";
import { getPluginDocsMeta } from "@/lib/plugins";
import { BASE_PATH, getOgImage } from "@/lib/site";
import { source } from "@/lib/source";
import { getMDXComponents } from "@/mdx-components";

export default async function Page(properties: {
  params: Promise<{ lang: string; slug?: string[] }>;
}) {
  const { lang, slug } = await properties.params;
  const page = source.getPage(slug, lang);
  if (!page) notFound();

  const { body: MDX, toc } = await page.data.load();
  const markdownPath = slug?.length ? `${slug.join("/")}.md` : "index.md";
  const markdownUrl = `${BASE_PATH}/docs-md/${lang}/${markdownPath}`;
  const pluginSlug = slug?.[0] === "plugins" ? slug[1] : undefined;
  const meta = getPluginDocsMeta(pluginSlug, lang);
  const githubUrl = `https://github.com/gngz/payload-kit/blob/main/apps/website/content/docs/${page.path}`;

  return (
    <DocsPage
      toc={toc}
      full={page.data.full}
      breadcrumb={{ includeSeparator: true }}
      tableOfContent={{ style: "clerk" }}
      tableOfContentPopover={{ style: "clerk" }}
      footer={{ children: <SiteFooter locale={lang} variant="docs" /> }}
    >
      <DocsTitle className="pk-docs-title">{page.data.title}</DocsTitle>
      <DocsDescription className="pk-docs-description">{page.data.description}</DocsDescription>
      <DocsPageActions
        locale={lang}
        markdownUrl={markdownUrl}
        githubUrl={githubUrl}
        packageName={meta?.pkg}
      />
      <DocsBody className="pk-docs-prose">
        <MDX components={getMDXComponents()} />
      </DocsBody>
    </DocsPage>
  );
}

export async function generateStaticParams() {
  return source.generateParams("slug", "lang");
}

export async function generateMetadata(properties: {
  params: Promise<{ lang: string; slug?: string[] }>;
}): Promise<Metadata> {
  const { lang, slug } = await properties.params;
  const page = source.getPage(slug, lang);
  if (!page) notFound();

  const isPt = lang === "pt";
  const slugPath = slug?.length ? `/${slug.join("/")}` : "";
  const description = page.data.description;

  return {
    title: page.data.title,
    description,
    alternates: {
      canonical: `/${lang}/docs${slugPath}`,
      languages: {
        en: `/en/docs${slugPath}`,
        "pt-PT": `/pt/docs${slugPath}`,
        "x-default": `/en/docs${slugPath}`,
      },
    },
    openGraph: {
      title: page.data.title,
      description,
      url: `/${lang}/docs${slugPath}`,
      locale: isPt ? "pt_PT" : "en_US",
      alternateLocale: isPt ? "en_US" : "pt_PT",
      type: "article",
      images: [getOgImage(lang)],
    },
    twitter: {
      card: "summary_large_image",
      title: page.data.title,
      description,
      images: [getOgImage(lang).url],
    },
  };
}
