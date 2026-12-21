import type { PayloadHandler, PayloadRequest } from "payload";

import { HTTP_STATUS, TOTP_FIELDS } from "../constants";
import {
  decryptTotpSecret,
  generateBackupCodes,
  hashBackupCode,
  verifyAndConsumeBackupCode,
} from "../lib/crypto";
import { verifyTotpCode } from "../lib/totp";
import type { ResolvedTotpPluginOptions, TotpUserDocument } from "../types";
import { findUserById, isTotpRequiredForUser, jsonResponse, parseJsonBody } from "./helpers";

async function resolveAuthenticatedTotpUser(
  request: PayloadRequest,
  options: ResolvedTotpPluginOptions,
): Promise<Response | { user: TotpUserDocument; secret: string }> {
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
      {
        error: "forbidden",
        message: `TOTP is only configured for the '${options.userCollectionSlug}' collection.`,
      },
      HTTP_STATUS.FORBIDDEN,
    );
  }

  const user = await findUserById(request, options.userCollectionSlug, requestUser.id);
  if (!user) {
    return jsonResponse(
      { error: "user_not_found", message: "User account not found." },
      HTTP_STATUS.NOT_FOUND,
    );
  }

  if (user.totpEnabled !== true || !user.totpSecret) {
    return jsonResponse(
      { error: "totp_not_enabled", message: "TOTP is not currently enabled for this account." },
      HTTP_STATUS.BAD_REQUEST,
    );
  }

  try {
    const secret = decryptTotpSecret(
      user.totpSecret,
      request.payload.secret,
      options.encryptionSecret,
    );
    return { user, secret };
  } catch {
    return jsonResponse(
      { error: "totp_secret_corrupted", message: "Unable to decrypt stored TOTP secret." },
      HTTP_STATUS.INTERNAL_SERVER_ERROR,
    );
  }
}

/**
Creates the `POST /totp/disable` endpoint handler.
Requires a valid TOTP code or backup code from the authenticated user and refuses to disable
TOTP when `enforce` requires it for that user.

@param options - Resolved TOTP plugin options.
@returns PayloadHandler.
*/
export function createDisableHandler(options: ResolvedTotpPluginOptions): PayloadHandler {
  return async (request: PayloadRequest): Promise<Response> => {
    const resolved = await resolveAuthenticatedTotpUser(request, options);
    if (resolved instanceof Response) {
      return resolved;
    }

    const { user, secret } = resolved;

    if (isTotpRequiredForUser(options, user, request)) {
      return jsonResponse(
        {
          error: "totp_enforced",
          message: "TOTP is required for this account and cannot be disabled.",
        },
        HTTP_STATUS.FORBIDDEN,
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

    const totpResult = verifyTotpCode(secret, code, {
      period: options.period,
      digits: options.digits,
      algorithm: options.algorithm,
      window: options.window,
      lastUsedCounter: user.totpLastUsedCounter,
    });

    const isValid =
      totpResult.valid ||
      verifyAndConsumeBackupCode(
        code,
        user.totpBackupCodes,
        user.id,
        request.payload.secret,
        options.encryptionSecret,
      ).valid;

    if (!isValid) {
      return jsonResponse(
        { error: "totp_invalid_code", message: "Invalid verification code." },
        HTTP_STATUS.UNAUTHORIZED,
      );
    }

    await request.payload.update({
      collection: options.userCollectionSlug as "users",
      id: user.id,
      overrideAccess: true,
      data: {
        [TOTP_FIELDS.enabled]: false,
        [TOTP_FIELDS.secret]: null,
        [TOTP_FIELDS.backupCodes]: null,
        [TOTP_FIELDS.lastUsedCounter]: null,
        [TOTP_FIELDS.verifiedAt]: null,
        [TOTP_FIELDS.challengeNonce]: null,
        [TOTP_FIELDS.failedAttempts]: 0,
      } as Record<string, unknown>,
      req: request,
    });

    return jsonResponse({ enabled: false });
  };
}

/**
Creates the `POST /totp/backup-codes` endpoint handler.
Requires a valid TOTP code (not a backup code) to regenerate a fresh set of single-use
backup codes, replacing any previously issued codes.

@param options - Resolved TOTP plugin options.
@returns PayloadHandler.
*/
export function createRegenerateBackupCodesHandler(
  options: ResolvedTotpPluginOptions,
): PayloadHandler {
  return async (request: PayloadRequest): Promise<Response> => {
    const resolved = await resolveAuthenticatedTotpUser(request, options);
    if (resolved instanceof Response) {
      return resolved;
    }

    const { user, secret } = resolved;
    const body = await parseJsonBody(request);
    const code = typeof body?.code === "string" ? body.code : "";
    if (!code.trim()) {
      return jsonResponse(
        { error: "totp_missing_code", message: "TOTP code is required." },
        HTTP_STATUS.BAD_REQUEST,
      );
    }

    const totpResult = verifyTotpCode(secret, code, {
      period: options.period,
      digits: options.digits,
      algorithm: options.algorithm,
      window: options.window,
      lastUsedCounter: user.totpLastUsedCounter,
    });

    if (!totpResult.valid) {
      return jsonResponse(
        { error: "totp_invalid_code", message: "Invalid TOTP verification code." },
        HTTP_STATUS.UNAUTHORIZED,
      );
    }

    const backupCodes = generateBackupCodes(options.backupCodeCount);
    const hashedBackupCodes = backupCodes.map((backupCode) =>
      hashBackupCode(backupCode, user.id, request.payload.secret, options.encryptionSecret),
    );

    await request.payload.update({
      collection: options.userCollectionSlug as "users",
      id: user.id,
      overrideAccess: true,
      data: {
        [TOTP_FIELDS.backupCodes]: hashedBackupCodes,
        [TOTP_FIELDS.lastUsedCounter]: totpResult.counter,
      } as Record<string, unknown>,
      req: request,
    });

    return jsonResponse({ backupCodes });
  };
}
