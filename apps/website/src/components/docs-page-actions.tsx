"use client";

import { Check, Copy, ExternalLink, Package } from "lucide-react";
import { useEffect, useRef } from "react";

import {
  formatInstallCommand,
  useCopyFeedback,
  useSyncedPackageManager,
} from "@/lib/package-manager";

type DocsPageActionsProps = {
  locale: string;
  markdownUrl: string;
  githubUrl: string;
  packageName?: string;
};

export function DocsPageActions({
  locale,
  markdownUrl,
  githubUrl,
  packageName,
}: DocsPageActionsProps) {
  const [pm] = useSyncedPackageManager();
  const { copiedKey, copy } = useCopyFeedback<"md" | "pkg">();
  const markdownCacheReference = useRef<string | null>(null);
  const isPt = locale === "pt";

  useEffect(() => {
    markdownCacheReference.current = null;
  }, [markdownUrl]);

  async function handleCopyMarkdown() {
    let text = markdownCacheReference.current;
    if (text === null) {
      try {
        const response = await fetch(markdownUrl);
        if (!response.ok) return;
        text = await response.text();
        markdownCacheReference.current = text;
      } catch {
        return;
      }
    }
    await copy(text, "md");
  }

  const isCopiedMd = copiedKey === "md";
  const isCopiedPackage = copiedKey === "pkg";

  return (
    <div className="pk-docs-actions not-prose">
      {packageName && (
        <button
          type="button"
          onClick={() => {
            void copy(formatInstallCommand(pm, packageName), "pkg");
          }}
          className="pk-docs-action-btn font-mono text-[var(--color-ink)]"
          title={isPt ? `Copiar comando de instalação (${pm})` : `Copy install command (${pm})`}
        >
          {isCopiedPackage ? (
            <Check className="size-3.5 text-[var(--color-accent)]" aria-hidden="true" />
          ) : (
            <Package className="size-3.5 text-[var(--color-accent)]" aria-hidden="true" />
          )}
          <span>
            {isCopiedPackage ? (isPt ? "Comando copiado" : "Install copied") : packageName}
          </span>
        </button>
      )}

      <div className="flex flex-wrap items-center gap-2 sm:ml-auto">
        <button
          type="button"
          onClick={() => {
            void handleCopyMarkdown();
          }}
          className="pk-docs-action-btn"
        >
          {isCopiedMd ? (
            <Check className="size-3.5 text-[var(--color-accent)]" aria-hidden="true" />
          ) : (
            <Copy className="size-3.5" aria-hidden="true" />
          )}
          <span>
            {isCopiedMd
              ? isPt
                ? "Copiado"
                : "Copied"
              : isPt
                ? "Copiar Markdown"
                : "Copy Markdown"}
          </span>
        </button>

        <a
          href={githubUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="pk-docs-action-btn"
        >
          <ExternalLink className="size-3.5" aria-hidden="true" />
          <span>{isPt ? "Editar no GitHub" : "Edit on GitHub"}</span>
        </a>
      </div>
    </div>
  );
}
