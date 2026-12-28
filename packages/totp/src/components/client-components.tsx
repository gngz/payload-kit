"use client";

import { Banner, Button, useTranslation } from "@payloadcms/ui";
import { type FormEvent, type ReactElement, useEffect, useState } from "react";

import styles from "./styles.module.css";

interface SetupData {
  secret: string;
  otpauthUrl: string;
}

interface StatusData {
  enabled: boolean;
  remainingBackupCodes: number;
  required: boolean;
}

async function postJson<T>(
  url: string,
  body?: Record<string, unknown>,
): Promise<{ ok: boolean; data: T }> {
  const response = await fetch(url, {
    method: "POST",
    credentials: "include",
    ...(body && {
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  });
  return { ok: response.ok, data: (await response.json()) as T };
}

/**
Props for {@link TotpChallengeForm}.
*/
export interface TotpChallengeFormProperties {
  mode: "verify" | "setup";
  apiBase?: string;
  adminRoute?: string;
}

/**
Client form rendered inside Payload Admin custom views (`/admin/totp-verify` and `/admin/totp-setup`).
*/
export function TotpChallengeForm(properties: TotpChallengeFormProperties): ReactElement {
  const { mode, apiBase = "/api/totp", adminRoute = "/admin" } = properties;
  const { i18n } = useTranslation();
  const isPt = i18n.language?.toLowerCase().startsWith("pt");

  const [code, setCode] = useState("");
  const [setup, setSetup] = useState<SetupData | null>(null);
  const [backupCodes, setBackupCodes] = useState<string[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    if (mode !== "setup") return;
    let isCancelled = false;

    void postJson<SetupData & { message?: string }>(`${apiBase}/setup`)
      .then(({ data }) => {
        if (isCancelled) return;
        if (data.secret) {
          setSetup(data);
        } else {
          setError(data.message ?? "Failed to initialize TOTP setup.");
        }
      })
      .catch(() => {
        if (!isCancelled) setError("Failed to initialize TOTP setup.");
      });

    return () => {
      isCancelled = true;
    };
  }, [apiBase, mode]);

  async function handleSubmit(event: FormEvent): Promise<void> {
    event.preventDefault();
    setError(null);
    setIsLoading(true);

    try {
      const endpoint = mode === "setup" ? `${apiBase}/verify-setup` : `${apiBase}/verify`;
      const { ok, data } = await postJson<{ message?: string; backupCodes?: string[] }>(endpoint, {
        code,
      });

      if (!ok) {
        setError(data.message ?? (isPt ? "Código inválido." : "Invalid verification code."));
        return;
      }

      if (mode === "setup" && Array.isArray(data.backupCodes) && data.backupCodes.length > 0) {
        setBackupCodes(data.backupCodes);
        return;
      }

      globalThis.location.assign(adminRoute);
    } catch {
      setError(isPt ? "Erro de ligação ao servidor." : "Network error.");
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <main className={styles.page}>
      <div className={styles.card}>
        <h1 className={styles.title}>
          {mode === "setup"
            ? isPt
              ? "Configurar autenticação de dois fatores"
              : "Set up two-factor authentication"
            : isPt
              ? "Verificação de dois fatores"
              : "Two-factor verification"}
        </h1>

        {error && <Banner type="error">{error}</Banner>}

        {backupCodes ? (
          <>
            <p className={styles.description}>
              {isPt
                ? "Guarde estes códigos de recuperação num local seguro. Só são mostrados uma vez."
                : "Save these recovery codes in a safe place. They are only shown once."}
            </p>
            <ul className={styles.backupGrid}>
              {backupCodes.map((item) => (
                <li key={item} className={styles.backupItem}>
                  {item}
                </li>
              ))}
            </ul>
            <Button onClick={() => globalThis.location.assign(adminRoute)}>
              {isPt ? "Continuar para o Admin" : "Continue to Admin"}
            </Button>
          </>
        ) : (
          <form onSubmit={(event) => void handleSubmit(event)} className={styles.actions}>
            {mode === "setup" && setup && (
              <>
                <p className={styles.description}>
                  {isPt
                    ? "Adicione esta chave à sua app autenticadora e introduza o código de 6 dígitos:"
                    : "Add this key to your authenticator app and enter the 6-digit code:"}
                </p>
                {/* shortcut: displays manual secret + otpauth URI instead of bundling a QR library; add SVG QR rendering later if needed */}
                <pre className={styles.codeBlock}>{setup.secret}</pre>
                <pre className={styles.codeBlock}>{setup.otpauthUrl}</pre>
              </>
            )}

            {mode === "verify" && (
              <p className={styles.description}>
                {isPt
                  ? "Introduza o código da sua app autenticadora ou um código de recuperação."
                  : "Enter the code from your authenticator app or a recovery code."}
              </p>
            )}

            <input
              aria-label={isPt ? "Código TOTP" : "TOTP code"}
              autoComplete="one-time-code"
              className={styles.input}
              inputMode="text"
              onChange={(event) => setCode(event.target.value)}
              placeholder="123456"
              required
              value={code}
            />

            <Button disabled={isLoading} type="submit">
              {isLoading
                ? isPt
                  ? "A verificar..."
                  : "Verifying..."
                : isPt
                  ? "Verificar"
                  : "Verify"}
            </Button>
          </form>
        )}
      </div>
    </main>
  );
}

/**
Props for {@link TotpAccountField}.
*/
export interface TotpAccountFieldProperties {
  apiBase?: string;
}

/**
Admin UI field injected into the auth collection account view to manage TOTP enrollment,
backup codes, and disabling directly inside Payload Admin.
*/
export function TotpAccountField(properties: TotpAccountFieldProperties): ReactElement {
  const { apiBase = "/api/totp" } = properties;
  const { i18n } = useTranslation();
  const isPt = i18n.language?.toLowerCase().startsWith("pt");

  const [status, setStatus] = useState<StatusData | null>(null);
  const [setup, setSetup] = useState<SetupData | null>(null);
  const [backupCodes, setBackupCodes] = useState<string[] | null>(null);
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isBusy, setIsBusy] = useState(false);

  async function refreshStatus(): Promise<void> {
    const response = await fetch(`${apiBase}/status`, { credentials: "include" });
    if (response.ok) {
      setStatus((await response.json()) as StatusData);
    }
  }

  useEffect(() => {
    void refreshStatus();
  }, [apiBase]);

  async function startSetup(): Promise<void> {
    setError(null);
    setIsBusy(true);
    try {
      const { ok, data } = await postJson<SetupData & { message?: string }>(`${apiBase}/setup`);
      if (!ok) {
        setError(data.message ?? "Setup failed.");
        return;
      }
      setSetup(data);
    } finally {
      setIsBusy(false);
    }
  }

  async function submitAction(path: "verify-setup" | "disable" | "backup-codes"): Promise<void> {
    setError(null);
    setIsBusy(true);
    try {
      const { ok, data } = await postJson<{ message?: string; backupCodes?: string[] }>(
        `${apiBase}/${path}`,
        { code },
      );
      if (!ok) {
        setError(data.message ?? "Action failed.");
        return;
      }
      setCode("");
      setSetup(null);
      setBackupCodes(data.backupCodes ?? null);
      await refreshStatus();
    } finally {
      setIsBusy(false);
    }
  }

  return (
    <section className={styles.accountBox}>
      <h3 className={styles.title}>
        {isPt ? "Autenticação de Dois Fatores (TOTP)" : "Two-Factor Authentication (TOTP)"}
      </h3>
      {error && <Banner type="error">{error}</Banner>}

      {backupCodes && (
        <>
          <Banner type="success">
            {isPt
              ? "Guarde estes códigos de recuperação (mostrados uma única vez):"
              : "Save these recovery codes (shown once):"}
          </Banner>
          <ul className={styles.backupGrid}>
            {backupCodes.map((item) => (
              <li key={item} className={styles.backupItem}>
                {item}
              </li>
            ))}
          </ul>
        </>
      )}

      {status && !status.enabled && !setup && (
        <div className={styles.actions}>
          <Button disabled={isBusy} onClick={() => void startSetup()} size="small">
            {isPt ? "Ativar TOTP" : "Enable TOTP"}
          </Button>
        </div>
      )}

      {setup && (
        <>
          <pre className={styles.codeBlock}>{setup.secret}</pre>
          <pre className={styles.codeBlock}>{setup.otpauthUrl}</pre>
          <input
            aria-label={isPt ? "Código de confirmação" : "Confirmation code"}
            className={styles.input}
            onChange={(event) => setCode(event.target.value)}
            placeholder="123456"
            value={code}
          />
          <div className={styles.actions}>
            <Button
              disabled={isBusy}
              onClick={() => void submitAction("verify-setup")}
              size="small"
            >
              {isPt ? "Confirmar ativação" : "Confirm setup"}
            </Button>
          </div>
        </>
      )}

      {status?.enabled && (
        <>
          <p className={styles.description}>
            {isPt
              ? `Ativo · ${status.remainingBackupCodes} códigos de recuperação restantes.`
              : `Enabled · ${status.remainingBackupCodes} recovery codes remaining.`}
          </p>
          <input
            aria-label={isPt ? "Código TOTP" : "TOTP code"}
            className={styles.input}
            onChange={(event) => setCode(event.target.value)}
            placeholder="123456"
            value={code}
          />
          <div className={styles.actions}>
            <Button
              buttonStyle="secondary"
              disabled={isBusy}
              onClick={() => void submitAction("backup-codes")}
              size="small"
            >
              {isPt ? "Regenerar códigos" : "Regenerate backup codes"}
            </Button>
            {!status.required && (
              <Button
                buttonStyle="secondary"
                disabled={isBusy}
                onClick={() => void submitAction("disable")}
                size="small"
              >
                {isPt ? "Desativar TOTP" : "Disable TOTP"}
              </Button>
            )}
          </div>
        </>
      )}
    </section>
  );
}
