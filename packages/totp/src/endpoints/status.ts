import type { PayloadHandler, PayloadRequest } from "payload";

import { HTTP_STATUS } from "../constants";
import type { ResolvedTotpPluginOptions } from "../types";
import { findUserById, isTotpRequiredForUser, jsonResponse } from "./helpers";

/**
Creates the `GET /totp/status` endpoint handler returning the current user's TOTP state.

@param options - Resolved TOTP plugin options.
@returns PayloadHandler.
*/
export function createStatusHandler(options: ResolvedTotpPluginOptions): PayloadHandler {
  return async (request: PayloadRequest): Promise<Response> => {
    const requestUser = request.user as
      { id?: string | number; collection?: string } | null | undefined;

    if (!requestUser?.id) {
      return jsonResponse(
        { error: "unauthorized", message: "Authentication is required to check TOTP status." },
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

    const backupCodes = Array.isArray(user.totpBackupCodes) ? user.totpBackupCodes : [];

    return jsonResponse({
      enabled: user.totpEnabled === true,
      verifiedAt: user.totpVerifiedAt ?? null,
      remainingBackupCodes: backupCodes.length,
      required: isTotpRequiredForUser(options, user, request),
    });
  };
}
