"use client";

import { useI18n } from "fumadocs-ui/contexts/i18n";
import { useSearchContext } from "fumadocs-ui/contexts/search";
import { useTheme } from "fumadocs-ui/provider/base";
import { Check, ChevronDown, Globe, Menu, Moon, PanelLeft, Search, Sun, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  type KeyboardEvent as ReactKeyboardEvent,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";

import { PayloadKitLogo } from "@/components/brand-icons";

type NavLinkItem = {
  href: string;
  label: string;
  active: boolean;
};

type LocaleOption = {
  locale: string;
  name: string;
};

function noop() {}
function subscribeNoop() {
  return noop;
}

export function ThemeToggle({ label, className = "" }: { label: string; className?: string }) {
  const { setTheme, resolvedTheme } = useTheme();
  const isMounted = useSyncExternalStore(
    subscribeNoop,
    () => true,
    () => false,
  );
  const isDark = isMounted && resolvedTheme === "dark";

  return (
    <button
      type="button"
      onClick={() => setTheme(isDark ? "light" : "dark")}
      aria-label={label}
      data-theme-toggle=""
      className={`pk-nav-icon-btn ${className}`}
    >
      {isDark ? (
        <Sun className="size-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
      ) : (
        <Moon className="size-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
      )}
    </button>
  );
}

export function GithubMark() {
  return (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0 1 12 6.844a9.59 9.59 0 0 1 2.504.337c1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.02 10.02 0 0 0 22 12.017C22 6.484 17.522 2 12 2Z" />
    </svg>
  );
}

function LanguageDropdown({
  locale,
  locales,
  onChange,
  label,
}: {
  locale: string;
  locales: LocaleOption[];
  onChange: (next: string) => void;
  label: string;
}) {
  const [open, setOpen] = useState(false);
  const containerReference = useRef<HTMLDivElement>(null);
  const triggerReference = useRef<HTMLButtonElement>(null);
  const itemReferences = useRef<Array<HTMLButtonElement | null>>([]);

  useEffect(() => {
    if (!open) return;

    const activeIndex = Math.max(
      0,
      locales.findIndex((item) => item.locale === locale),
    );
    itemReferences.current[activeIndex]?.focus();

    function onPointerDown(event: PointerEvent) {
      if (
        containerReference.current &&
        !containerReference.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    }

    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      setOpen(false);
      triggerReference.current?.focus();
    }

    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open, locale, locales]);

  const handleMenuKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    const currentIndex = itemReferences.current.indexOf(
      document.activeElement as HTMLButtonElement | null,
    );
    switch (event.key) {
      case "ArrowDown": {
        event.preventDefault();
        itemReferences.current[(currentIndex + 1) % locales.length]?.focus();
        break;
      }
      case "ArrowUp": {
        event.preventDefault();
        itemReferences.current[(currentIndex - 1 + locales.length) % locales.length]?.focus();
        break;
      }
      case "Home": {
        event.preventDefault();
        itemReferences.current[0]?.focus();
        break;
      }
      case "End": {
        event.preventDefault();
        itemReferences.current[locales.length - 1]?.focus();
        break;
      }
    }
  };

  return (
    <div ref={containerReference} className="pk-lang-menu">
      <button
        ref={triggerReference}
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={label}
        className="pk-lang-trigger"
      >
        <Globe className="size-3.5 shrink-0" aria-hidden="true" />
        <span>{locale.toUpperCase()}</span>
        <ChevronDown
          className={`size-3 shrink-0 transition-transform ${open ? "rotate-180" : ""}`}
          aria-hidden="true"
        />
      </button>

      {open && (
        <div
          role="menu"
          aria-label={label}
          className="pk-lang-popover"
          onKeyDown={handleMenuKeyDown}
        >
          {locales.map((item, index) => {
            const isActive = item.locale === locale;
            return (
              <button
                key={item.locale}
                ref={(element) => {
                  itemReferences.current[index] = element;
                }}
                type="button"
                role="menuitemradio"
                aria-checked={isActive}
                onClick={() => {
                  setOpen(false);
                  triggerReference.current?.focus();
                  if (!isActive) onChange(item.locale);
                }}
                className="pk-lang-option"
                data-active={isActive ? "true" : "false"}
              >
                <span className="flex items-center gap-2">
                  <span className="pk-lang-code">{item.locale.toUpperCase()}</span>
                  <span>{item.name}</span>
                </span>
                {isActive && (
                  <Check className="size-3.5 text-[var(--color-accent)]" aria-hidden="true" />
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

function MobileMenuButton({
  isDocs,
  isPt,
  mobileMenuOpen,
  onToggleDocsSidebar,
  onToggleMobileMenu,
}: {
  isDocs: boolean;
  isPt: boolean;
  mobileMenuOpen: boolean;
  onToggleDocsSidebar?: () => void;
  onToggleMobileMenu: () => void;
}) {
  if (isDocs && onToggleDocsSidebar) {
    return (
      <button
        type="button"
        onClick={onToggleDocsSidebar}
        className="pk-nav-icon-btn md:hidden"
        aria-label={isPt ? "Abrir menu de documentação" : "Toggle docs sidebar"}
      >
        <PanelLeft className="size-4" aria-hidden="true" />
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={onToggleMobileMenu}
      className="pk-nav-icon-btn md:hidden"
      aria-expanded={mobileMenuOpen}
      aria-label={isPt ? "Abrir navegação" : "Toggle navigation"}
    >
      {mobileMenuOpen ? (
        <X className="size-4" aria-hidden="true" />
      ) : (
        <Menu className="size-4" aria-hidden="true" />
      )}
    </button>
  );
}

function MobileNavDrawer({
  isPt,
  navLinks,
  themeLabel,
  onClose,
}: {
  isPt: boolean;
  navLinks: NavLinkItem[];
  themeLabel: string;
  onClose: () => void;
}) {
  return (
    <div className="pk-navbar-mobile md:hidden">
      <nav
        aria-label={isPt ? "Navegação móvel" : "Mobile navigation"}
        className="flex flex-col gap-1"
      >
        {navLinks.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            onClick={onClose}
            className="pk-nav-link"
            data-active={item.active ? "true" : "false"}
          >
            {item.label}
          </Link>
        ))}
      </nav>

      <div className="flex items-center justify-between pt-3 mt-3 border-t border-[var(--color-rule)]">
        <a
          href="https://github.com/gngz/payload-kit"
          target="_blank"
          rel="noopener noreferrer"
          className="pk-nav-icon-btn"
          aria-label="GitHub"
        >
          <GithubMark />
        </a>
        <ThemeToggle label={themeLabel} />
      </div>
    </div>
  );
}

export const NAV_COPY = {
  en: {
    nav: "Primary navigation",
    searchAria: "Search documentation",
    searchLabel: "Search...",
    langAria: "Choose language",
    themeAria: "Toggle theme",
  },
  pt: {
    nav: "Navegação principal",
    searchAria: "Pesquisar documentação",
    searchLabel: "Pesquisar...",
    langAria: "Escolher idioma",
    themeAria: "Alternar tema",
  },
} as const;

function buildNavLinks(locale: string, pathname: string): NavLinkItem[] {
  const isPt = locale === "pt";
  return [
    {
      href: `/${locale}/docs`,
      label: isPt ? "Documentação" : "Docs",
      active: pathname === `/${locale}/docs` || pathname.startsWith(`/${locale}/docs/installation`),
    },
    {
      href: `/${locale}/docs/plugins/oidc`,
      label: "Plugins",
      active: pathname.startsWith(`/${locale}/docs/plugins`),
    },
    {
      href: `/${locale}/docs/guides/security-stack`,
      label: isPt ? "Guias" : "Guides",
      active: pathname.startsWith(`/${locale}/docs/guides`),
    },
  ];
}

export function SiteNavbar({
  className = "",
  onToggleDocsSidebar,
  isDocs = false,
}: {
  className?: string;
  onToggleDocsSidebar?: () => void;
  isDocs?: boolean;
}) {
  const pathname = usePathname();
  const { setOpenSearch, enabled: searchEnabled } = useSearchContext();
  const { locale = "en", locales, onChange: onLocaleChange } = useI18n();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const isPt = locale === "pt";
  const copy = isPt ? NAV_COPY.pt : NAV_COPY.en;
  const navLinks = buildNavLinks(locale, pathname);

  return (
    <header className={`pk-navbar ${className}`.trim()}>
      <div className="pk-navbar-inner">
        <div className="flex items-center gap-6 min-w-0">
          <Link href={`/${locale}`} className="pk-navbar-brand">
            <PayloadKitLogo className="size-7 shrink-0" />
            <span className="font-semibold tracking-tight text-sm text-[var(--color-ink)]">
              payload-kit
            </span>
          </Link>

          <nav aria-label={copy.nav} className="hidden md:flex items-center gap-1">
            {navLinks.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="pk-nav-link"
                data-active={item.active ? "true" : "false"}
              >
                {item.label}
              </Link>
            ))}
          </nav>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2">
          {searchEnabled && (
            <button
              type="button"
              onClick={() => setOpenSearch(true)}
              className="pk-nav-search"
              aria-label={copy.searchAria}
            >
              <Search className="size-4 sm:size-3.5 shrink-0" aria-hidden="true" />
              <span className="hidden sm:inline">{copy.searchLabel}</span>
              <kbd className="pk-kbd hidden sm:inline-flex">⌘K</kbd>
            </button>
          )}

          {locales && locales.length > 1 && onLocaleChange && (
            <LanguageDropdown
              locale={locale}
              locales={locales}
              onChange={onLocaleChange}
              label={copy.langAria}
            />
          )}

          <ThemeToggle label={copy.themeAria} className="hidden sm:inline-flex" />

          <a
            href="https://github.com/gngz/payload-kit"
            target="_blank"
            rel="noopener noreferrer"
            className="pk-nav-icon-btn hidden sm:inline-flex"
            aria-label="GitHub"
          >
            <GithubMark />
          </a>

          <MobileMenuButton
            isDocs={isDocs}
            isPt={isPt}
            mobileMenuOpen={mobileMenuOpen}
            onToggleDocsSidebar={onToggleDocsSidebar}
            onToggleMobileMenu={() => setMobileMenuOpen((previous) => !previous)}
          />
        </div>
      </div>

      {!isDocs && mobileMenuOpen && (
        <MobileNavDrawer
          isPt={isPt}
          navLinks={navLinks}
          themeLabel={copy.themeAria}
          onClose={() => setMobileMenuOpen(false)}
        />
      )}
    </header>
  );
}

export function HomeNavbar() {
  return <SiteNavbar />;
}
