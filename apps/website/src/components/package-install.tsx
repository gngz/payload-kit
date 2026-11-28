"use client";

import { useI18n } from "fumadocs-ui/contexts/i18n";
import { Check, Copy, Terminal } from "lucide-react";

import {
  formatExecCommands,
  formatInstallCommand,
  PACKAGE_MANAGERS,
  type PackageManagerId,
  useCopyFeedback,
  useSyncedPackageManager,
} from "@/lib/package-manager";

import { BunIcon, NpmIcon, PnpmIcon, YarnIcon } from "./brand-icons";

export { type PackageManagerId, useSyncedPackageManager } from "@/lib/package-manager";

function PmIcon({ pm }: { pm: PackageManagerId }) {
  switch (pm) {
    case "pnpm": {
      return <PnpmIcon className="size-3.5 shrink-0" />;
    }
    case "npm": {
      return <NpmIcon className="size-3.5 shrink-0" />;
    }
    case "yarn": {
      return <YarnIcon className="size-3.5 shrink-0" />;
    }
    case "bun": {
      return <BunIcon className="size-3.5 shrink-0" />;
    }
  }
}

export function TerminalCommand({ command }: { command: string }) {
  const lines = command.split("\n");

  return (
    <>
      {lines.map((line, lineIndex) => {
        const tokens = line.trim().split(/\s+/).filter(Boolean);
        return (
          <span key={`${lineIndex}-${line}`} className="block">
            {tokens.map((token, index) => {
              const cls =
                index === 0
                  ? "pk-term-bin"
                  : index === 1
                    ? "pk-term-sub"
                    : token.startsWith("@")
                      ? "pk-term-pkg"
                      : "pk-term-arg";
              return (
                <span key={`${index}-${token}`}>
                  {index > 0 ? " " : ""}
                  <span className={cls}>{token}</span>
                </span>
              );
            })}
          </span>
        );
      })}
    </>
  );
}

export type PackageInstallProps = {
  /**
  Space-separated package list for install mode, e.g. "@payload-kit/audit-logs"
  */
  packages?: string;
  /**
  Single command for exec mode, e.g. "payload generate:importmap"
  */
  command?: string;
  /**
  Multiple commands for exec mode, rendered one per line
  */
  commands?: string[];
  /**
  "add" (default) installs packages; "exec" runs a CLI command
  */
  mode?: "add" | "exec";
};

function buildCommand(pm: PackageManagerId, properties: PackageInstallProps): string {
  const mode = properties.mode ?? (properties.command || properties.commands ? "exec" : "add");

  if (mode === "exec") {
    const list = properties.commands ?? (properties.command ? [properties.command] : []);
    return formatExecCommands(pm, list);
  }

  return formatInstallCommand(pm, properties.packages ?? "");
}

const INSTALL_COPY = {
  en: {
    pmLabel: "Package manager",
    copyAria: "Copy command",
    copy: "Copy",
    copied: "Copied",
  },
  pt: {
    pmLabel: "Gestor de pacotes",
    copyAria: "Copiar comando",
    copy: "Copiar",
    copied: "Copiado",
  },
} as const;

export function PackageInstall(properties: PackageInstallProps) {
  const { locale = "en" } = useI18n();
  const [pm, setPm] = useSyncedPackageManager();
  const { copiedKey, copy } = useCopyFeedback();

  const output = buildCommand(pm, properties);
  const isCopied = copiedKey === "default";
  const text = locale === "pt" ? INSTALL_COPY.pt : INSTALL_COPY.en;

  return (
    <div className="pk-pkg-install not-prose my-5">
      <div className="pk-pkg-install-bar">
        <div role="tablist" aria-label={text.pmLabel} className="pk-pkg-tabs">
          {PACKAGE_MANAGERS.map((item) => {
            const isActive = pm === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => setPm(item.id)}
                className="pk-pkg-tab"
              >
                <PmIcon pm={item.id} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => copy(output)}
          className="pk-btn-code shrink-0"
          aria-label={text.copyAria}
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
      </div>

      <div className="pk-pkg-install-body">
        <Terminal
          className="size-3.5 shrink-0 mt-1 text-[var(--color-accent)]"
          aria-hidden="true"
        />
        <pre className="pk-pkg-pre">
          <code>
            <TerminalCommand command={output} />
          </code>
        </pre>
      </div>
    </div>
  );
}
