"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export type PackageManagerId = "pnpm" | "npm" | "yarn" | "bun";

export const PACKAGE_MANAGERS: readonly {
  id: PackageManagerId;
  label: string;
  install: string;
  exec: string;
}[] = [
  { id: "pnpm", label: "pnpm", install: "pnpm add", exec: "pnpm" },
  { id: "npm", label: "npm", install: "npm install", exec: "npx" },
  { id: "yarn", label: "yarn", install: "yarn add", exec: "yarn" },
  { id: "bun", label: "bun", install: "bun add", exec: "bunx" },
];

const STORAGE_KEY = "payload-kit:pkg-manager";
const SYNC_EVENT = "payload-kit:pkg-manager-change";

const VALID_MANAGERS = new Set<string>(["pnpm", "npm", "yarn", "bun"]);

function isValidPm(value: string | null): value is PackageManagerId {
  return value !== null && VALID_MANAGERS.has(value);
}

export function getPackageManager(id: PackageManagerId) {
  return PACKAGE_MANAGERS.find((item) => item.id === id) ?? PACKAGE_MANAGERS[0];
}

export function formatInstallCommand(pm: PackageManagerId, packages: string): string {
  const { install } = getPackageManager(pm);
  return `${install} ${packages}`.trim();
}

export function formatExecCommands(pm: PackageManagerId, commands: readonly string[]): string {
  const { exec } = getPackageManager(pm);
  return commands.map((command) => `${exec} ${command}`.trim()).join("\n");
}

export function useSyncedPackageManager(): [PackageManagerId, (pm: PackageManagerId) => void] {
  const [pm, setPmState] = useState<PackageManagerId>("pnpm");

  useEffect(() => {
    try {
      const saved = globalThis.localStorage.getItem(STORAGE_KEY);
      if (isValidPm(saved)) setPmState(saved);
    } catch {
      // ignore storage access errors
    }

    const onSync = (event: Event) => {
      const next = (event as CustomEvent<PackageManagerId>).detail;
      if (isValidPm(next)) setPmState(next);
    };

    const onStorage = (event: StorageEvent) => {
      if (event.key === STORAGE_KEY && isValidPm(event.newValue)) {
        setPmState(event.newValue);
      }
    };

    globalThis.addEventListener(SYNC_EVENT, onSync);
    globalThis.addEventListener("storage", onStorage);
    return () => {
      globalThis.removeEventListener(SYNC_EVENT, onSync);
      globalThis.removeEventListener("storage", onStorage);
    };
  }, []);

  const setPm = useCallback((next: PackageManagerId) => {
    setPmState(next);
    try {
      globalThis.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // ignore storage access errors
    }
    globalThis.dispatchEvent(new CustomEvent<PackageManagerId>(SYNC_EVENT, { detail: next }));
  }, []);

  return [pm, setPm];
}

export function useCopyFeedback<T extends string = "default">(delayMs = 1800) {
  const [copiedKey, setCopiedKey] = useState<T | null>(null);
  const timerReference = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (timerReference.current) clearTimeout(timerReference.current);
    };
  }, []);

  const copy = useCallback(
    async (text: string, key: T = "default" as T) => {
      try {
        await navigator.clipboard.writeText(text);
        if (timerReference.current) clearTimeout(timerReference.current);
        setCopiedKey(key);
        timerReference.current = setTimeout(() => {
          setCopiedKey(null);
          timerReference.current = null;
        }, delayMs);
      } catch {
        // Clipboard API unavailable or permission denied
      }
    },
    [delayMs],
  );

  return { copiedKey, copy };
}
