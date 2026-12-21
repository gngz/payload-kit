import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { Payload } from "payload";
import type { ReactElement } from "react";

import {
  COOKIE_VERIFIED_MFA_NAME,
  DEFAULT_AUTH_COLLECTION_SLUG,
  DEFAULT_SETUP_ROUTE,
  DEFAULT_VERIFY_ROUTE,
  TOTP_ENDPOINT_PREFIX,
} from "../constants";
import { isTotpRequiredForUser, resolveTotpCookieName } from "../endpoints";
import { isConstantTimeEqual, verifyToken } from "../lib/crypto";
import { getActiveTotpOptions } from "../plugin";
import type { ResolvedTotpPluginOptions, TotpUserDocument, VerifiedTotpPayload } from "../types";

import { TotpChallengeForm } from "./client-components";

/**
Server props injected automatically by Payload Admin `RenderServerComponent`.
*/
export interface TotpServerComponentProperties {
  payload?: Payload;
  user?: { id?: string | number; collection?: string; _sid?: string; sid?: string } | null;
  userCollectionSlug?: string;
  skipForOidc?: boolean;
  enforce?: boolean;
  [key: string]: unknown;
}

function resolveAdminRoute(payload?: Payload): string {
  const route = payload?.config?.routes?.admin;
  return typeof route === "string" && route.startsWith("/") ? route : "/admin";
}

function resolveApiBase(payload?: Payload): string {
  const apiRoute = payload?.config?.routes?.api;
  const base = typeof apiRoute === "string" && apiRoute.startsWith("/") ? apiRoute : "/api";
  return `${base}${TOTP_ENDPOINT_PREFIX}`;
}

function resolveGuardOptions(properties: TotpServerComponentProperties): ResolvedTotpPluginOptions {
  const active = getActiveTotpOptions();
  return {
    enabled: true,
    userCollectionSlug:
      properties.userCollectionSlug ?? active?.userCollectionSlug ?? DEFAULT_AUTH_COLLECTION_SLUG,
    issuer: active?.issuer ?? "Payload CMS",
    backupCodeCount: active?.backupCodeCount ?? 8,
    enforce: properties.enforce ?? active?.enforce ?? false,
    skipForOidc: properties.skipForOidc ?? active?.skipForOidc ?? true,
    adminUi: true,
  };
}

/**
Server Component guard injected into Payload Admin navigation.
Redirects authenticated users with pending TOTP verification or enforced setup.
*/
export async function TotpGuardServer(
  properties: TotpServerComponentProperties,
): Promise<ReactElement> {
  const { payload, user } = properties;
  if (!payload || !user?.id) return <></>;

  const options = resolveGuardOptions(properties);
  if (user.collection && user.collection !== options.userCollectionSlug) return <></>;

  const fullUser = (await payload.findByID({
    collection: options.userCollectionSlug as "users",
    id: user.id,
    overrideAccess: true,
    showHiddenFields: true,
  })) as unknown as TotpUserDocument | null;

  if (!fullUser || (options.skipForOidc && fullUser.authProvider === "oidc")) {
    return <></>;
  }

  const adminRoute = resolveAdminRoute(payload);
  if (fullUser.totpEnabled !== true) {
    if (isTotpRequiredForUser(options, fullUser)) {
      redirect(`${adminRoute}${DEFAULT_SETUP_ROUTE}`);
    }
    return <></>;
  }

  const cookieStore = await cookies();
  const isHttps =
    typeof payload.config.serverURL === "string" && payload.config.serverURL.startsWith("https://");
  const rawCookie = cookieStore.get(
    resolveTotpCookieName(COOKIE_VERIFIED_MFA_NAME, isHttps),
  )?.value;

  const verified = verifyToken<VerifiedTotpPayload>(rawCookie, payload.secret);
  const currentSid = user._sid ?? user.sid;
  const isValid =
    verified !== null &&
    verified.collection === options.userCollectionSlug &&
    isConstantTimeEqual(verified.userId, String(fullUser.id)) &&
    !(currentSid && verified.sid && !isConstantTimeEqual(verified.sid, currentSid));

  if (!isValid) {
    redirect(`${adminRoute}${DEFAULT_VERIFY_ROUTE}`);
  }
  return <></>;
}

/**
Server Component for the `/admin/totp-verify` post-login verification view.
*/
export function TotpVerifyView(properties: TotpServerComponentProperties): ReactElement {
  return (
    <TotpChallengeForm
      adminRoute={resolveAdminRoute(properties.payload)}
      apiBase={resolveApiBase(properties.payload)}
      mode="verify"
    />
  );
}

/**
Server Component for the `/admin/totp-setup` enforced enrollment view.
*/
export function TotpSetupView(properties: TotpServerComponentProperties): ReactElement {
  return (
    <TotpChallengeForm
      adminRoute={resolveAdminRoute(properties.payload)}
      apiBase={resolveApiBase(properties.payload)}
      mode="setup"
    />
  );
}
