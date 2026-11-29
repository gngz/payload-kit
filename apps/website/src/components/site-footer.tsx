import Link from "next/link";

import { PayloadKitLogo } from "@/components/brand-icons";
import { BASE_PATH } from "@/lib/site";

export function SiteFooter({
  locale,
  variant = "home",
}: {
  locale: string;
  variant?: "home" | "docs";
}) {
  const isPt = locale === "pt";

  if (variant === "docs") {
    return (
      <footer className="pk-docs-colophon not-prose">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <span>{isPt ? "Licença MIT" : "MIT License"}</span>
          <span aria-hidden="true" className="text-[var(--color-rule-2)]">
            ·
          </span>
          <a
            href="https://github.com/gngz/payload-kit"
            target="_blank"
            rel="noreferrer"
            className="pk-footer-link"
          >
            GitHub
          </a>
          <a
            href="https://www.npmjs.com/org/payload-kit"
            target="_blank"
            rel="noreferrer"
            className="pk-footer-link"
          >
            npm
          </a>
          <a href={`${BASE_PATH}/llms.txt`} className="pk-footer-link">
            llms.txt
          </a>
        </div>

        <p className="m-0">
          {isPt ? "Criado por " : "Built by "}
          <a
            href="https://diogopassos.pt"
            target="_blank"
            rel="noreferrer"
            className="pk-link font-medium"
          >
            Diogo Passos
          </a>
        </p>
      </footer>
    );
  }

  return (
    <footer style={{ background: "var(--color-paper)" }}>
      <div className="pk-container pt-12 pb-8">
        <div className="grid grid-cols-1 gap-8 sm:grid-cols-2 lg:grid-cols-12">
          <div className="flex flex-col gap-3 sm:col-span-2 lg:col-span-6">
            <div className="inline-flex items-center gap-2 font-semibold tracking-tight">
              <PayloadKitLogo className="size-7 shrink-0" />
              <span style={{ color: "var(--color-ink)" }}>payload-kit</span>
            </div>
            <p className="max-w-md text-sm" style={{ color: "var(--color-muted)" }}>
              {isPt
                ? "Plugins modulares e open-source para aplicações Payload em produção."
                : "Modular, open-source plugins for production Payload apps."}
            </p>
          </div>

          <div className="lg:col-span-3">
            <p className="pk-footer-heading">{isPt ? "Documentação" : "Documentation"}</p>
            <ul className="flex flex-col gap-2 text-sm">
              <li>
                <Link href={`/${locale}/docs`} className="pk-footer-link">
                  {isPt ? "Introdução" : "Introduction"}
                </Link>
              </li>
              <li>
                <Link href={`/${locale}/docs/installation`} className="pk-footer-link">
                  {isPt ? "Instalação" : "Installation"}
                </Link>
              </li>
              <li>
                <Link href={`/${locale}/docs/guides/security-stack`} className="pk-footer-link">
                  {isPt ? "Stack de segurança" : "Security stack"}
                </Link>
              </li>
              <li>
                <a href={`${BASE_PATH}/llms.txt`} className="pk-footer-link">
                  llms.txt
                </a>
              </li>
            </ul>
          </div>

          <div className="lg:col-span-3">
            <p className="pk-footer-heading">{isPt ? "Projeto" : "Project"}</p>
            <ul className="flex flex-col gap-2 text-sm">
              <li>
                <a
                  href="https://github.com/gngz/payload-kit"
                  target="_blank"
                  rel="noreferrer"
                  className="pk-footer-link"
                >
                  GitHub
                </a>
              </li>
              <li>
                <a
                  href="https://github.com/gngz/payload-kit/releases"
                  target="_blank"
                  rel="noreferrer"
                  className="pk-footer-link"
                >
                  Releases
                </a>
              </li>
              <li>
                <a
                  href="https://www.npmjs.com/org/payload-kit"
                  target="_blank"
                  rel="noreferrer"
                  className="pk-footer-link"
                >
                  npm
                </a>
              </li>
            </ul>
          </div>
        </div>

        <div
          className="mt-8 flex flex-col items-start justify-between gap-3 pt-5 text-xs sm:flex-row sm:items-center"
          style={{
            borderTop: "1px solid var(--color-rule)",
            color: "var(--color-muted)",
          }}
        >
          <p>{isPt ? "Licença MIT" : "MIT License"}</p>
          <p>
            {isPt ? "Criado por " : "Built by "}
            <a
              href="https://diogopassos.pt"
              target="_blank"
              rel="noreferrer"
              className="pk-link font-medium"
            >
              Diogo Passos
            </a>
          </p>
        </div>
      </div>
    </footer>
  );
}
