import { readFile } from "node:fs/promises";
import path from "node:path";

import { DocsBody, DocsDescription, DocsPage, DocsTitle } from "fumadocs-ui/page";
import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { DocsPageActions } from "@/components/docs-page-actions";
import { SiteFooter } from "@/components/site-footer";
import { getPluginDocsMeta } from "@/lib/plugins";
import { source } from "@/lib/source";
import { getMDXComponents } from "@/mdx-components";

async function readRawMarkdown(relativePath: string): Promise<string> {
  try {
    const filePath = path.join(process.cwd(), "content", "docs", relativePath);
    return await readFile(filePath, "utf8");
  } catch {
    return "";
  }
}

export default async function Page(properties: {
  params: Promise<{ lang: string; slug?: string[] }>;
}) {
  const { lang, slug } = await properties.params;
  const page = source.getPage(slug, lang);
  if (!page) notFound();

  const MDX = page.data.body;
  const markdown = await readRawMarkdown(page.path);
  const pluginSlug = slug?.[0] === "plugins" ? slug[1] : undefined;
  const meta = getPluginDocsMeta(pluginSlug, lang);
  const githubUrl = `https://github.com/gngz/payload-kit/blob/main/apps/website/content/docs/${page.path}`;

  return (
    <DocsPage
      toc={page.data.toc}
      full={page.data.full}
      breadcrumb={{ includeSeparator: true }}
      tableOfContent={{ style: "clerk" }}
      tableOfContentPopover={{ enabled: false }}
      footer={{ children: <SiteFooter locale={lang} variant="docs" /> }}
    >
      <DocsTitle className="pk-docs-title">{page.data.title}</DocsTitle>
      <DocsDescription className="pk-docs-description">{page.data.description}</DocsDescription>
      <DocsPageActions
        locale={lang}
        markdown={markdown}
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

  const slugPath = slug?.length ? `/${slug.join("/")}` : "";

  return {
    title: page.data.title,
    description: page.data.description,
    alternates: {
      canonical: `/${lang}/docs${slugPath}`,
      languages: {
        en: `/en/docs${slugPath}`,
        "pt-PT": `/pt/docs${slugPath}`,
      },
    },
    openGraph: {
      title: page.data.title,
      description: page.data.description,
      url: `/${lang}/docs${slugPath}`,
      type: "article",
    },
  };
}
