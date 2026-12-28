import { type PayloadHandler, type PayloadRequest, parseCookies } from "payload";

import {
  COOKIE_PENDING_SETUP_NAME,
  COOKIE_VERIFIED_MFA_NAME,
  HTTP_STATUS,
  MAX_FAILED_ATTEMPTS,
  MS_PER_SECOND,
  SETUP_TOKEN_TTL_SECONDS,
  TOTP_FIELDS,
  VERIFIED_TOKEN_TTL_SECONDS,
} from "./constants";
import {
  decryptTotpSecret,
  encryptTotpSecret,
  generateBackupCodes,
  hashBackupCode,
  isConstantTimeEqual,
  serializeCookie,
  signToken,
  verifyAndConsumeBackupCode,
  verifyToken,
} from "./lib/crypto";
import { buildOtpauthUri, generateTotpSecret, verifyTotpCode } from "./lib/totp";
import type {
  PendingSetupPayload,
  ResolvedTotpPluginOptions,
  TotpUserDocument,
  VerifiedTotpPayload,
} from "./types";

function jsonResponse(body: unknown, status: number = HTTP_STATUS.OK, headers?: Headers): Response {
  const responseHeaders = headers ?? new Headers();
  responseHeaders.set("Cache-Control", "no-store");
  responseHeaders.set("Pragma", "no-cache");
  return Response.json(body, { status, headers: responseHeaders });
}

/**
Returns `true` when cookies should be emitted with the `Secure` attribute.
*/
export function isSecureRequest(request: PayloadRequest): boolean {
  const serverUrl = request.payload.config.serverURL;
  return (
    (typeof serverUrl === "string" && serverUrl.startsWith("https://")) ||
    request.headers?.get("x-forwarded-proto")?.split(",", 1)[0]?.trim() === "https" ||
    process.env.NODE_ENV === "production"
  );
}

/**
Resolves the effective cookie name, adding the `__Host-` prefix on HTTPS requests.
*/
export function resolveTotpCookieName(baseName: string, isSecure: boolean): string {
  return isSecure ? `__Host-${baseName}` : baseName;
}

/**
Appends a `Set-Cookie` header that clears a TOTP cookie immediately.
*/
export function clearCookie(headers: Headers, baseName: string, isSecure: boolean): void {
  headers.append(
    "Set-Cookie",
    serializeCookie(resolveTotpCookieName(baseName, isSecure), "", { maxAge: 0, secure: isSecure }),
  );
}

function readCookie(request: PayloadRequest, baseName: string): string | undefined {
  if (!request.headers) return undefined;
  const cookies = parseCookies(request.headers);
  return cookies.get(resolveTotpCookieName(baseName, isSecureRequest(request)));
}

function getRequestSid(request: PayloadRequest): string | undefined {
  const user = request.user as { _sid?: unknown; sid?: unknown } | null | undefined;
  const sid = typeof user?._sid === "string" ? user._sid : user?.sid;
  return typeof sid === "string" && sid ? sid : undefined;
}

function setVerifiedCookie(
  headers: Headers,
  request: PayloadRequest,
  userId: string | number,
  options: ResolvedTotpPluginOptions,
): void {
  const isSecure = isSecureRequest(request);
  const sid = getRequestSid(request);
  const token = signToken<VerifiedTotpPayload>(
    {
      userId: String(userId),
      collection: options.userCollectionSlug,
      ...(sid && { sid }),
      exp: Math.floor(Date.now() / MS_PER_SECOND) + VERIFIED_TOKEN_TTL_SECONDS,
    },
    request.payload.secret,
  );
  headers.append(
    "Set-Cookie",
    serializeCookie(resolveTotpCookieName(COOKIE_VERIFIED_MFA_NAME, isSecure), token, {
      maxAge: VERIFIED_TOKEN_TTL_SECONDS,
      secure: isSecure,
    }),
  );
}

/**
Evaluates whether TOTP enrollment is required for a given user based on `options.enforce`.
*/
export function isTotpRequiredForUser(
  options: ResolvedTotpPluginOptions,
  user: TotpUserDocument,
  request?: PayloadRequest,
): boolean {
  if (options.skipForOidc && user.authProvider === "oidc") return false;
  return typeof options.enforce === "function"
    ? Boolean(options.enforce(user, request))
    : options.enforce;
}

/**
Checks whether the incoming request carries a valid signed `__totp_verified` cookie
for the given user ID and active session (without querying the database).
*/
export function hasValidTotpCookie(
  request: PayloadRequest,
  userId: string | number,
  collectionSlug: string,
): boolean {
  const verified = verifyToken<VerifiedTotpPayload>(
    readCookie(request, COOKIE_VERIFIED_MFA_NAME),
    request.payload.secret,
  );
  if (
    !verified ||
    verified.collection !== collectionSlug ||
    !isConstantTimeEqual(verified.userId, String(userId))
  ) {
    return false;
  }

  const currentSid = getRequestSid(request);
  return !(currentSid && verified.sid && !isConstantTimeEqual(verified.sid, currentSid));
}

/**
Checks whether the incoming request carries a valid signed `__totp_verified` cookie for the
active user and session (or is exempt via `skipForOidc`).
*/
export function isRequestTotpVerified(
  request: PayloadRequest,
  user: TotpUserDocument,
  options: ResolvedTotpPluginOptions,
): boolean {
  return (
    (options.skipForOidc && user.authProvider === "oidc") ||
    hasValidTotpCookie(request, user.id, options.userCollectionSlug)
  );
}

/**
Loads a user document by ID with `overrideAccess` and `showHiddenFields` enabled.
*/
export async function findUserById(
  request: PayloadRequest,
  collectionSlug: string,
  userId: string | number,
): Promise<TotpUserDocument | null> {
  try {
    const document = await request.payload.findByID({
      collection: collectionSlug as "users",
      id: userId,
      overrideAccess: true,
      showHiddenFields: true,
      req: request,
    });
    return (document as unknown as TotpUserDocument) ?? null;
  } catch {
    return null;
  }
}

async function readSubmittedCode(request: PayloadRequest): Promise<Response | string> {
  try {
    const body = (await request.json?.()) as { code?: unknown } | undefined;
    const code = typeof body?.code === "string" ? body.code.trim() : "";
    if (code) return code;
  } catch {
    // Fall through to missing code error
  }
  return jsonResponse(
    { error: "totp_missing_code", message: "TOTP code is required." },
    HTTP_STATUS.BAD_REQUEST,
  );
}

async function requireUser(
  request: PayloadRequest,
  options: ResolvedTotpPluginOptions,
): Promise<Response | TotpUserDocument> {
  const requestUser = request.user as
    { id?: string | number; collection?: string } | null | undefined;
  if (!requestUser?.id) {
    return jsonResponse(
      { error: "unauthorized", message: "Authentication is required." },
      HTTP_STATUS.UNAUTHORIZED,
    );
  }
  if (requestUser.collection && requestUser.collection !== options.userCollectionSlug) {
    return jsonResponse(
      { error: "forbidden", message: "Collection not enabled for TOTP." },
      HTTP_STATUS.FORBIDDEN,
    );
  }
  const user = await findUserById(request, options.userCollectionSlug, requestUser.id);
  return (
    user ??
    jsonResponse(
      { error: "user_not_found", message: "User account not found." },
      HTTP_STATUS.NOT_FOUND,
    )
  );
}

function decryptUserSecret(user: TotpUserDocument, masterKey: string): Response | string {
  if (user.totpEnabled !== true || !user.totpSecret) {
    return jsonResponse(
      { error: "totp_not_enabled", message: "TOTP is not enabled for this account." },
      HTTP_STATUS.BAD_REQUEST,
    );
  }
  try {
    return decryptTotpSecret(user.totpSecret, masterKey);
  } catch {
    return jsonResponse(
      { error: "totp_secret_corrupted", message: "Unable to decrypt stored TOTP secret." },
      HTTP_STATUS.INTERNAL_SERVER_ERROR,
    );
  }
}

/**
Builds the 6 TOTP endpoint handlers (`status`, `setup`, `verify-setup`, `verify`, `disable`, `backup-codes`).
*/
export function createTotpEndpoints(options: ResolvedTotpPluginOptions): {
  status: PayloadHandler;
  setup: PayloadHandler;
  verifySetup: PayloadHandler;
  verify: PayloadHandler;
  disable: PayloadHandler;
  backupCodes: PayloadHandler;
} {
  const collection = options.userCollectionSlug as "users";

  return {
    status: async (request) => {
      const user = await requireUser(request, options);
      if (user instanceof Response) return user;
      return jsonResponse({
        enabled: user.totpEnabled === true,
        verified: isRequestTotpVerified(request, user, options),
        verifiedAt: user.totpVerifiedAt ?? null,
        remainingBackupCodes: Array.isArray(user.totpBackupCodes) ? user.totpBackupCodes.length : 0,
        required: isTotpRequiredForUser(options, user, request),
      });
    },

    setup: async (request) => {
      const user = await requireUser(request, options);
      if (user instanceof Response) return user;
      if (user.totpEnabled === true) {
        return jsonResponse(
          { error: "totp_already_enabled", message: "TOTP is already enabled." },
          HTTP_STATUS.CONFLICT,
        );
      }

      const secret = generateTotpSecret();
      const isSecure = isSecureRequest(request);
      const token = signToken<PendingSetupPayload>(
        {
          userId: String(user.id),
          collection: options.userCollectionSlug,
          encryptedSecret: encryptTotpSecret(secret, request.payload.secret),
          exp: Math.floor(Date.now() / MS_PER_SECOND) + SETUP_TOKEN_TTL_SECONDS,
        },
        request.payload.secret,
      );

      const headers = new Headers();
      headers.append(
        "Set-Cookie",
        serializeCookie(resolveTotpCookieName(COOKIE_PENDING_SETUP_NAME, isSecure), token, {
          maxAge: SETUP_TOKEN_TTL_SECONDS,
          secure: isSecure,
        }),
      );

      return jsonResponse(
        {
          secret,
          otpauthUrl: buildOtpauthUri({
            secret,
            accountName: user.email,
            issuer: options.issuer,
          }),
        },
        HTTP_STATUS.OK,
        headers,
      );
    },

    verifySetup: async (request) => {
      const user = await requireUser(request, options);
      if (user instanceof Response) return user;
      const code = await readSubmittedCode(request);
      if (code instanceof Response) return code;

      const pending = verifyToken<PendingSetupPayload>(
        readCookie(request, COOKIE_PENDING_SETUP_NAME),
        request.payload.secret,
      );
      if (!pending || pending.userId !== String(user.id)) {
        return jsonResponse(
          { error: "totp_setup_expired", message: "TOTP setup session expired." },
          HTTP_STATUS.BAD_REQUEST,
        );
      }

      let secret: string;
      try {
        secret = decryptTotpSecret(pending.encryptedSecret, request.payload.secret);
      } catch {
        return jsonResponse(
          { error: "totp_setup_invalid", message: "Invalid pending TOTP secret." },
          HTTP_STATUS.BAD_REQUEST,
        );
      }

      const verification = verifyTotpCode(secret, code);
      if (!verification.valid) {
        return jsonResponse(
          { error: "totp_invalid_code", message: "Invalid TOTP verification code." },
          HTTP_STATUS.BAD_REQUEST,
        );
      }

      const backupCodes = generateBackupCodes(options.backupCodeCount);
      await request.payload.update({
        collection,
        id: user.id,
        overrideAccess: true,
        data: {
          [TOTP_FIELDS.enabled]: true,
          [TOTP_FIELDS.secret]: pending.encryptedSecret,
          [TOTP_FIELDS.backupCodes]: backupCodes.map((item) =>
            hashBackupCode(item, user.id, request.payload.secret),
          ),
          [TOTP_FIELDS.lastUsedCounter]: verification.counter,
          [TOTP_FIELDS.verifiedAt]: new Date().toISOString(),
          [TOTP_FIELDS.failedAttempts]: 0,
        } as Record<string, unknown>,
        req: request,
      });

      const headers = new Headers();
      clearCookie(headers, COOKIE_PENDING_SETUP_NAME, isSecureRequest(request));
      setVerifiedCookie(headers, request, user.id, options);
      return jsonResponse({ enabled: true, backupCodes }, HTTP_STATUS.OK, headers);
    },

    verify: async (request) => {
      const user = await requireUser(request, options);
      if (user instanceof Response) return user;
      const code = await readSubmittedCode(request);
      if (code instanceof Response) return code;
      const secret = decryptUserSecret(user, request.payload.secret);
      if (secret instanceof Response) return secret;

      const currentAttempts =
        typeof user.totpFailedAttempts === "number" && user.totpFailedAttempts > 0
          ? user.totpFailedAttempts
          : 0;
      if (currentAttempts >= MAX_FAILED_ATTEMPTS) {
        return jsonResponse(
          { error: "totp_max_attempts", message: "Too many failed verification attempts." },
          HTTP_STATUS.TOO_MANY_REQUESTS,
        );
      }

      const totpResult = verifyTotpCode(secret, code, {
        lastUsedCounter: user.totpLastUsedCounter,
      });
      const backupResult = totpResult.valid
        ? { valid: false as const }
        : verifyAndConsumeBackupCode(code, user.totpBackupCodes, user.id, request.payload.secret);

      if (!totpResult.valid && !backupResult.valid) {
        const nextAttempts = currentAttempts + 1;
        await request.payload.update({
          collection,
          id: user.id,
          overrideAccess: true,
          data: { [TOTP_FIELDS.failedAttempts]: nextAttempts } as Record<string, unknown>,
          req: request,
        });
        const isExhausted = nextAttempts >= MAX_FAILED_ATTEMPTS;
        return jsonResponse(
          isExhausted
            ? { error: "totp_max_attempts", message: "Too many failed verification attempts." }
            : {
                error: "totp_invalid_code",
                message: "Invalid verification code.",
                remainingAttempts: MAX_FAILED_ATTEMPTS - nextAttempts,
              },
          isExhausted ? HTTP_STATUS.TOO_MANY_REQUESTS : HTTP_STATUS.UNAUTHORIZED,
        );
      }

      const remainingBackupCodes = backupResult.valid
        ? backupResult.remainingHashes.length
        : Array.isArray(user.totpBackupCodes)
          ? user.totpBackupCodes.length
          : 0;

      const counterCondition =
        typeof user.totpLastUsedCounter === "number"
          ? { [TOTP_FIELDS.lastUsedCounter]: { equals: user.totpLastUsedCounter } }
          : { [TOTP_FIELDS.lastUsedCounter]: { exists: false } };

      const updateResult = (await request.payload.update({
        collection,
        where: {
          and: [{ id: { equals: user.id } }, ...(totpResult.valid ? [counterCondition] : [])],
        },
        overrideAccess: true,
        data: {
          [TOTP_FIELDS.failedAttempts]: 0,
          ...(totpResult.valid
            ? { [TOTP_FIELDS.lastUsedCounter]: totpResult.counter }
            : {
                [TOTP_FIELDS.backupCodes]: backupResult.valid ? backupResult.remainingHashes : [],
              }),
        } as Record<string, unknown>,
        req: request,
      })) as unknown as { docs?: unknown[] };

      if (Array.isArray(updateResult?.docs) && updateResult.docs.length === 0) {
        return jsonResponse(
          { error: "totp_invalid_code", message: "Code already used. Please try the next code." },
          HTTP_STATUS.UNAUTHORIZED,
        );
      }

      const headers = new Headers();
      setVerifiedCookie(headers, request, user.id, options);
      return jsonResponse(
        { verified: true, usedBackupCode: backupResult.valid, remainingBackupCodes },
        HTTP_STATUS.OK,
        headers,
      );
    },

    disable: async (request) => {
      const user = await requireUser(request, options);
      if (user instanceof Response) return user;
      if (!isRequestTotpVerified(request, user, options)) {
        return jsonResponse(
          {
            error: "totp_verification_required",
            message: "Complete TOTP verification before disabling two-factor authentication.",
          },
          HTTP_STATUS.FORBIDDEN,
        );
      }
      const secret = decryptUserSecret(user, request.payload.secret);
      if (secret instanceof Response) return secret;
      if (isTotpRequiredForUser(options, user, request)) {
        return jsonResponse(
          { error: "totp_enforced", message: "TOTP is required for this account." },
          HTTP_STATUS.FORBIDDEN,
        );
      }

      const code = await readSubmittedCode(request);
      if (code instanceof Response) return code;

      const isValid =
        verifyTotpCode(secret, code, { lastUsedCounter: user.totpLastUsedCounter }).valid ||
        verifyAndConsumeBackupCode(code, user.totpBackupCodes, user.id, request.payload.secret)
          .valid;
      if (!isValid) {
        return jsonResponse(
          { error: "totp_invalid_code", message: "Invalid verification code." },
          HTTP_STATUS.UNAUTHORIZED,
        );
      }

      await request.payload.update({
        collection,
        id: user.id,
        overrideAccess: true,
        data: {
          [TOTP_FIELDS.enabled]: false,
          [TOTP_FIELDS.secret]: null,
          [TOTP_FIELDS.backupCodes]: null,
          [TOTP_FIELDS.lastUsedCounter]: null,
          [TOTP_FIELDS.verifiedAt]: null,
          [TOTP_FIELDS.failedAttempts]: 0,
        } as Record<string, unknown>,
        req: request,
      });

      const headers = new Headers();
      clearCookie(headers, COOKIE_VERIFIED_MFA_NAME, isSecureRequest(request));
      return jsonResponse({ enabled: false }, HTTP_STATUS.OK, headers);
    },

    backupCodes: async (request) => {
      const user = await requireUser(request, options);
      if (user instanceof Response) return user;
      if (!isRequestTotpVerified(request, user, options)) {
        return jsonResponse(
          {
            error: "totp_verification_required",
            message: "Complete TOTP verification before regenerating backup codes.",
          },
          HTTP_STATUS.FORBIDDEN,
        );
      }
      const secret = decryptUserSecret(user, request.payload.secret);
      if (secret instanceof Response) return secret;
      const code = await readSubmittedCode(request);
      if (code instanceof Response) return code;

      const totpResult = verifyTotpCode(secret, code, {
        lastUsedCounter: user.totpLastUsedCounter,
      });
      if (!totpResult.valid) {
        return jsonResponse(
          { error: "totp_invalid_code", message: "Invalid TOTP verification code." },
          HTTP_STATUS.UNAUTHORIZED,
        );
      }

      const backupCodes = generateBackupCodes(options.backupCodeCount);
      await request.payload.update({
        collection,
        id: user.id,
        overrideAccess: true,
        data: {
          [TOTP_FIELDS.backupCodes]: backupCodes.map((item) =>
            hashBackupCode(item, user.id, request.payload.secret),
          ),
          [TOTP_FIELDS.lastUsedCounter]: totpResult.counter,
        } as Record<string, unknown>,
        req: request,
      });

      return jsonResponse({ backupCodes });
    },
  };
}
