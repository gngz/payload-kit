import type { BaseLayoutProps } from "fumadocs-ui/layouts/shared";

import { PayloadKitLogo } from "@/components/brand-icons";

export function baseOptions(locale: string): BaseLayoutProps {
  const isPt = locale === "pt";

  return {
    i18n: true,
    nav: {
      url: `/${locale}`,
      title: (
        <span className="inline-flex items-center gap-2 font-semibold tracking-tight">
          <PayloadKitLogo className="size-6 shrink-0" />
          <span>payload-kit</span>
        </span>
      ),
    },
    githubUrl: "https://github.com/gngz/payload-kit",
    links: [
      {
        text: isPt ? "Documentação" : "Docs",
        url: `/${locale}/docs`,
        active: "nested-url",
      },
      {
        text: "Plugins",
        url: `/${locale}/docs/plugins/oidc`,
      },
      {
        text: isPt ? "Guias" : "Guides",
        url: `/${locale}/docs/guides/security-stack`,
      },
    ],
  };
}
