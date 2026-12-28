import { Accordion, Accordions } from "fumadocs-ui/components/accordion";
import { File, Files, Folder } from "fumadocs-ui/components/files";
import { Step, Steps } from "fumadocs-ui/components/steps";
import { Tab, Tabs } from "fumadocs-ui/components/tabs";
import { TypeTable } from "fumadocs-ui/components/type-table";
import defaultMdxComponents from "fumadocs-ui/mdx";
import { ArrowRight } from "lucide-react";
import Link from "next/link";
import type { ComponentProps, HTMLAttributes, ReactNode } from "react";

import { Callout } from "@/components/callout";
import { DocsCodeBlock, type DocsCodeBlockProps, DocsPre } from "@/components/docs-code-block";
import { PackageInstall } from "@/components/package-install";
import { BASE_PATH } from "@/lib/site";

function DocsCards({ className = "", children, ...properties }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={`pk-doc-cards not-prose ${className}`.trim()} {...properties}>
      {children}
    </div>
  );
}

type DocsCardProps = Omit<HTMLAttributes<HTMLElement>, "title"> & {
  title: ReactNode;
  description?: ReactNode;
  href?: string;
  icon?: ReactNode;
  external?: boolean;
};

function DocsCard({
  title,
  description,
  href,
  icon,
  external,
  className = "",
  children,
  ...properties
}: DocsCardProps) {
  const inner = (
    <>
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          {icon && <span className="pk-doc-card-icon">{icon}</span>}
          <h3 className="pk-doc-card-title">{title}</h3>
        </div>
        {href && <ArrowRight className="pk-doc-card-arrow size-4 shrink-0" aria-hidden="true" />}
      </div>
      {description && <p className="pk-doc-card-desc">{description}</p>}
      {children && <div className="pk-doc-card-desc">{children}</div>}
    </>
  );

  const combinedClassName =
    `pk-surface pk-doc-card ${href ? "pk-doc-card-link" : ""} ${className}`.trim();

  if (href) {
    const isExternal = external ?? (href.startsWith("http://") || href.startsWith("https://"));
    if (isExternal) {
      return (
        <a
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          className={combinedClassName}
          {...(properties as ComponentProps<"a">)}
        >
          {inner}
        </a>
      );
    }
    return (
      <Link
        {...(properties as Omit<ComponentProps<typeof Link>, "href">)}
        href={href}
        className={combinedClassName}
      >
        {inner}
      </Link>
    );
  }

  return (
    <div className={combinedClassName} {...(properties as ComponentProps<"div">)}>
      {inner}
    </div>
  );
}

function DocsTable({ className = "", ...properties }: ComponentProps<"table">) {
  return (
    <div className="pk-surface pk-table-wrapper pk-docs-table-wrap not-prose my-6" tabIndex={0}>
      <table className={`pk-docs-table ${className}`.trim()} {...properties} />
    </div>
  );
}

const DefaultMdxLink = defaultMdxComponents.a;

function DocsLink({ href, ...properties }: ComponentProps<"a">) {
  return href?.startsWith("/") && (href.endsWith(".txt") || href.endsWith(".md")) ? (
    <a href={`${BASE_PATH}${href}`} {...properties} />
  ) : (
    <DefaultMdxLink href={href} {...properties} />
  );
}

export function getMDXComponents(components?: Record<string, unknown>) {
  return {
    ...defaultMdxComponents,
    a: DocsLink,
    pre: ({ children, ...properties }: DocsCodeBlockProps) => (
      <DocsCodeBlock {...properties}>
        <DocsPre>{children}</DocsPre>
      </DocsCodeBlock>
    ),
    table: DocsTable,
    Accordion,
    Accordions,
    Callout,
    Card: DocsCard,
    Cards: DocsCards,
    CodeBlock: DocsCodeBlock,
    File,
    Files,
    Folder,
    PackageInstall,
    Pre: DocsPre,
    Step,
    Steps,
    Tab,
    Tabs,
    TypeTable,
    ...components,
  };
}
