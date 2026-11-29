"use client";

import { useI18n } from "fumadocs-ui/contexts/i18n";
import { useNotebookLayout } from "fumadocs-ui/layouts/notebook";

import { GithubMark, NAV_COPY, SiteNavbar, ThemeToggle } from "@/components/site-navbar";

export function DocsMobileDrawerFooter() {
  const { locale = "en" } = useI18n();
  const copy = locale === "pt" ? NAV_COPY.pt : NAV_COPY.en;

  return (
    <div className="pk-docs-mobile-footer">
      <a
        href="https://github.com/gngz/payload-kit"
        target="_blank"
        rel="noopener noreferrer"
        className="pk-nav-icon-btn"
        aria-label="GitHub"
      >
        <GithubMark />
      </a>
      <ThemeToggle label={copy.themeAria} />
    </div>
  );
}

export function DocsNavbar() {
  const { slots } = useNotebookLayout();
  const sidebar = slots.sidebar?.useSidebar?.();

  return (
    <SiteNavbar
      className="[grid-area:header] layout:[--fd-header-height:61px]"
      isDocs
      onToggleDocsSidebar={sidebar ? () => sidebar.setOpen(!sidebar.open) : undefined}
    />
  );
}
