import { I18nProvider } from "fumadocs-ui/contexts/i18n";
import type { ReactNode } from "react";

import { HtmlLangSync } from "@/components/html-lang-sync";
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
      <HtmlLangSync lang={lang} />
      {children}
    </I18nProvider>
  );
}
