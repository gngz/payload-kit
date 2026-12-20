import type { PayloadHandler, PayloadRequest } from "payload";
import { generatePayloadCookie } from "payload";

import { COOKIE_PENDING_MFA_NAME, TOTP_FIELDS } from "../constants";
import {
  decryptTotpSecret,
  serializeCookie,
  signPendingToken,
  verifyAndConsumeBackupCode,
} from "../lib/crypto";
import { mintPayloadSession } from "../lib/session";
import { verifyTotpCode } from "../lib/totp";
import type { PendingMfaPayload, ResolvedTotpPluginOptions, TotpUserDocument } from "../types";
import {
  clearCookie,
  findUserById,
  getAuthCollectionConfig,
  isSecureRequest,
  isTotpRequiredForUser,
  jsonResponse,
  parseJsonBody,
  readPendingMfaCookie,
  sanitizeUserForResponse,
} from "./helpers";

/**
Creates the `POST /totp/login` endpoint handler for two-step password + TOTP authentication.
When TOTP is enabled (or enforced) for the user, no Payload session cookie is emitted; instead
a short-lived signed `HttpOnly` pending MFA cookie is set and `{ requiresTotp }` or
`{ requiresSetup }` is returned.

@param options - Resolved TOTP plugin options.
@returns PayloadHandler.
*/
export function createLoginHandler(options: ResolvedTotpPluginOptions): PayloadHandler {
  return async (request: PayloadRequest): Promise<Response> => {
    const body = await parseJsonBody(request);
    const email = typeof body?.email === "string" ? body.email.trim() : "";
    const password = typeof body?.password === "string" ? body.password : "";

    if (!email || !password) {
      return jsonResponse(
        { error: "missing_credentials", message: "Email and password are required." },
        400,
      );
    }

    const returnTo = typeof body?.returnTo === "string" ? body.returnTo : undefined;

    let loginResult: { token?: string; user?: { id: string | number } };
    try {
      loginResult = (await request.payload.login({
        collection: options.userCollectionSlug as "users",
        data: { email, password },
        req: request,
      })) as { token?: string; user?: { id: string | number } };
    } catch {
      return jsonResponse(
        { error: "invalid_credentials", message: "Invalid email or password." },
        401,
      );
    }

    if (!loginResult?.user?.id) {
      return jsonResponse(
        { error: "invalid_credentials", message: "Invalid email or password." },
        401,
      );
    }

    const user = await findUserById(request, options.userCollectionSlug, loginResult.user.id);
    if (!user) {
      return jsonResponse(
        { error: "invalid_credentials", message: "Invalid email or password." },
        401,
      );
    }

    const isTotpEnabled = user.totpEnabled === true && Boolean(user.totpSecret);
    const isRequired = isTotpRequiredForUser(options, user, request);
    const secure = isSecureRequest(request);

    if (isTotpEnabled || isRequired) {
      const purpose: "login" | "setup" = isTotpEnabled ? "login" : "setup";
      const pendingPayload: PendingMfaPayload = {
        userId: String(user.id),
        collection: options.userCollectionSlug,
        purpose,
        exp: Math.floor(Date.now() / 1000) + options.pendingTokenTtlSeconds,
        attempts: 0,
        ...(returnTo && { returnTo }),
      };

      const signedToken = signPendingToken(
        pendingPayload,
        request.payload.secret,
        options.tokenSigningSecret,
      );

      const headers = new Headers();
      headers.append(
        "Set-Cookie",
        serializeCookie(COOKIE_PENDING_MFA_NAME, signedToken, {
          maxAge: options.pendingTokenTtlSeconds,
          httpOnly: true,
          sameSite: "Lax",
          secure,
          path: "/",
        }),
      );

      return jsonResponse(
        {
          requiresTotp: purpose === "login",
          requiresSetup: purpose === "setup",
        },
        200,
        headers,
      );
    }

    // TOTP is neither enabled nor enforced — issue the standard Payload auth cookie.
    const collectionConfig = getAuthCollectionConfig(request, options.userCollectionSlug);
    const collectionAuthConfig =
      collectionConfig && typeof collectionConfig.auth === "object" ? collectionConfig.auth : {};

    const headers = new Headers();
    if (loginResult.token) {
      const authCookie = generatePayloadCookie({
        collectionAuthConfig: collectionAuthConfig as unknown as Parameters<
          typeof generatePayloadCookie
        >[0]["collectionAuthConfig"],
        cookiePrefix: request.payload.config.cookiePrefix || "payload",
        token: loginResult.token,
      });
      headers.append("Set-Cookie", authCookie);
    }

    return jsonResponse(
      {
        requiresTotp: false,
        requiresSetup: false,
        user: sanitizeUserForResponse(user),
      },
      200,
      headers,
    );
  };
}

/**
Creates the `POST /totp/verify` endpoint handler.
Verifies a 6/8-digit TOTP code or single-use backup code against the pending MFA challenge,
enforces anti-replay and attempt limits, and mints a native Payload session cookie on success.

@param options - Resolved TOTP plugin options.
@returns PayloadHandler.
*/
export function createVerifyLoginHandler(options: ResolvedTotpPluginOptions): PayloadHandler {
  return async (request: PayloadRequest): Promise<Response> => {
    const secure = isSecureRequest(request);
    const pendingMfa = readPendingMfaCookie(request, options);

    if (!pendingMfa || pendingMfa.purpose !== "login") {
      return jsonResponse(
        {
          error: "totp_challenge_expired",
          message: "MFA challenge expired or missing. Please sign in again.",
        },
        401,
      );
    }

    if (pendingMfa.attempts >= options.maxPendingAttempts) {
      const headers = new Headers();
      clearCookie(headers, COOKIE_PENDING_MFA_NAME, secure);
      return jsonResponse(
        {
          error: "totp_max_attempts",
          message: "Too many failed verification attempts. Please sign in again.",
        },
        429,
        headers,
      );
    }

    const body = await parseJsonBody(request);
    const code = typeof body?.code === "string" ? body.code : "";
    if (!code.trim()) {
      return jsonResponse({ error: "totp_missing_code", message: "TOTP code is required." }, 400);
    }

    const user = await findUserById(request, options.userCollectionSlug, pendingMfa.userId);
    if (!user || user.totpEnabled !== true || !user.totpSecret) {
      const headers = new Headers();
      clearCookie(headers, COOKIE_PENDING_MFA_NAME, secure);
      return jsonResponse(
        {
          error: "totp_not_enabled",
          message: "TOTP is not enabled for this account.",
        },
        400,
        headers,
      );
    }

    let decryptedSecret: string;
    try {
      decryptedSecret = decryptTotpSecret(
        user.totpSecret,
        request.payload.secret,
        options.encryptionSecret,
      );
    } catch {
      return jsonResponse(
        { error: "totp_secret_corrupted", message: "Unable to decrypt stored TOTP secret." },
        500,
      );
    }

    const totpResult = verifyTotpCode(decryptedSecret, code, {
      period: options.period,
      digits: options.digits,
      algorithm: options.algorithm,
      window: options.window,
      lastUsedCounter: user.totpLastUsedCounter,
    });

    let isBackupCodeUsed = false;
    let remainingBackupCodes = Array.isArray(user.totpBackupCodes)
      ? user.totpBackupCodes.length
      : 0;
    let updateData: Record<string, unknown> | undefined;

    if (totpResult.valid) {
      updateData = {
        [TOTP_FIELDS.lastUsedCounter]: totpResult.counter,
      };
    } else {
      const backupResult = verifyAndConsumeBackupCode(
        code,
        user.totpBackupCodes,
        user.id,
        request.payload.secret,
        options.encryptionSecret,
      );

      if (backupResult.valid) {
        isBackupCodeUsed = true;
        remainingBackupCodes = backupResult.remainingHashes.length;
        updateData = {
          [TOTP_FIELDS.backupCodes]: backupResult.remainingHashes,
        };
      }
    }

    if (!updateData) {
      const nextAttempts = pendingMfa.attempts + 1;
      const headers = new Headers();

      if (nextAttempts >= options.maxPendingAttempts) {
        clearCookie(headers, COOKIE_PENDING_MFA_NAME, secure);
        return jsonResponse(
          {
            error: "totp_max_attempts",
            message: "Too many failed verification attempts. Please sign in again.",
          },
          429,
          headers,
        );
      }

      const remainingTtl = Math.max(1, pendingMfa.exp - Math.floor(Date.now() / 1000));
      const updatedToken = signPendingToken(
        { ...pendingMfa, attempts: nextAttempts },
        request.payload.secret,
        options.tokenSigningSecret,
      );
      headers.append(
        "Set-Cookie",
        serializeCookie(COOKIE_PENDING_MFA_NAME, updatedToken, {
          maxAge: remainingTtl,
          httpOnly: true,
          sameSite: "Lax",
          secure,
          path: "/",
        }),
      );

      return jsonResponse(
        {
          error: "totp_invalid_code",
          message: "Invalid verification code.",
          remainingAttempts: options.maxPendingAttempts - nextAttempts,
        },
        401,
        headers,
      );
    }

    const updatedUser = (await request.payload.update({
      collection: options.userCollectionSlug as "users",
      id: user.id,
      overrideAccess: true,
      data: updateData,
      req: request,
    })) as unknown as TotpUserDocument;

    const session = await mintPayloadSession({
      request,
      userCollectionSlug: options.userCollectionSlug,
      initialUser: updatedUser,
    });

    const headers = new Headers();
    clearCookie(headers, COOKIE_PENDING_MFA_NAME, secure);
    headers.append("Set-Cookie", session.authCookie);

    return jsonResponse(
      {
        verified: true,
        usedBackupCode: isBackupCodeUsed,
        remainingBackupCodes,
        ...(pendingMfa.returnTo && { returnTo: pendingMfa.returnTo }),
        user: sanitizeUserForResponse(session.user),
      },
      200,
      headers,
    );
  };
}
