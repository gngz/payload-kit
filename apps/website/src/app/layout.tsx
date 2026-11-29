import "./globals.css";

import { RootProvider } from "fumadocs-ui/provider/next";
import type { Metadata } from "next";
import { JetBrains_Mono, Plus_Jakarta_Sans } from "next/font/google";
import type { ReactNode } from "react";

import { BASE_PATH, getOgImage, SITE_URL } from "@/lib/site";

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
  variable: "--font-sans-loaded",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  weight: ["400", "500"],
  display: "swap",
  preload: false,
  variable: "--font-mono-loaded",
});

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: "payload-kit — Essential plugins for Payload",
    template: "%s | payload-kit",
  },
  description:
    "Authentication, permissions, audit trails, and localization in standalone packages for production Payload apps.",
  authors: [{ name: "Diogo Passos", url: "https://diogopassos.pt" }],
  creator: "Diogo Passos",
  referrer: "strict-origin-when-cross-origin",
  openGraph: {
    type: "website",
    siteName: "payload-kit",
    title: "payload-kit — Essential plugins for Payload",
    description:
      "Authentication, permissions, audit trails, and localization in standalone packages for production Payload apps.",
    url: SITE_URL,
    images: [getOgImage("en")],
  },
  twitter: {
    card: "summary_large_image",
    title: "payload-kit — Essential plugins for Payload",
    description:
      "Authentication, permissions, audit trails, and localization in standalone packages for production Payload apps.",
    images: [getOgImage("en").url],
  },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html
      lang="en"
      className={`${plusJakartaSans.variable} ${jetbrainsMono.variable}`}
      suppressHydrationWarning
    >
      <head>
        <link
          rel="alternate"
          type="text/plain"
          href={`${BASE_PATH}/llms.txt`}
          title="LLM Documentation"
        />
      </head>
      <body className="flex min-h-screen flex-col">
        <RootProvider
          search={{
            options: {
              type: "static",
              api: `${BASE_PATH}/api/search`,
            },
          }}
        >
          {children}
        </RootProvider>
      </body>
    </html>
  );
}
