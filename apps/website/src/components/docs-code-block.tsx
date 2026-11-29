"use client";

import { useI18n } from "fumadocs-ui/contexts/i18n";
import { Check, Copy, FileText } from "lucide-react";
import { type ComponentProps, type HTMLAttributes, type ReactNode, useRef } from "react";

import { TypeScriptIcon } from "@/components/brand-icons";
import { useCopyFeedback } from "@/lib/package-manager";

export function DocsPre({ className = "", children, ...properties }: ComponentProps<"pre">) {
  return (
    <pre
      className={`pk-code-pre min-w-full w-max *:flex *:flex-col ${className}`.trim()}
      {...properties}
    >
      {children}
    </pre>
  );
}

export type DocsCodeBlockProps = HTMLAttributes<HTMLElement> & {
  title?: string;
  icon?: ReactNode | string;
  allowCopy?: boolean | "true" | "false";
  keepBackground?: boolean;
  viewportProps?: HTMLAttributes<HTMLDivElement>;
  "data-line-numbers"?: boolean | string;
  "data-line-numbers-start"?: number | string;
};

const CODE_COPY = {
  en: {
    copy: "Copy",
    copied: "Copied",
    copyAria: "Copy code",
  },
  pt: {
    copy: "Copiar",
    copied: "Copiado",
    copyAria: "Copiar código",
  },
} as const;

function TitleIcon({ title, icon }: { title: string; icon?: ReactNode | string }) {
  const lower = title.toLowerCase();
  if (lower.endsWith(".ts") || lower.endsWith(".tsx") || lower.endsWith(".mts")) {
    return (
      <TypeScriptIcon
        className="size-4 shrink-0"
        style={{ color: "var(--color-accent)" }}
        aria-hidden="true"
      />
    );
  }

  if (typeof icon === "string") {
    return (
      <span
        className="inline-flex shrink-0 text-[var(--color-code-muted)] [&_svg]:size-3.5"
        aria-hidden="true"
        dangerouslySetInnerHTML={{ __html: icon }}
      />
    );
  }

  if (icon) {
    return <span className="inline-flex shrink-0 text-[var(--color-code-muted)]">{icon}</span>;
  }

  return (
    <FileText className="size-3.5 shrink-0 text-[var(--color-code-muted)]" aria-hidden="true" />
  );
}

export function DocsCodeBlock({
  title,
  icon,
  allowCopy = true,
  keepBackground: _keepBackground,
  viewportProps = {},
  className = "",
  children,
  ...properties
}: DocsCodeBlockProps) {
  const { locale = "en" } = useI18n();
  const { copiedKey, copy } = useCopyFeedback();
  const areaReference = useRef<HTMLDivElement>(null);

  const isCopyAllowed = allowCopy !== false && allowCopy !== "false";
  const isCopied = copiedKey === "default";
  const text = locale === "pt" ? CODE_COPY.pt : CODE_COPY.en;

  function handleCopy() {
    const preElement = areaReference.current?.querySelector("pre");
    if (!preElement) return;
    const clone = preElement.cloneNode(true) as HTMLElement;
    for (const ignoredNode of clone.querySelectorAll(".nd-copy-ignore")) {
      ignoredNode.replaceWith("\n");
    }
    copy(clone.textContent ?? "");
  }

  const lineStart = properties["data-line-numbers"]
    ? `line ${Number(properties["data-line-numbers-start"] ?? 1) - 1}`
    : undefined;

  return (
    <figure
      dir="ltr"
      tabIndex={-1}
      {...properties}
      className={`pk-code-block shiki relative not-prose my-5 ${className}`.trim()}
    >
      {title ? (
        <div className="pk-code-block-bar">
          <div className="flex min-w-0 items-center gap-2">
            <TitleIcon title={title} icon={icon} />
            <figcaption className="pk-code-block-title truncate">{title}</figcaption>
          </div>

          {isCopyAllowed && (
            <button
              type="button"
              onClick={handleCopy}
              className="pk-btn-code shrink-0"
              aria-label={text.copyAria}
              aria-live="polite"
            >
              {isCopied ? (
                <>
                  <Check className="size-3.5 text-[var(--color-accent)]" aria-hidden="true" />
                  <span className="hidden sm:inline">{text.copied}</span>
                </>
              ) : (
                <>
                  <Copy className="size-3.5" aria-hidden="true" />
                  <span className="hidden sm:inline">{text.copy}</span>
                </>
              )}
            </button>
          )}
        </div>
      ) : (
        isCopyAllowed && (
          <button
            type="button"
            onClick={handleCopy}
            className="pk-btn-code pk-code-block-float"
            aria-label={text.copyAria}
            aria-live="polite"
          >
            {isCopied ? (
              <>
                <Check className="size-3.5 text-[var(--color-accent)]" aria-hidden="true" />
                <span className="hidden sm:inline">{text.copied}</span>
              </>
            ) : (
              <>
                <Copy className="size-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">{text.copy}</span>
              </>
            )}
          </button>
        )
      )}

      <div
        ref={areaReference}
        tabIndex={0}
        {...viewportProps}
        className={`pk-code-block-body fd-scroll-container ${viewportProps.className ?? ""}`.trim()}
        style={{
          ...(!title && { ["--padding-right" as string]: "6.5rem" }),
          ...(lineStart && { counterSet: lineStart }),
          ...viewportProps.style,
        }}
      >
        {children}
      </div>
    </figure>
  );
}
