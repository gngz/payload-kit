import type { DefaultSearchDialogProps } from "fumadocs-ui/components/dialog/search-default";
import { I18nProvider } from "fumadocs-ui/contexts/i18n";
import { SearchProvider } from "fumadocs-ui/contexts/search";
import type { ReactNode } from "react";

import { HtmlLangSync } from "@/components/html-lang-sync";
import { i18n, i18nUI } from "@/lib/i18n";
import { BASE_PATH } from "@/lib/site";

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
      <SearchProvider<DefaultSearchDialogProps>
        options={{
          type: "static",
          api: `${BASE_PATH}/api/search`,
        }}
      >
        <HtmlLangSync lang={lang} />
        {children}
      </SearchProvider>
    </I18nProvider>
  );
}
