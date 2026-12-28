import { highlightHast } from "fumadocs-core/highlight";
import type { Metadata } from "next";
import Link from "next/link";

import { NextjsIcon, PayloadIcon, TypeScriptIcon } from "@/components/brand-icons";
import {
  type CatalogCategory,
  type CatalogPlugin,
  PackageCatalog,
} from "@/components/package-catalog";
import { SiteFooter } from "@/components/site-footer";
import {
  type HighlightLines,
  StackBuilder,
  type StackCategory,
  type StackPluginItem,
} from "@/components/stack-builder";
import { i18n } from "@/lib/i18n";
import { CATEGORIES, PLUGIN_SPECS } from "@/lib/plugins";
import { getOgImage } from "@/lib/site";

export function generateStaticParams() {
  return i18n.languages.map((lang) => ({ lang }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ lang: string }>;
}): Promise<Metadata> {
  const { lang } = await params;
  const isPt = lang === "pt";
  const title = isPt
    ? "payload-kit — Plugins essenciais para Payload"
    : "payload-kit — Essential plugins for Payload";
  const description = isPt
    ? "Autenticação OIDC/SSO, permissões RBAC, registos de auditoria, política de palavras-passe e tradução PT-PT em pacotes ESM independentes para Payload."
    : "Authentication, permissions, audit trails, password policies, and European Portuguese localization in standalone ESM packages for Payload apps.";

  return {
    title: {
      absolute: title,
    },
    description,
    alternates: {
      canonical: `/${lang}`,
      languages: {
        en: "/en",
        "pt-PT": "/pt",
        "x-default": "/en",
      },
    },
    openGraph: {
      type: "website",
      siteName: "payload-kit",
      locale: isPt ? "pt_PT" : "en_US",
      alternateLocale: isPt ? "en_US" : "pt_PT",
      title,
      description,
      url: `/${lang}`,
      images: [getOgImage(lang)],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [getOgImage(lang).url],
    },
  };
}

const SHIKI_THEMES = {
  light: "vitesse-light",
  dark: "vitesse-dark",
} as const;

type CachedHighlightData = {
  baseImportHighlighted: HighlightLines;
  i18nBlockHighlighted: HighlightLines;
  configOpenHighlighted: HighlightLines;
  configOpenI18nHighlighted: HighlightLines;
  configCloseHighlighted: HighlightLines;
  byPluginId: ReadonlyMap<
    string,
    { importHighlighted: HighlightLines; configHighlighted: HighlightLines }
  >;
};

async function toHighlightLines(code: string): Promise<HighlightLines> {
  type HastNode = Awaited<ReturnType<typeof highlightHast>>["children"][number];
  type HastElement = Extract<HastNode, { type: "element" }>;

  const hast = await highlightHast(code, {
    lang: "ts",
    themes: SHIKI_THEMES,
  });

  const pre = hast.children.find(
    (node): node is HastElement => node.type === "element" && node.tagName === "pre",
  );
  const codeEl = pre?.children.find(
    (node): node is HastElement => node.type === "element" && node.tagName === "code",
  );
  if (!codeEl) return [];

  const lines: [string, string, string][][] = [];
  for (const lineNode of codeEl.children) {
    if (lineNode.type !== "element" || lineNode.tagName !== "span") continue;
    const tokens: [string, string, string][] = [];
    for (const tokenNode of lineNode.children) {
      if (tokenNode.type === "text") {
        tokens.push([tokenNode.value, "", ""]);
        continue;
      }
      if (tokenNode.type !== "element") continue;
      const text = tokenNode.children
        .filter((child) => child.type === "text")
        .map((child) => child.value)
        .join("");
      const style =
        typeof tokenNode.properties?.style === "string" ? tokenNode.properties.style : "";
      const lightMatch = /(?:^|;)\s*color\s*:\s*([^;]+)/.exec(style);
      const darkMatch = /--shiki-dark\s*:\s*([^;]+)/.exec(style);
      tokens.push([text, lightMatch?.[1]?.trim() ?? "", darkMatch?.[1]?.trim() ?? ""]);
    }
    lines.push(tokens);
  }
  return lines;
}

async function createHighlightsCache(): Promise<CachedHighlightData> {
  const entries = await Promise.all(
    PLUGIN_SPECS.map(
      async (spec) =>
        [
          spec.id,
          {
            importHighlighted: await toHighlightLines(spec.importRaw),
            configHighlighted: await toHighlightLines(spec.configRaw),
          },
        ] as const,
    ),
  );

  const [
    baseImportHighlighted,
    i18nBlockHighlighted,
    configOpenHighlighted,
    configOpenI18nHighlighted,
    configCloseHighlighted,
  ] = await Promise.all([
    toHighlightLines('import { buildConfig } from "payload";'),
    toHighlightLines('import { en } from "@payloadcms/translations/languages/en";'),
    toHighlightLines("export default buildConfig({\n  plugins: ["),
    toHighlightLines(
      "export default buildConfig({\n  i18n: { supportedLanguages: { en } },\n  plugins: [",
    ),
    toHighlightLines("  ],\n});"),
  ]);

  return {
    baseImportHighlighted,
    i18nBlockHighlighted,
    configOpenHighlighted,
    configOpenI18nHighlighted,
    configCloseHighlighted,
    byPluginId: new Map(entries),
  };
}

const cachedHighlightsPromise = createHighlightsCache();

async function buildHighlightedStack(lang: string, isPt: boolean) {
  const cached = await cachedHighlightsPromise;

  const stackItems: StackPluginItem[] = PLUGIN_SPECS.map((spec) => {
    const tokens = cached.byPluginId.get(spec.id)!;
    return {
      id: spec.id,
      categoryId: spec.categoryId,
      label: isPt ? spec.labelPt : spec.labelEn,
      pkg: spec.pkg,
      docsHref: `/${lang}/docs/${spec.slug}`,
      importRaw: spec.importRaw,
      importHighlighted: tokens.importHighlighted,
      configRaw: spec.configRaw,
      configHighlighted: tokens.configHighlighted,
    };
  });

  return {
    baseImportHighlighted: cached.baseImportHighlighted,
    i18nBlockHighlighted: cached.i18nBlockHighlighted,
    configOpenHighlighted: cached.configOpenHighlighted,
    configOpenI18nHighlighted: cached.configOpenI18nHighlighted,
    configCloseHighlighted: cached.configCloseHighlighted,
    stackItems,
  };
}

export default async function HomePage({ params }: { params: Promise<{ lang: string }> }) {
  const { lang } = await params;
  const isPt = lang === "pt";

  const localizedCategories: (StackCategory & CatalogCategory)[] = CATEGORIES.map((cat) => ({
    id: cat.id,
    label: isPt ? cat.labelPt : cat.labelEn,
    description: isPt ? cat.descriptionPt : cat.descriptionEn,
  }));

  const highlighted = await buildHighlightedStack(lang, isPt);

  const catalogPlugins: CatalogPlugin[] = PLUGIN_SPECS.map((spec) => ({
    id: spec.id,
    categoryId: spec.categoryId,
    label: isPt ? spec.labelPt : spec.labelEn,
    pkg: spec.pkg,
    summary: isPt ? spec.summaryPt : spec.summaryEn,
    exportsList: spec.exportsList,
    docsHref: `/${lang}/docs/${spec.slug}`,
  }));

  return (
    <main id="main-content" className="flex flex-1 flex-col">
      <section className="pk-hero">
        <div className="pk-container pk-hero-inner">
          <h1 className="pk-display pk-hero-display">
            {isPt ? "Plugins essenciais para Payload." : "Essential plugins for Payload."}
          </h1>

          <p className="pk-hero-lede">
            {isPt
              ? "Autenticação, permissões, auditoria e localização em pacotes ESM independentes."
              : "Auth, permissions, audit logs, and localization in standalone ESM packages."}
          </p>

          <div className="pk-hero-actions">
            <Link href={`/${lang}/docs`} className="pk-btn pk-btn-primary">
              {isPt ? "Ler a documentação" : "Read the docs"}
            </Link>
            <Link href={`/${lang}/docs/guides/security-stack`} className="pk-btn">
              {isPt ? "Stack de segurança" : "Security stack"}
            </Link>
          </div>

          <div className="pk-hero-rail">
            <a
              href="https://payloadcms.com"
              target="_blank"
              rel="noopener noreferrer"
              className="pk-hero-cell"
            >
              <span className="pk-hero-cell-head">
                <span className="pk-hero-icon-box">
                  <PayloadIcon className="size-3.5 shrink-0" />
                </span>
                <span className="pk-hero-cell-title">Payload CMS</span>
              </span>
              <span className="pk-hero-cell-copy">
                {isPt
                  ? "Plugins nativos, hooks e componentes no painel Admin."
                  : "Native plugins, hooks, and Admin UI components."}
              </span>
            </a>

            <a
              href="https://nextjs.org"
              target="_blank"
              rel="noopener noreferrer"
              className="pk-hero-cell"
            >
              <span className="pk-hero-cell-head">
                <span className="pk-hero-icon-box">
                  <NextjsIcon className="size-3.5 shrink-0" />
                </span>
                <span className="pk-hero-cell-title">Next.js App Router</span>
              </span>
              <span className="pk-hero-cell-copy">
                {isPt
                  ? "Entrypoints server-first com fronteiras RSC estritas."
                  : "Server-first entrypoints with strict RSC boundaries."}
              </span>
            </a>

            <a href="#catalog" className="pk-hero-cell">
              <span className="pk-hero-cell-head">
                <span className="pk-hero-icon-box">
                  <TypeScriptIcon monochrome className="size-3.5 shrink-0" />
                </span>
                <span className="pk-hero-cell-title">
                  {isPt
                    ? `${PLUGIN_SPECS.length} pacotes ESM independentes`
                    : `${PLUGIN_SPECS.length} standalone ESM packages`}
                </span>
              </span>
              <span className="pk-hero-cell-copy">
                {isPt
                  ? "TypeScript estrito, tree-shakeable, licença MIT."
                  : "Strict TypeScript, tree-shakeable, MIT licensed."}
              </span>
            </a>
          </div>
        </div>
      </section>

      <section className="pk-workbench-section">
        <div className="pk-container pk-workbench-inner">
          <StackBuilder
            categories={localizedCategories}
            items={highlighted.stackItems}
            locale={lang}
            baseImportHighlighted={highlighted.baseImportHighlighted}
            i18nBlockHighlighted={highlighted.i18nBlockHighlighted}
            configOpenHighlighted={highlighted.configOpenHighlighted}
            configOpenI18nHighlighted={highlighted.configOpenI18nHighlighted}
            configCloseHighlighted={highlighted.configCloseHighlighted}
          />
        </div>
      </section>

      <section id="catalog" className="pk-catalog-section">
        <div className="pk-container flex flex-col gap-8 py-14 sm:py-20">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="max-w-xl">
              <h2 className="pk-section-title">
                {isPt ? "Explorar por categoria" : "Browse by category"}
              </h2>
              <p className="mt-2 text-sm sm:text-base" style={{ color: "var(--color-ink-2)" }}>
                {isPt
                  ? "Pacotes independentes organizados por domínio, instaláveis em separado."
                  : "Independent packages grouped by domain, each installable on its own."}
              </p>
            </div>
            <Link href={`/${lang}/docs/installation`} className="pk-link text-sm font-medium">
              {isPt ? "Instalação e import map" : "Installation and import map"}
            </Link>
          </div>

          <PackageCatalog categories={localizedCategories} plugins={catalogPlugins} locale={lang} />
        </div>
      </section>

      <SiteFooter locale={lang} variant="home" />
    </main>
  );
}
