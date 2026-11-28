import type { PayloadRequest, Where } from "payload";

import { generateRandomString, hashIdentifierSuffix } from "../lib/crypto";
import { resolveUserRoleData } from "../lib/role-resolver";
import type { ResolvedSsoRuntimeSettings } from "../lib/settings";
import type { OidcUserClaims } from "../types";
import { CallbackValidationError } from "./callback-validation";

/**
Minimal user document shape returned when syncing or provisioning an OIDC user.
*/
export type UserDocument = Record<string, unknown> & {
  id: string;
  email: string;
  name?: string;
};

/**
Looks up an existing user by `oidcSub` first, or securely by verified `email`.
*/
async function findExistingUser(
  request: PayloadRequest,
  collectionSlug: "users",
  claims: OidcUserClaims,
): Promise<UserDocument | undefined> {
  const existingBySub = await request.payload.find({
    collection: collectionSlug,
    where: {
      oidcSub: {
        equals: claims.sub,
      },
    } as unknown as Where,
    limit: 1,
    depth: 0,
    req: request,
    overrideAccess: true,
  });

  if (existingBySub.docs[0]) {
    return existingBySub.docs[0] as unknown as UserDocument;
  }

  const normalizedEmail = claims.email?.trim().toLowerCase();
  if (!normalizedEmail) {
    return undefined;
  }

  // Prevent Account Takeover: Only link pre-existing local account if email is explicitly verified
  if (claims.email_verified !== true) {
    request.payload.logger.warn({
      msg: "Refusing to link existing local user because OIDC email is not verified",
      sub: claims.sub,
      email_verified: claims.email_verified,
    });
    throw new CallbackValidationError("sso_unverified_email", "Unverified OIDC email.");
  }

  const existingByEmail = await request.payload.find({
    collection: collectionSlug,
    where: {
      email: {
        equals: normalizedEmail,
      },
    } as unknown as Where,
    limit: 1,
    depth: 0,
    req: request,
    overrideAccess: true,
  });

  const matchedUser = existingByEmail.docs[0] as unknown as UserDocument | undefined;
  if (
    matchedUser &&
    typeof matchedUser.oidcSub === "string" &&
    matchedUser.oidcSub.length > 0 &&
    matchedUser.oidcSub !== claims.sub
  ) {
    request.payload.logger.warn({
      msg: "Refusing to reassign oidcSub on user already linked to another OIDC identity",
      userId: matchedUser.id,
      sub: claims.sub,
    });
    throw new CallbackValidationError(
      "sso_subject_mismatch",
      "Account is already linked to a different OIDC subject.",
    );
  }

  return matchedUser;
}

function assertAccountNotLocked(
  existingUser: UserDocument,
  sub: string,
  request: PayloadRequest,
): void {
  if (!existingUser.lockUntil) {
    return;
  }

  const lockUntilTimestamp = new Date(String(existingUser.lockUntil)).getTime();
  if (!(Number.isFinite(lockUntilTimestamp) && lockUntilTimestamp > Date.now())) {
    return;
  }

  request.payload.logger.warn({
    msg: "OIDC login blocked because local user account is locked",
    userId: existingUser.id,
    sub,
  });
  throw new CallbackValidationError("sso_account_locked", "User account is temporarily locked.");
}

function resolveNewAccountEmail(claims: OidcUserClaims): string {
  const normalizedEmail = claims.email?.trim().toLowerCase();
  if (normalizedEmail) {
    return normalizedEmail;
  }

  const sanitizedSubLocalPart =
    claims.sub.replaceAll(/[^a-zA-Z0-9._-]/g, "_").slice(0, 48) || "user";
  return `${sanitizedSubLocalPart}-${hashIdentifierSuffix(claims.sub)}@sso.local`;
}

function resolveDisplayName(claims: OidcUserClaims): string {
  return (
    claims.name ||
    claims.preferred_username ||
    (claims.email ? claims.email.split("@", 1)[0] : undefined) ||
    "User"
  );
}

/**
Synchronizes an existing user or auto-provisions a new user when allowed and authorized.

@param parameters - User provisioning context.
@returns Synchronized or newly created user document.
*/
export async function syncOrProvisionUser(parameters: {
  request: PayloadRequest;
  collectionSlug: "users";
  claims: OidcUserClaims;
  runtimeSettings: ResolvedSsoRuntimeSettings;
}): Promise<UserDocument> {
  const { request, collectionSlug, claims, runtimeSettings } = parameters;
  const existingUser = await findExistingUser(request, collectionSlug, claims);

  if (existingUser) {
    assertAccountNotLocked(existingUser, claims.sub, request);

    const roleData = await resolveUserRoleData({
      claims,
      existingUser,
      roleMapping: runtimeSettings.roleMapping,
      payload: request.payload,
      req: request,
    });

    const updateData: Record<string, unknown> = {
      oidcSub: claims.sub,
      authProvider: "oidc",
      lastOidcLogin: new Date().toISOString(),
      ...roleData,
    };

    if (claims.email_verified) {
      updateData._verified = true;
    }

    if (typeof existingUser.loginAttempts === "number" && existingUser.loginAttempts > 0) {
      updateData.loginAttempts = 0;
    }

    if (claims.name && !existingUser.name) {
      updateData.name = claims.name;
    }

    const updated = await request.payload.update({
      collection: collectionSlug,
      id: existingUser.id,
      data: updateData as never,
      depth: 0,
      req: request,
      overrideAccess: true,
    });

    return updated as unknown as UserDocument;
  }

  if (!runtimeSettings.autoCreateUser) {
    request.payload.logger.warn({
      msg: "OIDC user authenticated but autoCreateUser is disabled and user does not exist",
      sub: claims.sub,
    });
    throw new CallbackValidationError(
      "sso_user_not_authorized",
      "Auto-provisioning is disabled for new OIDC users.",
    );
  }

  const roleData = await resolveUserRoleData({
    claims,
    existingUser: undefined,
    roleMapping: runtimeSettings.roleMapping,
    payload: request.payload,
    req: request,
  });

  // Fail closed when no role could be mapped and no safe fallback defaultRole was configured
  if (!roleData || Object.keys(roleData).length === 0) {
    request.payload.logger.warn({
      msg: "OIDC user rejected because no role could be resolved for new user",
      sub: claims.sub,
    });
    throw new CallbackValidationError(
      "sso_user_not_authorized",
      "No mapped role resolved for new OIDC user.",
    );
  }

  const created = await request.payload.create({
    collection: collectionSlug,
    data: {
      email: resolveNewAccountEmail(claims),
      name: resolveDisplayName(claims),
      password: generateRandomString(32),
      oidcSub: claims.sub,
      authProvider: "oidc",
      lastOidcLogin: new Date().toISOString(),
      ...(claims.email_verified && { _verified: true }),
      ...roleData,
    } as never,
    depth: 0,
    req: request,
    overrideAccess: true,
  });

  return created as unknown as UserDocument;
}
