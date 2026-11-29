"use client";

import Link from "next/link";
import { type CSSProperties, type KeyboardEvent, useId, useRef, useState } from "react";

export interface CatalogCategory {
  id: string;
  label: string;
  description: string;
}

export interface CatalogPlugin {
  id: string;
  categoryId: string;
  label: string;
  pkg: string;
  summary: string;
  exportsList: string;
  docsHref: string;
}

export function PackageCatalog({
  categories,
  plugins,
  locale = "en",
}: {
  categories: readonly CatalogCategory[];
  plugins: readonly CatalogPlugin[];
  locale?: string;
}) {
  const isPt = locale === "pt";
  const baseId = useId();
  const [activeCategory, setActiveCategory] = useState<string>("all");
  const tabReferences = useRef<Array<HTMLButtonElement | null>>([]);

  const pluginsByCategory = Map.groupBy(plugins, (plugin) => plugin.categoryId);

  const tabs = [
    {
      id: "all",
      label: isPt ? "Todas as categorias" : "All categories",
      count: plugins.length,
    },
    ...categories.map((cat) => ({
      id: cat.id,
      label: cat.label,
      count: pluginsByCategory.get(cat.id)?.length ?? 0,
    })),
  ];

  const visibleCategories =
    activeCategory === "all" ? categories : categories.filter((cat) => cat.id === activeCategory);

  const tableLabels = {
    "--col-summary": `"${isPt ? "Resumo" : "Summary"}"`,
    "--col-exports": '"Exports"',
    "--col-docs": `"${isPt ? "Documentação" : "Docs"}"`,
  } as CSSProperties;

  const selectTab = (index: number) => {
    const nextTab = tabs[index];
    if (!nextTab) return;
    setActiveCategory(nextTab.id);
    const button = tabReferences.current[index];
    button?.focus();
    button?.scrollIntoView({ block: "nearest", inline: "nearest" });
  };

  const handleTabKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    switch (event.key) {
      case "ArrowRight": {
        event.preventDefault();
        selectTab((index + 1) % tabs.length);
        break;
      }
      case "ArrowLeft": {
        event.preventDefault();
        selectTab((index - 1 + tabs.length) % tabs.length);
        break;
      }
      case "Home": {
        event.preventDefault();
        selectTab(0);
        break;
      }
      case "End": {
        event.preventDefault();
        selectTab(tabs.length - 1);
        break;
      }
    }
  };

  return (
    <div className="flex flex-col gap-8">
      {/* Single-row horizontal scrollable category tablist (WCAG 1.4.1 underline indicator) */}
      <div
        className="pk-cat-tablist"
        role="tablist"
        aria-label={isPt ? "Filtrar por categoria" : "Filter by category"}
      >
        {tabs.map((tab, index) => {
          const isSelected = activeCategory === tab.id;
          return (
            <button
              key={tab.id}
              ref={(element) => {
                tabReferences.current[index] = element;
              }}
              id={`${baseId}-tab-${tab.id}`}
              type="button"
              role="tab"
              aria-selected={isSelected}
              tabIndex={isSelected ? 0 : -1}
              className="pk-cat-tab"
              onKeyDown={(event) => handleTabKeyDown(event, index)}
              onClick={(event) => {
                setActiveCategory(tab.id);
                event.currentTarget.scrollIntoView({
                  block: "nearest",
                  inline: "nearest",
                });
              }}
            >
              <span>{tab.label}</span>
              <span className="pk-cat-count">{tab.count}</span>
            </button>
          );
        })}
      </div>

      {/* Category panels */}
      <div
        role="tabpanel"
        aria-labelledby={`${baseId}-tab-${activeCategory}`}
        className="flex flex-col gap-10"
      >
        {visibleCategories.map((category) => {
          const rows = pluginsByCategory.get(category.id) ?? [];
          const headingId = `${baseId}-heading-${category.id}`;

          return (
            <div key={category.id} className="flex flex-col gap-3">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h3
                  id={headingId}
                  className="text-lg font-semibold"
                  style={{ color: "var(--color-ink)" }}
                >
                  {category.label}
                </h3>
                <p className="text-sm" style={{ color: "var(--color-muted)" }}>
                  {category.description}
                </p>
              </div>

              <div
                className="pk-surface pk-table-wrapper"
                tabIndex={0}
                role="region"
                aria-labelledby={headingId}
              >
                <table className="pk-rule-table" style={tableLabels}>
                  <thead>
                    <tr>
                      <th scope="col">{isPt ? "Pacote" : "Package"}</th>
                      <th scope="col">{isPt ? "Resumo" : "Summary"}</th>
                      <th scope="col">Exports</th>
                      <th scope="col">{isPt ? "Documentação" : "Docs"}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((plugin) => (
                      <tr key={plugin.id}>
                        <th scope="row" className="pk-row-header whitespace-nowrap">
                          <code
                            className="text-sm font-medium"
                            style={{
                              fontFamily: "var(--font-mono-face)",
                              color: "var(--color-ink)",
                            }}
                          >
                            {plugin.pkg}
                          </code>
                        </th>
                        <td
                          className="pk-cell-summary text-sm"
                          style={{ color: "var(--color-ink-2)" }}
                        >
                          {plugin.summary}
                        </td>
                        <td className="pk-cell-exports whitespace-nowrap">
                          <code
                            className="text-xs font-medium"
                            style={{
                              fontFamily: "var(--font-mono-face)",
                              color: "var(--color-accent)",
                            }}
                          >
                            {plugin.exportsList}
                          </code>
                        </td>
                        <td className="pk-cell-docs whitespace-nowrap">
                          <Link href={plugin.docsHref} className="pk-link text-sm font-medium">
                            {plugin.label}
                          </Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
