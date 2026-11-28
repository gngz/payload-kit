import "./globals.css";

import { RootProvider } from "fumadocs-ui/provider/next";
import type { Metadata } from "next";
import { JetBrains_Mono, Plus_Jakarta_Sans } from "next/font/google";
import type { ReactNode } from "react";

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-sans-loaded",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  weight: ["400", "500"],
  variable: "--font-mono-loaded",
});

const basePath = process.env.NEXT_PUBLIC_BASE_PATH || "";
const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL || "https://payload-kit.pages.dev").replace(
  /\/$/,
  "",
);

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: "payload-kit — Modular plugins for Payload CMS v3",
    template: "%s | payload-kit",
  },
  description:
    "Independent, type-safe ESM plugins for Payload CMS v3: OIDC SSO, RBAC, Audit Logs, Password Policy, and European Portuguese localization.",
  authors: [{ name: "Diogo Passos", url: "https://diogopassos.pt" }],
  creator: "Diogo Passos",
  referrer: "strict-origin-when-cross-origin",
  openGraph: {
    type: "website",
    siteName: "payload-kit",
    title: "payload-kit — Modular plugins for Payload CMS v3",
    description:
      "Independent, type-safe ESM plugins for Payload CMS v3: OIDC SSO, RBAC, Audit Logs, Password Policy, and European Portuguese localization.",
    url: siteUrl,
  },
  twitter: {
    card: "summary_large_image",
    title: "payload-kit — Modular plugins for Payload CMS v3",
    description:
      "Independent, type-safe ESM plugins for Payload CMS v3: OIDC SSO, RBAC, Audit Logs, Password Policy, and European Portuguese localization.",
  },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html
      lang="en"
      className={`${plusJakartaSans.variable} ${jetbrainsMono.variable}`}
      suppressHydrationWarning
    >
      <body className="flex min-h-screen flex-col">
        <RootProvider
          search={{
            options: {
              type: "static",
              api: `${basePath}/api/search`,
            },
          }}
        >
          {children}
        </RootProvider>
      </body>
    </html>
  );
}
