"use client";

import {
  Check,
  Copy,
  Globe,
  KeyRound,
  Lock,
  ScrollText,
  Search,
  ShieldCheck,
  Smartphone,
  Terminal,
  X,
} from "lucide-react";
import Link from "next/link";
import type { CSSProperties } from "react";
import { Fragment, useState } from "react";

import { BunIcon, NpmIcon, PnpmIcon, TypeScriptIcon, YarnIcon } from "@/components/brand-icons";
import { TerminalCommand } from "@/components/package-install";
import {
  formatExecCommands,
  formatInstallCommand,
  PACKAGE_MANAGERS,
  type PackageManagerId,
  useCopyFeedback,
  useSyncedPackageManager,
} from "@/lib/package-manager";
import type { PluginId } from "@/lib/plugins";

type CopyTarget = "install" | "config" | "importmap";

const MANAGER_ICONS: Record<PackageManagerId, typeof PnpmIcon> = {
  pnpm: PnpmIcon,
  npm: NpmIcon,
  yarn: YarnIcon,
  bun: BunIcon,
};

const ICONS: Record<PluginId, typeof KeyRound> = {
  oidc: KeyRound,
  totp: Smartphone,
  rbac: ShieldCheck,
  "audit-logs": ScrollText,
  "password-policy": Lock,
  "language-pt-pt": Globe,
};

export type HighlightToken = readonly [text: string, light: string, dark: string];
export type HighlightLines = readonly (readonly HighlightToken[])[];

function HighlightedBlock({ lines }: { lines: HighlightLines }) {
  return (
    <pre className="shiki shiki-themes vitesse-light vitesse-dark" tabIndex={0}>
      <code>
        {lines.map((tokens, lineIndex) => (
          <Fragment key={lineIndex}>
            <span className="line">
              {tokens.length === 0 && lineIndex < lines.length - 1
                ? null
                : tokens.map(([text, light, dark], tokenIndex) => {
                    const style: CSSProperties & {
                      "--shiki-light"?: string;
                      "--shiki-dark"?: string;
                    } = {};
                    if (light) style["--shiki-light"] = light;
                    if (dark) style["--shiki-dark"] = dark;
                    return (
                      <span key={tokenIndex} style={style}>
                        {text}
                      </span>
                    );
                  })}
            </span>
            {lineIndex < lines.length - 1 ? "\n" : null}
          </Fragment>
        ))}
      </code>
    </pre>
  );
}

export interface StackCategory {
  id: string;
  label: string;
  description: string;
}

export interface StackPluginItem {
  id: PluginId;
  categoryId: string;
  label: string;
  pkg: string;
  docsHref: string;
  importRaw: string;
  importHighlighted: HighlightLines;
  configRaw: string;
  configHighlighted: HighlightLines;
}

function CopyButtonLabel({
  copied,
  label,
  isPt,
}: {
  copied: boolean;
  label: string;
  isPt: boolean;
}) {
  const Icon = copied ? Check : Copy;
  return (
    <>
      <Icon className="size-3.5" />
      <span>{copied ? (isPt ? "Copiado" : "Copied") : label}</span>
    </>
  );
}

function WorkbenchToolbar({
  isPt,
  selectedCount,
  hasPtPt,
  manager,
  onSelectPreset,
  onSelectManager,
}: {
  isPt: boolean;
  selectedCount: number;
  hasPtPt: boolean;
  manager: PackageManagerId;
  onSelectPreset: (ids: PluginId[]) => void;
  onSelectManager: (pm: PackageManagerId) => void;
}) {
  return (
    <div className="pk-workbench-bar">
      <div className="flex flex-wrap items-center gap-2">
        <span className="pk-label">{isPt ? "Predefinições" : "Presets"}</span>
        <button
          type="button"
          className="pk-chip"
          aria-pressed={selectedCount === 4 && !hasPtPt}
          onClick={() => onSelectPreset(["oidc", "rbac", "audit-logs", "password-policy"])}
        >
          {isPt ? "Stack de segurança" : "Security stack"}
        </button>
        <button
          type="button"
          className="pk-chip"
          aria-pressed={selectedCount === 5}
          onClick={() =>
            onSelectPreset(["oidc", "rbac", "audit-logs", "password-policy", "language-pt-pt"])
          }
        >
          {isPt ? "Kit completo" : "Full kit"}
        </button>
      </div>

      <div
        className="pk-segmented"
        role="group"
        aria-label={isPt ? "Gestor de pacotes" : "Package manager"}
      >
        {PACKAGE_MANAGERS.map((item) => {
          const ManagerIcon = MANAGER_ICONS[item.id];
          return (
            <button
              key={item.id}
              type="button"
              className="pk-seg-btn"
              aria-pressed={manager === item.id}
              onClick={() => onSelectManager(item.id)}
            >
              <ManagerIcon className="size-3.5" />
              <span>{item.id}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function WorkbenchSidebar({
  isPt,
  query,
  onQueryChange,
  items,
  filteredGroups,
  selectedSet,
  selectedCount,
  onTogglePlugin,
  onToggleCategory,
}: {
  isPt: boolean;
  query: string;
  onQueryChange: (value: string) => void;
  items: StackPluginItem[];
  filteredGroups: { category: StackCategory; items: StackPluginItem[] }[];
  selectedSet: ReadonlySet<PluginId>;
  selectedCount: number;
  onTogglePlugin: (id: PluginId) => void;
  onToggleCategory: (categoryId: string) => void;
}) {
  return (
    <aside
      className="pk-workbench-sidebar"
      aria-label={isPt ? "Selecionar plugins por categoria" : "Select plugins by category"}
    >
      <div className="pk-wb-search-wrap">
        <Search className="pk-wb-search-icon size-4" aria-hidden="true" />
        <input
          type="search"
          value={query}
          onChange={(event) => onQueryChange(event.target.value)}
          placeholder={isPt ? "Filtrar plugins ou categorias…" : "Filter plugins or categories…"}
          aria-label={isPt ? "Filtrar plugins" : "Filter plugins"}
          className="pk-wb-search"
        />
        {query && (
          <button
            type="button"
            onClick={() => onQueryChange("")}
            className="pk-wb-search-clear"
            aria-label={isPt ? "Limpar filtro" : "Clear filter"}
          >
            <X className="size-3.5" />
          </button>
        )}
      </div>

      <div className="pk-wb-list">
        {filteredGroups.length === 0 ? (
          <div className="flex flex-col items-start gap-2 p-4 text-sm">
            <p style={{ color: "var(--color-muted)" }}>
              {isPt ? "Nenhum plugin encontrado." : "No matching plugins."}
            </p>
            <button type="button" onClick={() => onQueryChange("")} className="pk-text-action">
              {isPt ? "Limpar filtro" : "Clear filter"}
            </button>
          </div>
        ) : (
          filteredGroups.map(({ category, items: groupItems }) => {
            const allCategoryItems = items.filter((index) => index.categoryId === category.id);
            const selectedInCat = allCategoryItems.filter((index) =>
              selectedSet.has(index.id),
            ).length;
            const isAllSelected = selectedInCat === allCategoryItems.length;
            const canClear = selectedCount > selectedInCat;

            return (
              <div
                key={category.id}
                className="pk-wb-group"
                role="group"
                aria-labelledby={`wb-cat-${category.id}`}
              >
                <div className="pk-wb-group-header">
                  <div className="flex items-baseline gap-2">
                    <span id={`wb-cat-${category.id}`} className="pk-wb-group-title">
                      {category.label}
                    </span>
                    <span className="pk-cat-count">
                      {selectedInCat}/{allCategoryItems.length}
                    </span>
                  </div>

                  {allCategoryItems.length > 1 && (
                    <button
                      type="button"
                      className="pk-text-action"
                      disabled={isAllSelected && !canClear}
                      onClick={() => onToggleCategory(category.id)}
                    >
                      {isAllSelected ? (isPt ? "Limpar" : "Clear") : isPt ? "Todos" : "All"}
                    </button>
                  )}
                </div>

                <div className="flex flex-col gap-1">
                  {groupItems.map((item) => {
                    const Icon = ICONS[item.id];
                    const active = selectedSet.has(item.id);
                    return (
                      <button
                        key={item.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => onTogglePlugin(item.id)}
                        className="pk-wb-item"
                      >
                        <span className="pk-wb-item-icon" aria-hidden="true">
                          <Icon className="size-4" strokeWidth={1.75} />
                        </span>
                        <span className="flex min-w-0 flex-1 flex-col text-left">
                          <span className="truncate text-sm font-medium">{item.label}</span>
                          <span
                            className="truncate text-xs"
                            style={{
                              fontFamily: "var(--font-mono-face)",
                              color: "var(--color-muted)",
                            }}
                          >
                            {item.pkg}
                          </span>
                        </span>
                        <span className="pk-wb-check" aria-hidden="true">
                          {active && <Check className="size-3.5" strokeWidth={2.5} />}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })
        )}
      </div>
    </aside>
  );
}

const EDITOR_COPY = {
  en: {
    singular: "active plugin",
    plural: "active plugins",
    copyInstallAria: "Copy install command",
    copy: "Copy",
    openDocs: "Open docs",
    copyConfigAria: "Copy payload.config.ts",
    copyConfig: "Copy config",
    importMapNote: "With OIDC Admin UI enabled, regenerate the import map:",
  },
  pt: {
    singular: "plugin ativo",
    plural: "plugins ativos",
    copyInstallAria: "Copiar comando de instalação",
    copy: "Copiar",
    openDocs: "Abrir docs",
    copyConfigAria: "Copiar payload.config.ts",
    copyConfig: "Copiar config",
    importMapNote: "Com a UI Admin de OIDC ativa, regenera o import map:",
  },
} as const;

function WorkbenchEditor({
  isPt,
  activeItems,
  hasOidc,
  hasPtPt,
  installCommand,
  importMapCommand,
  rawConfig,
  copiedTarget,
  onCopy,
  baseImportHighlighted,
  i18nBlockHighlighted,
  configOpenHighlighted,
  configOpenI18nHighlighted,
  configCloseHighlighted,
}: {
  isPt: boolean;
  activeItems: StackPluginItem[];
  hasOidc: boolean;
  hasPtPt: boolean;
  installCommand: string;
  importMapCommand: string;
  rawConfig: string;
  copiedTarget: CopyTarget | null;
  onCopy: (text: string, target: CopyTarget) => void;
  baseImportHighlighted: HighlightLines;
  i18nBlockHighlighted: HighlightLines;
  configOpenHighlighted: HighlightLines;
  configOpenI18nHighlighted: HighlightLines;
  configCloseHighlighted: HighlightLines;
}) {
  const t = isPt ? EDITOR_COPY.pt : EDITOR_COPY.en;
  const countLabel = activeItems.length === 1 ? t.singular : t.plural;

  return (
    <div className="pk-workbench-main">
      <div className="pk-wb-install">
        <div className="flex min-w-0 items-center gap-2 overflow-x-auto">
          <Terminal
            className="size-4 shrink-0"
            style={{ color: "var(--color-accent)" }}
            aria-hidden="true"
          />
          <code
            className="whitespace-nowrap text-xs sm:text-sm"
            style={{ fontFamily: "var(--font-mono-face)" }}
          >
            <TerminalCommand command={installCommand} />
          </code>
        </div>
        <button
          type="button"
          onClick={() => onCopy(installCommand, "install")}
          className="pk-btn-code shrink-0"
          aria-label={t.copyInstallAria}
        >
          <CopyButtonLabel copied={copiedTarget === "install"} label={t.copy} isPt={isPt} />
        </button>
      </div>

      <div className="pk-code-header">
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-2">
            <TypeScriptIcon className="size-4 shrink-0" />
            <span style={{ fontFamily: "var(--font-mono-face)", color: "var(--color-code-ink)" }}>
              payload.config.ts
            </span>
          </span>
          <span>
            {activeItems.length} {countLabel}
          </span>
        </div>

        <div className="flex items-center gap-2">
          {activeItems.length === 1 && (
            <Link
              href={activeItems[0].docsHref}
              className="pk-btn-code"
              style={{ textDecoration: "none" }}
            >
              {t.openDocs}
            </Link>
          )}
          <button
            type="button"
            onClick={() => onCopy(rawConfig, "config")}
            className="pk-btn-code"
            aria-label={t.copyConfigAria}
          >
            <CopyButtonLabel copied={copiedTarget === "config"} label={t.copyConfig} isPt={isPt} />
          </button>
        </div>
      </div>

      <div className="pk-shiki-stack pk-wb-code-scroll">
        {hasPtPt && (
          <div className="pk-shiki-line">
            <HighlightedBlock lines={i18nBlockHighlighted} />
          </div>
        )}
        <div className="pk-shiki-line">
          <HighlightedBlock lines={baseImportHighlighted} />
        </div>
        {activeItems.map((item) => (
          <div key={`imp-${item.id}`} className="pk-shiki-line">
            <HighlightedBlock lines={item.importHighlighted} />
          </div>
        ))}
        <div className="h-4" aria-hidden="true" />
        <div className="pk-shiki-line">
          <HighlightedBlock lines={hasPtPt ? configOpenI18nHighlighted : configOpenHighlighted} />
        </div>
        {activeItems.map((item) => (
          <div key={`cfg-${item.id}`} className="pk-shiki-line">
            <HighlightedBlock lines={item.configHighlighted} />
          </div>
        ))}
        <div className="pk-shiki-line">
          <HighlightedBlock lines={configCloseHighlighted} />
        </div>
      </div>

      {hasOidc && (
        <div className="pk-wb-footer">
          <span>
            {t.importMapNote}{" "}
            <code style={{ fontFamily: "var(--font-mono-face)", color: "var(--color-code-ink)" }}>
              {importMapCommand}
            </code>
          </span>
          <button
            type="button"
            onClick={() => onCopy(importMapCommand, "importmap")}
            className="pk-btn-code shrink-0"
          >
            <CopyButtonLabel copied={copiedTarget === "importmap"} label={t.copy} isPt={isPt} />
          </button>
        </div>
      )}
    </div>
  );
}

export function StackBuilder({
  categories,
  items,
  locale = "en",
  baseImportHighlighted,
  configOpenHighlighted,
  configOpenI18nHighlighted,
  configCloseHighlighted,
  i18nBlockHighlighted,
}: {
  categories: readonly StackCategory[];
  items: StackPluginItem[];
  locale?: string;
  baseImportHighlighted: HighlightLines;
  configOpenHighlighted: HighlightLines;
  configOpenI18nHighlighted: HighlightLines;
  configCloseHighlighted: HighlightLines;
  i18nBlockHighlighted: HighlightLines;
}) {
  const isPt = locale === "pt";
  const [manager, setManager] = useSyncedPackageManager();
  const [selected, setSelected] = useState<PluginId[]>(["oidc", "rbac", "audit-logs"]);
  const [query, setQuery] = useState("");
  const { copiedKey: copiedTarget, copy: copyText } = useCopyFeedback<CopyTarget>();

  const selectedSet = new Set(selected);
  const activeItems = items.filter((item) => selectedSet.has(item.id));
  const hasOidc = selectedSet.has("oidc");
  const hasPtPt = selectedSet.has("language-pt-pt");

  const normalizedQuery = query.trim().toLowerCase();
  const filteredGroups = categories
    .map((category) => {
      const catMatches = category.label.toLowerCase().includes(normalizedQuery);
      const groupItems = items.filter((item) => {
        if (item.categoryId !== category.id) return false;
        if (!normalizedQuery || catMatches) return true;
        return (
          item.label.toLowerCase().includes(normalizedQuery) ||
          item.pkg.toLowerCase().includes(normalizedQuery)
        );
      });
      return { category, items: groupItems };
    })
    .filter((group) => group.items.length > 0);

  const installCommand = formatInstallCommand(
    manager,
    activeItems.map((index) => index.pkg).join(" "),
  );
  const importMapCommand = formatExecCommands(manager, ["payload generate:importmap"]);
  const rawConfig = [
    ...(hasPtPt ? ['import { en } from "@payloadcms/translations/languages/en";'] : []),
    'import { buildConfig } from "payload";',
    ...activeItems.map((index) => index.importRaw),
    "",
    "export default buildConfig({",
    ...(hasPtPt ? ["  i18n: { supportedLanguages: { en } },"] : []),
    "  plugins: [",
    ...activeItems.map((index) => index.configRaw),
    "  ],",
    "});",
  ].join("\n");

  function togglePlugin(id: PluginId) {
    setSelected((previous) => {
      if (previous.includes(id)) {
        return previous.length > 1 ? previous.filter((item) => item !== id) : previous;
      }
      return [...previous, id];
    });
  }

  function toggleCategory(categoryId: string) {
    const categoryPluginIds = items
      .filter((item) => item.categoryId === categoryId)
      .map((item) => item.id);
    const categoryIdSet = new Set(categoryPluginIds);
    const allSelected = categoryPluginIds.every((id) => selectedSet.has(id));

    if (allSelected) {
      const remaining = selected.filter((id) => !categoryIdSet.has(id));
      if (remaining.length > 0) setSelected(remaining);
    } else {
      setSelected((previous) => [...new Set([...previous, ...categoryPluginIds])]);
    }
  }

  return (
    <div className="pk-workbench">
      <WorkbenchToolbar
        isPt={isPt}
        selectedCount={selected.length}
        hasPtPt={hasPtPt}
        manager={manager}
        onSelectPreset={setSelected}
        onSelectManager={setManager}
      />

      <div className="pk-workbench-body">
        <WorkbenchSidebar
          isPt={isPt}
          query={query}
          onQueryChange={setQuery}
          items={items}
          filteredGroups={filteredGroups}
          selectedSet={selectedSet}
          selectedCount={selected.length}
          onTogglePlugin={togglePlugin}
          onToggleCategory={toggleCategory}
        />

        <WorkbenchEditor
          isPt={isPt}
          activeItems={activeItems}
          hasOidc={hasOidc}
          hasPtPt={hasPtPt}
          installCommand={installCommand}
          importMapCommand={importMapCommand}
          rawConfig={rawConfig}
          copiedTarget={copiedTarget}
          onCopy={copyText}
          baseImportHighlighted={baseImportHighlighted}
          i18nBlockHighlighted={i18nBlockHighlighted}
          configOpenHighlighted={configOpenHighlighted}
          configOpenI18nHighlighted={configOpenI18nHighlighted}
          configCloseHighlighted={configCloseHighlighted}
        />
      </div>
    </div>
  );
}
