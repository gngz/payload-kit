import { I18nProvider } from "fumadocs-ui/contexts/i18n";
import { SearchProvider } from "fumadocs-ui/contexts/search";
import type { ReactNode } from "react";

import { HtmlLangSync } from "@/components/html-lang-sync";
import { StaticSearchDialog } from "@/components/static-search-dialog";
import { i18n, i18nUI } from "@/lib/i18n";

export function generateStaticParams() {
  return i18n.languages.map((lang) => ({ lang }));
}

export default async function LangLayout({
  params,
  children,
}: {
  params: Promise<{ lang: string }>;
  children: ReactNode;
}) {
  const { lang } = await params;

  return (
    <I18nProvider {...i18nUI.provider(lang)}>
      <SearchProvider SearchDialog={StaticSearchDialog}>
        <HtmlLangSync lang={lang} />
        {children}
      </SearchProvider>
    </I18nProvider>
  );
}
