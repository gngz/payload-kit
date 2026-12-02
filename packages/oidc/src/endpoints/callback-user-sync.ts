import { randomInt } from "node:crypto";

import type { PayloadRequest, Where } from "payload";

import { hashIdentifierSuffix } from "../lib/crypto";
import { resolveUserRoleData } from "../lib/role-resolver";
import type { ResolvedSsoRuntimeSettings } from "../lib/settings";
import type { OidcPluginOptions, OidcUserClaims } from "../types";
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
  shouldRequireVerifiedEmail = true,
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

  // Prevent Account Takeover: Only link pre-existing local account if email is verified (unless explicitly opted out)
  if (shouldRequireVerifiedEmail && claims.email_verified !== true) {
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

const LOWERCASE_CHARS = "abcdefghijkmnopqrstuvwxyz";
const UPPERCASE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ";
const DIGIT_CHARS = "23456789";
const SPECIAL_CHARS = "!@#$%^&*_-+=";
const PROVISIONED_ALPHABET = `${LOWERCASE_CHARS}${UPPERCASE_CHARS}${DIGIT_CHARS}${SPECIAL_CHARS}`;

function pickRandomChar(alphabet: string): string {
  return alphabet[randomInt(0, alphabet.length)]!;
}

/**
Generates a high-entropy random password for auto-provisioned OIDC users that
always satisfies strict password policies (mixed character classes and no
3-character repeats).
*/
function generateProvisionedPassword(length = 32): string {
  for (let attempt = 0; attempt < 8; attempt++) {
    const chars: string[] = [
      pickRandomChar(LOWERCASE_CHARS),
      pickRandomChar(UPPERCASE_CHARS),
      pickRandomChar(DIGIT_CHARS),
      pickRandomChar(SPECIAL_CHARS),
    ];
    while (chars.length < length) {
      chars.push(pickRandomChar(PROVISIONED_ALPHABET));
    }
    for (let index = chars.length - 1; index > 0; index--) {
      const swapIndex = randomInt(0, index + 1);
      const currentChar = chars[index]!;
      chars[index] = chars[swapIndex]!;
      chars[swapIndex] = currentChar;
    }
    const candidate = chars.join("");
    if (!/(.)\1\1/.test(candidate)) {
      return candidate;
    }
  }
  return `${pickRandomChar(UPPERCASE_CHARS)}${pickRandomChar(LOWERCASE_CHARS)}${pickRandomChar(DIGIT_CHARS)}${pickRandomChar(SPECIAL_CHARS)}${Array.from({ length: length - 4 }, () => pickRandomChar(PROVISIONED_ALPHABET)).join("")}`;
}

function resolveDisplayName(claims: OidcUserClaims): string {
  return (
    claims.name ||
    claims.preferred_username ||
    (claims.email ? claims.email.split("@", 1)[0] : undefined) ||
    "User"
  );
}

interface UserSyncContext {
  request: PayloadRequest;
  collectionSlug: "users";
  claims: OidcUserClaims;
  runtimeSettings: ResolvedSsoRuntimeSettings;
  mapUserClaims?: OidcPluginOptions["mapUserClaims"];
  isEmailVerificationRequired: boolean;
  isEmailVerifiedClaim: boolean;
}

async function syncExistingUser(
  existingUser: UserDocument,
  ctx: UserSyncContext,
): Promise<UserDocument> {
  const {
    request,
    collectionSlug,
    claims,
    runtimeSettings,
    mapUserClaims,
    isEmailVerificationRequired,
    isEmailVerifiedClaim,
  } = ctx;

  assertAccountNotLocked(existingUser, claims.sub, request);

  // Block before mutating the database to prevent pre-verification account takeover
  if (isEmailVerificationRequired && !isEmailVerifiedClaim && existingUser._verified !== true) {
    request.payload.logger.warn({
      msg: "OIDC user sync blocked because collection requires email verification and user is not verified",
      userId: existingUser.id,
      collection: collectionSlug,
    });
    throw new CallbackValidationError(
      "sso_unverified_email",
      "User account email is not verified.",
    );
  }

  const roleData = await resolveUserRoleData({
    claims,
    existingUser,
    roleMapping: runtimeSettings.roleMapping,
    payload: request.payload,
    req: request,
  });

  const hasActiveRoleMapping = Boolean(
    runtimeSettings.roleMapping?.resolveUserRoles ||
    (runtimeSettings.roleMapping?.map && Object.keys(runtimeSettings.roleMapping.map).length > 0),
  );

  if (hasActiveRoleMapping && (!roleData || Object.keys(roleData).length === 0)) {
    request.payload.logger.warn({
      msg: "OIDC existing user rejected because no role could be resolved from active role mapping",
      userId: existingUser.id,
      sub: claims.sub,
    });
    throw new CallbackValidationError(
      "sso_user_not_authorized",
      "No mapped role resolved for existing OIDC user.",
    );
  }

  const mappedUserData = mapUserClaims
    ? await mapUserClaims({
        claims,
        existingUser,
        payload: request.payload,
        req: request,
      })
    : undefined;

  const updateData: Record<string, unknown> = {
    ...mappedUserData,
    oidcSub: claims.sub,
    authProvider: "oidc",
    lastOidcLogin: new Date().toISOString(),
    ...roleData,
  };

  if (isEmailVerifiedClaim) {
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

async function provisionNewUser(
  ctx: UserSyncContext,
  isLocalStrategyDisabled: boolean,
): Promise<UserDocument> {
  const {
    request,
    collectionSlug,
    claims,
    runtimeSettings,
    mapUserClaims,
    isEmailVerificationRequired,
    isEmailVerifiedClaim,
  } = ctx;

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

  // Block auto-provisioning before creating orphaned unverified users when auth.verify is active
  if (isEmailVerificationRequired && !isEmailVerifiedClaim) {
    request.payload.logger.warn({
      msg: "OIDC auto-provisioning blocked because collection requires email verification and email_verified is not true",
      sub: claims.sub,
      collection: collectionSlug,
    });
    throw new CallbackValidationError(
      "sso_unverified_email",
      "User account email is not verified.",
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

  const mappedUserData = mapUserClaims
    ? await mapUserClaims({
        claims,
        existingUser: undefined,
        payload: request.payload,
        req: request,
      })
    : undefined;

  const created = await request.payload.create({
    collection: collectionSlug,
    data: {
      email: resolveNewAccountEmail(claims),
      name: resolveDisplayName(claims),
      ...(!isLocalStrategyDisabled && { password: generateProvisionedPassword() }),
      ...mappedUserData,
      oidcSub: claims.sub,
      authProvider: "oidc",
      lastOidcLogin: new Date().toISOString(),
      ...(isEmailVerifiedClaim && { _verified: true }),
      ...roleData,
    } as never,
    context: {
      skipPasswordPolicy: true,
    },
    depth: 0,
    req: request,
    overrideAccess: true,
  });

  return created as unknown as UserDocument;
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
  requireVerifiedEmail?: boolean;
  mapUserClaims?: OidcPluginOptions["mapUserClaims"];
}): Promise<UserDocument> {
  const {
    request,
    collectionSlug,
    claims,
    runtimeSettings,
    requireVerifiedEmail = true,
    mapUserClaims,
  } = parameters;
  const existingUser = await findExistingUser(
    request,
    collectionSlug,
    claims,
    requireVerifiedEmail,
  );

  const collectionAuth = request.payload.collections?.[collectionSlug]?.config?.auth;
  const syncContext: UserSyncContext = {
    request,
    collectionSlug,
    claims,
    runtimeSettings,
    mapUserClaims,
    isEmailVerificationRequired:
      typeof collectionAuth === "object" && Boolean(collectionAuth.verify),
    isEmailVerifiedClaim: claims.email_verified === true,
  };

  if (existingUser) {
    return syncExistingUser(existingUser, syncContext);
  }

  const isLocalStrategyDisabled =
    typeof collectionAuth === "object" && Boolean(collectionAuth.disableLocalStrategy);
  return provisionNewUser(syncContext, isLocalStrategyDisabled);
}
