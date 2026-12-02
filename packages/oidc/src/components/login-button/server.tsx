import type { Payload } from "payload";
import type { ReactElement } from "react";

import { ENDPOINT_AUTHORIZE_PATH, SSO_SETTINGS_GLOBAL_SLUG } from "../../constants";
import { resolveApiRoute } from "../../lib/http";
import { readSsoSettingsGlobal } from "../../lib/settings";

import { OidcLoginButton, type OidcLoginButtonProperties } from "./index";

/**
Props accepted by the Server Component wrapper {@link OidcLoginButtonServer}.
*/
export interface OidcLoginButtonServerProperties extends OidcLoginButtonProperties {
  /**
  Payload instance injected automatically by Payload Admin RenderServerComponent.
  */
  payload?: Payload;
  /**
  Additional server props injected by Payload RenderServerComponent (never forwarded to client).
  */
  [key: string]: unknown;
}

function mergeButtonLabels(
  baseLabel: string | Record<string, string> | undefined,
  globalPt?: string | null,
  globalEn?: string | null,
): string | Record<string, string> | undefined {
  const pt = globalPt?.trim();
  const en = globalEn?.trim();

  if (!pt && !en) {
    return baseLabel;
  }

  const baseRecord: Record<string, string> =
    typeof baseLabel === "string" ? { pt: baseLabel, en: baseLabel } : { ...baseLabel };

  if (pt) {
    baseRecord.pt = pt;
  }
  if (en) {
    baseRecord.en = en;
  }

  return baseRecord;
}

/**
Server Component wrapper for the OIDC login button in Payload CMS Admin.

Ensures:
1. The button is never rendered when the OIDC authorize endpoint is inactive (prevents 404s).
2. Runtime `sso-settings` Global controls (`enabled`, `buttonLabelPt`, `buttonLabelEn`) are honored.

@param properties - Server + client button properties.
@returns Rendered client login button or empty fragment if SSO is disabled.
*/
export async function OidcLoginButtonServer(
  properties: OidcLoginButtonServerProperties,
): Promise<ReactElement> {
  const { payload, buttonLabel } = properties;
  let resolvedLabel = buttonLabel;
  let resolvedAuthorizeUrl = properties.authorizeUrl;

  if (payload) {
    if (!resolvedAuthorizeUrl) {
      resolvedAuthorizeUrl = `${resolveApiRoute(payload)}${ENDPOINT_AUTHORIZE_PATH}`;
    }
    const endpoints = payload.config?.endpoints || [];
    const isOidcActive = endpoints.some((endpoint) => endpoint.path === ENDPOINT_AUTHORIZE_PATH);

    if (!isOidcActive) {
      return <></>;
    }

    const hasGlobal = (payload.config?.globals || []).some(
      (globalConfig) => globalConfig.slug === SSO_SETTINGS_GLOBAL_SLUG,
    );

    if (hasGlobal) {
      const globalDocument = await readSsoSettingsGlobal(payload, true);
      if (globalDocument?.enabled === false) {
        return <></>;
      }

      resolvedLabel = mergeButtonLabels(
        buttonLabel,
        globalDocument?.buttonLabelPt,
        globalDocument?.buttonLabelEn,
      );
    }
  }

  // Forward only serializable OidcLoginButtonProperties; Payload RenderServerComponent injects
  // `i18n`, `locale`, `permissions`, `params`, `searchParams`, `user`, and `payload` with functions.
  return (
    <OidcLoginButton
      authorizeUrl={resolvedAuthorizeUrl}
      buttonLabel={resolvedLabel}
      buttonSize={properties.buttonSize}
      buttonStyle={properties.buttonStyle}
      className={properties.className}
      dividerText={properties.dividerText}
      providerIcon={properties.providerIcon}
      showDivider={properties.showDivider}
      style={properties.style}
    />
  );
}

export default OidcLoginButtonServer;
