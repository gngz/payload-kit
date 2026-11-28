import { DocsLayout } from "fumadocs-ui/layouts/notebook";
import type { ReactNode } from "react";

import { DocsMobileDrawerFooter, DocsNavbar } from "@/components/site-navbar";
import { baseOptions } from "@/lib/layout.shared";
import { source } from "@/lib/source";

export default async function Layout({
  params,
  children,
}: {
  params: Promise<{ lang: string }>;
  children: ReactNode;
}) {
  const { lang } = await params;
  const options = baseOptions(lang);

  return (
    <DocsLayout
      tree={source.getPageTree(lang)}
      {...options}
      nav={{ ...options.nav, mode: "top" }}
      sidebar={{ footer: <DocsMobileDrawerFooter /> }}
      slots={{ header: DocsNavbar }}
    >
      {children}
    </DocsLayout>
  );
}
