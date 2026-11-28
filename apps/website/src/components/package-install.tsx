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
      {lines.map((line, lineIdx) => {
        const tokens = line.trim().split(/\s+/).filter(Boolean);
        return (
          <span key={`${lineIdx}-${line}`} className="block">
            {tokens.map((token, idx) => {
              const cls =
                idx === 0
                  ? "pk-term-bin"
                  : idx === 1
                    ? "pk-term-sub"
                    : token.startsWith("@")
                      ? "pk-term-pkg"
                      : "pk-term-arg";
              return (
                <span key={`${idx}-${token}`}>
                  {idx > 0 ? " " : ""}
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
  /** Space-separated package list for install mode, e.g. "@payload-kit/audit-logs" */
  packages?: string;
  /** Single command for exec mode, e.g. "payload generate:importmap" */
  command?: string;
  /** Multiple commands for exec mode, rendered one per line */
  commands?: string[];
  /** "add" (default) installs packages; "exec" runs a CLI command */
  mode?: "add" | "exec";
};

function buildCommand(pm: PackageManagerId, props: PackageInstallProps): string {
  const mode = props.mode ?? (props.command || props.commands ? "exec" : "add");

  if (mode === "exec") {
    const list = props.commands ?? (props.command ? [props.command] : []);
    return formatExecCommands(pm, list);
  }

  return formatInstallCommand(pm, props.packages ?? "");
}

export function PackageInstall(props: PackageInstallProps) {
  const [pm, setPm] = useSyncedPackageManager();
  const { copiedKey, copy } = useCopyFeedback();

  const output = buildCommand(pm, props);
  const copied = copiedKey === "default";

  return (
    <div className="pk-pkg-install not-prose my-5">
      <div className="pk-pkg-install-bar">
        <div role="tablist" aria-label="Package manager" className="pk-pkg-tabs">
          {PACKAGE_MANAGERS.map((item) => {
            const active = pm === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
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
          {copied ? (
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
