import { highlight } from "fumadocs-core/highlight";
import Link from "next/link";

import { NextjsIcon, PayloadIcon, TypeScriptIcon } from "@/components/brand-icons";
import {
  type CatalogCategory,
  type CatalogPlugin,
  PackageCatalog,
} from "@/components/package-catalog";
import { SiteFooter } from "@/components/site-footer";
import { StackBuilder, type StackCategory, type StackPluginItem } from "@/components/stack-builder";
import { i18n } from "@/lib/i18n";
import { CATEGORIES, PLUGIN_SPECS } from "@/lib/plugins";

export function generateStaticParams() {
  return i18n.languages.map((lang) => ({ lang }));
}

const SHIKI_THEMES = {
  light: "vitesse-light",
  dark: "vitesse-dark",
} as const;

async function buildHighlightedStack(lang: string, isPt: boolean) {
  const [
    baseImportHighlighted,
    i18nBlockHighlighted,
    configOpenHighlighted,
    configOpenI18nHighlighted,
    configCloseHighlighted,
    stackItems,
  ] = await Promise.all([
    highlight('import { buildConfig } from "payload";', { lang: "ts", themes: SHIKI_THEMES }),
    highlight('import { en } from "@payloadcms/translations/languages/en";', {
      lang: "ts",
      themes: SHIKI_THEMES,
    }),
    highlight("export default buildConfig({\n  plugins: [", { lang: "ts", themes: SHIKI_THEMES }),
    highlight(
      "export default buildConfig({\n  i18n: { supportedLanguages: { en } },\n  plugins: [",
      { lang: "ts", themes: SHIKI_THEMES },
    ),
    highlight("  ],\n});", { lang: "ts", themes: SHIKI_THEMES }),
    Promise.all(
      PLUGIN_SPECS.map(async (spec): Promise<StackPluginItem> => ({
        id: spec.id,
        categoryId: spec.categoryId,
        label: isPt ? spec.labelPt : spec.labelEn,
        pkg: spec.pkg,
        docsHref: `/${lang}/docs/${spec.slug}`,
        importRaw: spec.importRaw,
        importHighlighted: await highlight(spec.importRaw, { lang: "ts", themes: SHIKI_THEMES }),
        configRaw: spec.configRaw,
        configHighlighted: await highlight(spec.configRaw, { lang: "ts", themes: SHIKI_THEMES }),
      })),
    ),
  ]);

  return {
    baseImportHighlighted,
    i18nBlockHighlighted,
    configOpenHighlighted,
    configOpenI18nHighlighted,
    configCloseHighlighted,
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
    <main className="flex flex-1 flex-col">
      <section style={{ borderBottom: "1px solid var(--color-rule)" }}>
        <div className="pk-container py-10 sm:py-20">
          <div className="flex max-w-3xl flex-col gap-5 sm:gap-6">
            <h1 className="pk-display">
              {isPt ? "Plugins essenciais para Payload 3." : "Essential plugins for Payload 3."}
            </h1>

            <p
              className="max-w-2xl text-base sm:text-lg"
              style={{ color: "var(--color-ink-2)", lineHeight: 1.6 }}
            >
              {isPt
                ? "Autenticação, permissões, auditoria e localização em pacotes independentes para projetos Payload 3 em produção."
                : "Authentication, permissions, audit trails, and localization in standalone packages for production Payload 3 apps."}
            </p>

            <div className="flex flex-wrap items-center gap-3">
              <Link href={`/${lang}/docs`} className="pk-btn pk-btn-primary">
                {isPt ? "Ler a documentação" : "Read the docs"}
              </Link>
              <Link href={`/${lang}/docs/guides/security-stack`} className="pk-btn">
                {isPt ? "Stack de segurança" : "Security stack"}
              </Link>
            </div>

            <div className="pk-tech-strip">
              <a
                href="https://payloadcms.com"
                target="_blank"
                rel="noopener noreferrer"
                className="pk-tech-brand"
              >
                <PayloadIcon className="size-4 shrink-0" />
                <span>Payload 3</span>
              </a>
              <span className="pk-tech-divider hidden sm:block" aria-hidden="true" />
              <span className="pk-tech-item">
                <NextjsIcon className="size-4" style={{ color: "var(--color-ink)" }} />
                <span>Next.js App Router</span>
              </span>
              <span className="pk-tech-item">
                <TypeScriptIcon className="size-4" style={{ color: "var(--color-accent)" }} />
                <span>TypeScript ESM</span>
              </span>
            </div>
          </div>

          <div className="mt-8 sm:mt-12">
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
        </div>
      </section>

      <section
        style={{
          borderBottom: "1px solid var(--color-rule)",
          background: "var(--color-paper-2)",
        }}
      >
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
