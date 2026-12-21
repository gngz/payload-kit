import type { PayloadHandler, PayloadRequest } from "payload";

import {
  COOKIE_PENDING_MFA_NAME,
  COOKIE_PENDING_SETUP_NAME,
  HTTP_STATUS,
  MS_PER_SECOND,
  TOTP_FIELDS,
} from "../constants";
import {
  decryptTotpSecret,
  encryptTotpSecret,
  generateBackupCodes,
  hashBackupCode,
  isConstantTimeEqual,
  serializeCookie,
  signPendingToken,
} from "../lib/crypto";
import { mintPayloadSession } from "../lib/session";
import { buildOtpauthUri, generateTotpSecret, verifyTotpCode } from "../lib/totp";
import type {
  PendingMfaPayload,
  PendingSetupPayload,
  ResolvedTotpPluginOptions,
  TotpUserDocument,
} from "../types";
import {
  clearCookie,
  findUserById,
  isSecureRequest,
  jsonResponse,
  parseJsonBody,
  readPendingMfaCookie,
  readPendingSetupCookie,
  resolveTotpCookieName,
  sanitizeUserForResponse,
} from "./helpers";

interface ResolvedSetupActor {
  user: TotpUserDocument;
  pendingMfa: PendingMfaPayload | null;
}

async function resolveSetupActor(
  request: PayloadRequest,
  options: ResolvedTotpPluginOptions,
): Promise<ResolvedSetupActor | Response> {
  const requestUser = request.user as
    { id?: string | number; collection?: string } | null | undefined;

  if (requestUser?.id) {
    if (requestUser.collection && requestUser.collection !== options.userCollectionSlug) {
      return jsonResponse(
        {
          error: "forbidden",
          message: `TOTP is only configured for the '${options.userCollectionSlug}' collection.`,
        },
        HTTP_STATUS.FORBIDDEN,
      );
    }

    const user = await findUserById(request, options.userCollectionSlug, requestUser.id);
    return user
      ? { user, pendingMfa: null }
      : jsonResponse(
          { error: "user_not_found", message: "User account not found." },
          HTTP_STATUS.NOT_FOUND,
        );
  }

  const pendingMfa = readPendingMfaCookie(request, options);
  if (pendingMfa && pendingMfa.purpose === "setup" && pendingMfa.nonce) {
    const user = await findUserById(request, options.userCollectionSlug, pendingMfa.userId);
    return user &&
      typeof user.totpChallengeNonce === "string" &&
      isConstantTimeEqual(pendingMfa.nonce, user.totpChallengeNonce)
      ? { user, pendingMfa }
      : jsonResponse(
          { error: "totp_challenge_expired", message: "MFA setup challenge expired or invalid." },
          HTTP_STATUS.UNAUTHORIZED,
        );
  }

  return jsonResponse(
    { error: "unauthorized", message: "Authentication is required to configure TOTP." },
    HTTP_STATUS.UNAUTHORIZED,
  );
}

/**
Creates the `POST /totp/setup` endpoint handler.
Generates a fresh Base32 TOTP secret and `otpauth://` URI, encrypting the secret inside a
short-lived `HttpOnly` cookie until the user proves possession via `POST /totp/verify-setup`.

@param options - Resolved TOTP plugin options.
@returns PayloadHandler.
*/
export function createSetupHandler(options: ResolvedTotpPluginOptions): PayloadHandler {
  return async (request: PayloadRequest): Promise<Response> => {
    const actor = await resolveSetupActor(request, options);
    if (actor instanceof Response) {
      return actor;
    }

    const { user } = actor;
    if (user.totpEnabled === true) {
      return jsonResponse(
        {
          error: "totp_already_enabled",
          message: "TOTP is already enabled for this account. Disable it first to reconfigure.",
        },
        HTTP_STATUS.CONFLICT,
      );
    }

    const secret = generateTotpSecret();
    const encryptedSecret = encryptTotpSecret(
      secret,
      request.payload.secret,
      options.encryptionSecret,
    );

    const pendingPayload: PendingSetupPayload = {
      userId: String(user.id),
      collection: options.userCollectionSlug,
      encryptedSecret,
      exp: Math.floor(Date.now() / MS_PER_SECOND) + options.setupTokenTtlSeconds,
    };

    const signedCookieValue = signPendingToken(
      pendingPayload,
      request.payload.secret,
      options.tokenSigningSecret,
    );

    const otpauthUrl = buildOtpauthUri({
      secret,
      accountName: user.email,
      issuer: options.issuer,
      algorithm: options.algorithm,
      digits: options.digits,
      period: options.period,
    });

    const isSecure = isSecureRequest(request);
    const headers = new Headers();
    headers.append(
      "Set-Cookie",
      serializeCookie(
        resolveTotpCookieName(COOKIE_PENDING_SETUP_NAME, isSecure),
        signedCookieValue,
        {
          maxAge: options.setupTokenTtlSeconds,
          httpOnly: true,
          sameSite: "Lax",
          secure: isSecure,
          path: "/",
        },
      ),
    );

    return jsonResponse(
      {
        secret,
        otpauthUrl,
        issuer: options.issuer,
        algorithm: options.algorithm,
        digits: options.digits,
        period: options.period,
      },
      HTTP_STATUS.OK,
      headers,
    );
  };
}

/**
Creates the `POST /totp/verify-setup` endpoint handler.
Validates the initial TOTP code against the pending setup secret, persists the encrypted secret
and hashed backup codes, and completes login if enrollment was triggered by `enforce`.

@param options - Resolved TOTP plugin options.
@returns PayloadHandler.
*/
export function createVerifySetupHandler(options: ResolvedTotpPluginOptions): PayloadHandler {
  return async (request: PayloadRequest): Promise<Response> => {
    const actor = await resolveSetupActor(request, options);
    if (actor instanceof Response) {
      return actor;
    }

    const { user, pendingMfa } = actor;
    const body = await parseJsonBody(request);
    const code = typeof body?.code === "string" ? body.code : "";

    if (!code.trim()) {
      return jsonResponse(
        { error: "totp_missing_code", message: "TOTP code is required." },
        HTTP_STATUS.BAD_REQUEST,
      );
    }

    const pendingSetup = readPendingSetupCookie(request, options);
    if (!pendingSetup || pendingSetup.userId !== String(user.id)) {
      return jsonResponse(
        {
          error: "totp_setup_expired",
          message: "TOTP setup session expired or missing. Please restart setup.",
        },
        HTTP_STATUS.BAD_REQUEST,
      );
    }

    let secret: string;
    try {
      secret = decryptTotpSecret(
        pendingSetup.encryptedSecret,
        request.payload.secret,
        options.encryptionSecret,
      );
    } catch {
      return jsonResponse(
        {
          error: "totp_setup_invalid",
          message: "Could not decrypt pending TOTP secret. Please restart setup.",
        },
        HTTP_STATUS.BAD_REQUEST,
      );
    }

    const verification = verifyTotpCode(secret, code, {
      period: options.period,
      digits: options.digits,
      algorithm: options.algorithm,
      window: options.window,
    });

    if (!verification.valid) {
      return jsonResponse(
        { error: "totp_invalid_code", message: "Invalid TOTP verification code." },
        HTTP_STATUS.BAD_REQUEST,
      );
    }

    const backupCodes = generateBackupCodes(options.backupCodeCount);
    const hashedBackupCodes = backupCodes.map((backupCode) =>
      hashBackupCode(backupCode, user.id, request.payload.secret, options.encryptionSecret),
    );

    const updatedUser = (await request.payload.update({
      collection: options.userCollectionSlug as "users",
      id: user.id,
      overrideAccess: true,
      data: {
        [TOTP_FIELDS.enabled]: true,
        [TOTP_FIELDS.secret]: pendingSetup.encryptedSecret,
        [TOTP_FIELDS.backupCodes]: hashedBackupCodes,
        [TOTP_FIELDS.lastUsedCounter]: verification.counter,
        [TOTP_FIELDS.verifiedAt]: new Date().toISOString(),
        [TOTP_FIELDS.challengeNonce]: null,
        [TOTP_FIELDS.failedAttempts]: 0,
      } as Record<string, unknown>,
      req: request,
    })) as unknown as TotpUserDocument;

    const secure = isSecureRequest(request);
    const headers = new Headers();
    clearCookie(headers, COOKIE_PENDING_SETUP_NAME, secure);

    if (pendingMfa?.purpose === "setup") {
      const session = await mintPayloadSession({
        request,
        userCollectionSlug: options.userCollectionSlug,
        initialUser: updatedUser,
      });
      clearCookie(headers, COOKIE_PENDING_MFA_NAME, secure);
      headers.append("Set-Cookie", session.authCookie);

      return jsonResponse(
        {
          enabled: true,
          backupCodes,
          user: sanitizeUserForResponse(session.user),
        },
        HTTP_STATUS.OK,
        headers,
      );
    }

    return jsonResponse(
      {
        enabled: true,
        backupCodes,
      },
      HTTP_STATUS.OK,
      headers,
    );
  };
}
