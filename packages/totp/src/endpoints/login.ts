import type { PayloadHandler, PayloadRequest } from "payload";
import { generatePayloadCookie } from "payload";

import { COOKIE_PENDING_MFA_NAME, HTTP_STATUS, MS_PER_SECOND, TOTP_FIELDS } from "../constants";
import {
  decryptTotpSecret,
  generateChallengeNonce,
  isConstantTimeEqual,
  isSafeReturnToUrl,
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
  resolveTotpCookieName,
  sanitizeUserForResponse,
} from "./helpers";

function stripSessionById(
  sessions: TotpUserDocument["sessions"],
  sid: string | undefined,
): Array<{ id?: string; [key: string]: unknown }> | undefined {
  return sid && Array.isArray(sessions)
    ? sessions.filter((session) => session?.id !== sid)
    : undefined;
}

/**
Creates the `POST /totp/login` endpoint handler for two-step password + TOTP authentication.
When TOTP is enabled (or enforced) for the user, no Payload session cookie is emitted; instead
a short-lived signed `HttpOnly` pending MFA cookie bound to a server-side challenge nonce is set
and `{ requiresTotp }` or `{ requiresSetup }` is returned.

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
        HTTP_STATUS.BAD_REQUEST,
      );
    }

    const safeReturnTo = isSafeReturnToUrl(body?.returnTo) ? body.returnTo : undefined;

    // Suppress premature audit-log login entries until we know whether TOTP is required.
    const loginRequest = {
      ...request,
      context: {
        ...request.context,
        skipAudit: true,
      },
    } as PayloadRequest;

    let loginResult: { token?: string; sid?: string; user?: { id: string | number } };
    try {
      loginResult = (await request.payload.login({
        collection: options.userCollectionSlug as "users",
        data: { email, password },
        req: loginRequest,
      })) as { token?: string; sid?: string; user?: { id: string | number } };
    } catch {
      return jsonResponse(
        { error: "invalid_credentials", message: "Invalid email or password." },
        HTTP_STATUS.UNAUTHORIZED,
      );
    }

    if (!loginResult?.user?.id) {
      return jsonResponse(
        { error: "invalid_credentials", message: "Invalid email or password." },
        HTTP_STATUS.UNAUTHORIZED,
      );
    }

    const user = await findUserById(request, options.userCollectionSlug, loginResult.user.id);
    if (!user) {
      return jsonResponse(
        { error: "invalid_credentials", message: "Invalid email or password." },
        HTTP_STATUS.UNAUTHORIZED,
      );
    }

    const isTotpEnabled = user.totpEnabled === true && Boolean(user.totpSecret);
    const isRequired = isTotpRequiredForUser(options, user, request);
    const isSecure = isSecureRequest(request);

    if (isTotpEnabled || isRequired) {
      const purpose: "login" | "setup" = isTotpEnabled ? "login" : "setup";
      const nonce = generateChallengeNonce();
      const cleanedSessions = stripSessionById(user.sessions, loginResult.sid);

      await request.payload.update({
        collection: options.userCollectionSlug as "users",
        id: user.id,
        overrideAccess: true,
        data: {
          [TOTP_FIELDS.challengeNonce]: nonce,
          [TOTP_FIELDS.failedAttempts]: 0,
          ...(cleanedSessions && { sessions: cleanedSessions }),
        } as Record<string, unknown>,
        req: loginRequest,
      });

      const pendingPayload: PendingMfaPayload = {
        userId: String(user.id),
        collection: options.userCollectionSlug,
        purpose,
        nonce,
        exp: Math.floor(Date.now() / MS_PER_SECOND) + options.pendingTokenTtlSeconds,
        ...(safeReturnTo && { returnTo: safeReturnTo }),
      };

      const signedToken = signPendingToken(
        pendingPayload,
        request.payload.secret,
        options.tokenSigningSecret,
      );

      const headers = new Headers();
      headers.append(
        "Set-Cookie",
        serializeCookie(resolveTotpCookieName(COOKIE_PENDING_MFA_NAME, isSecure), signedToken, {
          maxAge: options.pendingTokenTtlSeconds,
          httpOnly: true,
          sameSite: "Lax",
          secure: isSecure,
          path: "/",
        }),
      );

      return jsonResponse(
        {
          requiresTotp: purpose === "login",
          requiresSetup: purpose === "setup",
        },
        HTTP_STATUS.OK,
        headers,
      );
    }

    // TOTP is neither enabled nor enforced — issue the standard Payload auth cookie
    // and run afterLogin hooks with the original (non-skipped) request context.
    const collectionConfig = getAuthCollectionConfig(request, options.userCollectionSlug);
    const collectionAuthConfig =
      collectionConfig && typeof collectionConfig.auth === "object" ? collectionConfig.auth : {};

    if (loginResult.token && collectionConfig?.hooks?.afterLogin?.length) {
      for (const hook of collectionConfig.hooks.afterLogin) {
        await hook({
          collection: collectionConfig as never,
          context: request.context,
          req: request,
          token: loginResult.token,
          user: user as never,
        });
      }
    }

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
      HTTP_STATUS.OK,
      headers,
    );
  };
}

/**
Creates the `POST /totp/verify` endpoint handler.
Verifies a 6/8-digit TOTP code or single-use backup code against the server-bound MFA challenge,
enforces server-side attempt limits and atomic nonce consumption, and mints a native Payload
session cookie on success.

@param options - Resolved TOTP plugin options.
@returns PayloadHandler.
*/
export function createVerifyLoginHandler(options: ResolvedTotpPluginOptions): PayloadHandler {
  return async (request: PayloadRequest): Promise<Response> => {
    const isSecure = isSecureRequest(request);
    const pendingMfa = readPendingMfaCookie(request, options);

    if (!pendingMfa || pendingMfa.purpose !== "login" || !pendingMfa.nonce) {
      return jsonResponse(
        {
          error: "totp_challenge_expired",
          message: "MFA challenge expired or missing. Please sign in again.",
        },
        HTTP_STATUS.UNAUTHORIZED,
      );
    }

    const body = await parseJsonBody(request);
    const code = typeof body?.code === "string" ? body.code : "";
    if (!code.trim()) {
      return jsonResponse(
        { error: "totp_missing_code", message: "TOTP code is required." },
        HTTP_STATUS.BAD_REQUEST,
      );
    }

    const user = await findUserById(request, options.userCollectionSlug, pendingMfa.userId);
    if (!user || user.totpEnabled !== true || !user.totpSecret) {
      const headers = new Headers();
      clearCookie(headers, COOKIE_PENDING_MFA_NAME, isSecure);
      return jsonResponse(
        {
          error: "totp_not_enabled",
          message: "TOTP is not enabled for this account.",
        },
        HTTP_STATUS.BAD_REQUEST,
        headers,
      );
    }

    // Bind cookie to active server-side challenge nonce so replayed/revoked cookies cannot be reused.
    if (
      typeof user.totpChallengeNonce !== "string" ||
      !isConstantTimeEqual(pendingMfa.nonce, user.totpChallengeNonce)
    ) {
      const headers = new Headers();
      clearCookie(headers, COOKIE_PENDING_MFA_NAME, isSecure);
      return jsonResponse(
        {
          error: "totp_challenge_expired",
          message: "MFA challenge expired or already consumed. Please sign in again.",
        },
        HTTP_STATUS.UNAUTHORIZED,
        headers,
      );
    }

    const currentAttempts =
      typeof user.totpFailedAttempts === "number" && user.totpFailedAttempts > 0
        ? user.totpFailedAttempts
        : 0;

    if (currentAttempts >= options.maxPendingAttempts) {
      await request.payload.update({
        collection: options.userCollectionSlug as "users",
        id: user.id,
        overrideAccess: true,
        data: { [TOTP_FIELDS.challengeNonce]: null } as Record<string, unknown>,
        req: request,
      });
      const headers = new Headers();
      clearCookie(headers, COOKIE_PENDING_MFA_NAME, isSecure);
      return jsonResponse(
        {
          error: "totp_max_attempts",
          message: "Too many failed verification attempts. Please sign in again.",
        },
        HTTP_STATUS.TOO_MANY_REQUESTS,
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
        HTTP_STATUS.INTERNAL_SERVER_ERROR,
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
        [TOTP_FIELDS.challengeNonce]: null,
        [TOTP_FIELDS.failedAttempts]: 0,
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
          [TOTP_FIELDS.challengeNonce]: null,
          [TOTP_FIELDS.failedAttempts]: 0,
        };
      }
    }

    if (!updateData) {
      const nextAttempts = currentAttempts + 1;
      const isExhausted = nextAttempts >= options.maxPendingAttempts;

      await request.payload.update({
        collection: options.userCollectionSlug as "users",
        id: user.id,
        overrideAccess: true,
        data: {
          [TOTP_FIELDS.failedAttempts]: nextAttempts,
          ...(isExhausted && { [TOTP_FIELDS.challengeNonce]: null }),
        } as Record<string, unknown>,
        req: request,
      });

      const headers = new Headers();
      if (isExhausted) {
        clearCookie(headers, COOKIE_PENDING_MFA_NAME, isSecure);
        return jsonResponse(
          {
            error: "totp_max_attempts",
            message: "Too many failed verification attempts. Please sign in again.",
          },
          HTTP_STATUS.TOO_MANY_REQUESTS,
          headers,
        );
      }

      return jsonResponse(
        {
          error: "totp_invalid_code",
          message: "Invalid verification code.",
          remainingAttempts: options.maxPendingAttempts - nextAttempts,
        },
        HTTP_STATUS.UNAUTHORIZED,
        headers,
      );
    }

    // Conditionally consume the active challenge nonce to prevent concurrent replay races.
    const updateResult = (await request.payload.update({
      collection: options.userCollectionSlug as "users",
      where: {
        and: [
          { id: { equals: user.id } },
          { [TOTP_FIELDS.challengeNonce]: { equals: pendingMfa.nonce } },
        ],
      },
      overrideAccess: true,
      data: updateData,
      req: request,
    })) as unknown as { docs?: TotpUserDocument[] };

    const updatedUser = updateResult?.docs?.[0];
    if (!updatedUser) {
      const headers = new Headers();
      clearCookie(headers, COOKIE_PENDING_MFA_NAME, isSecure);
      return jsonResponse(
        {
          error: "totp_challenge_expired",
          message: "MFA challenge expired or already consumed. Please sign in again.",
        },
        HTTP_STATUS.UNAUTHORIZED,
        headers,
      );
    }

    const session = await mintPayloadSession({
      request,
      userCollectionSlug: options.userCollectionSlug,
      initialUser: updatedUser,
    });

    const safeReturnTo = isSafeReturnToUrl(pendingMfa.returnTo) ? pendingMfa.returnTo : undefined;
    const headers = new Headers();
    clearCookie(headers, COOKIE_PENDING_MFA_NAME, isSecure);
    headers.append("Set-Cookie", session.authCookie);

    return jsonResponse(
      {
        verified: true,
        usedBackupCode: isBackupCodeUsed,
        remainingBackupCodes,
        ...(safeReturnTo && { returnTo: safeReturnTo }),
        user: sanitizeUserForResponse(session.user),
      },
      HTTP_STATUS.OK,
      headers,
    );
  };
}
