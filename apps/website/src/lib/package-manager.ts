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

function isValidPm(value: string | null): value is PackageManagerId {
  return value === "pnpm" || value === "npm" || value === "yarn" || value === "bun";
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
  return commands.map((cmd) => `${exec} ${cmd}`.trim()).join("\n");
}

export function useSyncedPackageManager(): [PackageManagerId, (pm: PackageManagerId) => void] {
  const [pm, setPmState] = useState<PackageManagerId>("pnpm");

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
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

    window.addEventListener(SYNC_EVENT, onSync);
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener(SYNC_EVENT, onSync);
      window.removeEventListener("storage", onStorage);
    };
  }, []);

  const setPm = useCallback((next: PackageManagerId) => {
    setPmState(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // ignore storage access errors
    }
    window.dispatchEvent(new CustomEvent<PackageManagerId>(SYNC_EVENT, { detail: next }));
  }, []);

  return [pm, setPm];
}

export function useCopyFeedback<T extends string = "default">(delayMs = 1800) {
  const [copiedKey, setCopiedKey] = useState<T | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  const copy = useCallback(
    async (text: string, key: T = "default" as T) => {
      try {
        await navigator.clipboard.writeText(text);
        if (timerRef.current) clearTimeout(timerRef.current);
        setCopiedKey(key);
        timerRef.current = setTimeout(() => {
          setCopiedKey(null);
          timerRef.current = null;
        }, delayMs);
      } catch {
        // Clipboard API unavailable or permission denied
      }
    },
    [delayMs],
  );

  return { copiedKey, copy };
}
