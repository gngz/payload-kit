import { defineI18n } from "fumadocs-core/i18n";
import { defineI18nUI } from "fumadocs-ui/i18n";

export const i18n = defineI18n({
  defaultLanguage: "en",
  languages: ["en", "pt"],
  hideLocale: "never",
});

export type Locale = (typeof i18n.languages)[number];

export const i18nUI = defineI18nUI(i18n, {
  en: {
    displayName: "English",
  },
  pt: {
    displayName: "Português (PT)",
    search: "Pesquisar",
    searchNoResult: "Sem resultados encontrados",
    toc: "Nesta página",
    tocNoHeadings: "Sem secções",
    lastUpdate: "Última atualização",
    chooseLanguage: "Idioma",
    nextPage: "Página seguinte",
    previousPage: "Página anterior",
    chooseTheme: "Tema",
    editOnGithub: "Editar no GitHub",
  },
});
