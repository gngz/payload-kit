import type { ReactNode } from "react";

import { HomeNavbar } from "@/components/site-navbar";

export default async function Layout({
  params,
  children,
}: {
  params: Promise<{ lang: string }>;
  children: ReactNode;
}) {
  const { lang } = await params;
  const isPt = lang === "pt";

  return (
    <div id="nd-home-layout" className="flex min-h-screen flex-col">
      <a href="#main-content" className="pk-skip-link">
        {isPt ? "Saltar para o conteúdo" : "Skip to content"}
      </a>
      <HomeNavbar />
      {children}
    </div>
  );
}
