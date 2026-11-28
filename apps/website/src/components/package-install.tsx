"use client";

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

export function PackageInstall(properties: PackageInstallProps) {
  const [pm, setPm] = useSyncedPackageManager();
  const { copiedKey, copy } = useCopyFeedback();

  const output = buildCommand(pm, properties);
  const isCopied = copiedKey === "default";

  return (
    <div className="pk-pkg-install not-prose my-5">
      <div className="pk-pkg-install-bar">
        <div role="tablist" aria-label="Package manager" className="pk-pkg-tabs">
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
          aria-label="Copy command"
        >
          {isCopied ? (
            <>
              <Check className="size-3.5 text-[var(--color-accent)]" aria-hidden="true" />
              <span className="hidden sm:inline">Copied</span>
            </>
          ) : (
            <>
              <Copy className="size-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Copy</span>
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
