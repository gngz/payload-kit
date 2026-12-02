"use client";

import { Banner, Button, useTranslation } from "@payloadcms/ui";
import { useSearchParams } from "next/navigation";
import { type CSSProperties, type ReactElement, Suspense } from "react";

import { DEFAULT_AUTHORIZE_PATH, SSO_ERROR_MESSAGES } from "../../constants";
import { isSafeReturnToUrl } from "../../lib/url";

import {
  FingerprintSsoIcon,
  KeySsoIcon,
  PayloadLockIcon,
  PayloadUserIcon,
  ShieldSsoIcon,
} from "./icons";
import styles from "./styles.module.css";

/**
Supported icon variants rendered inside {@link OidcLoginButton}.
*/
export type SsoProviderIcon = "lock" | "user" | "key" | "shield" | "fingerprint";

/**
Props accepted by the client-side {@link OidcLoginButton} component.
*/
export interface OidcLoginButtonProperties {
  /**
  Target authorization URL (defaults to `/api/sso/authorize`).
  */
  authorizeUrl?: string;
  /**
  Custom button label (string or language map `{ pt: '...', en: '...' }`).
  */
  buttonLabel?: string | Record<string, string>;
  /**
  Official Payload button style variant. Defaults to `'secondary'`.
  */
  buttonStyle?: "secondary" | "primary" | "subtle" | "transparent" | "none" | "pill";
  /**
  Official Payload button size. Defaults to `'large'`.
  */
  buttonSize?: "large" | "medium" | "small";
  /**
  Whether to render the visual divider below the button.
  */
  showDivider?: boolean;
  /**
  Custom divider text (string or language map `{ pt: '...', en: '...' }`).
  */
  dividerText?: string | Record<string, string>;
  /**
  Icon variant to render inside the button. Uses Payload CMS native icons (`'lock'` | `'user'`) by default.
  */
  providerIcon?: SsoProviderIcon;
  /**
  Optional custom CSS class name for container.
  */
  className?: string;
  /**
  Optional inline CSS styles for container.
  */
  style?: CSSProperties;
}

const PROVIDER_ICONS: Record<SsoProviderIcon, () => ReactElement> = {
  lock: () => <PayloadLockIcon />,
  user: () => <PayloadUserIcon />,
  key: () => <KeySsoIcon />,
  shield: () => <ShieldSsoIcon />,
  fingerprint: () => <FingerprintSsoIcon />,
};

/**
Reads the `error` query parameter via `useSearchParams` inside a `Suspense`
boundary and renders a localized error banner when an SSO error is present.

@param properties - Component properties containing the active UI locale.
@returns An error banner element when `error` is present, or `undefined`.
*/
function SsoErrorBanner({ locale }: { locale: "pt" | "en" }): ReactElement | undefined {
  const searchParameters = useSearchParams();
  const errorCode = searchParameters.get("error") ?? undefined;

  if (!errorCode) {
    return undefined;
  }

  const errorMessage =
    (Object.hasOwn(SSO_ERROR_MESSAGES, errorCode)
      ? SSO_ERROR_MESSAGES[errorCode]?.[locale]
      : undefined) || SSO_ERROR_MESSAGES.sso_provider_error[locale];

  return (
    <Banner type="error" className={styles.ssoBanner}>
      {errorMessage}
    </Banner>
  );
}

function resolveLocalizedText(
  value: string | Record<string, string> | undefined,
  locale: "pt" | "en",
  fallbackPt: string,
  fallbackEn: string,
): string {
  const fallback = locale === "en" ? fallbackEn : fallbackPt;
  if (!value) return fallback;
  if (typeof value === "string") return value;
  return value[locale] || value.en || value.pt || fallback;
}

/**
Client-side OIDC login button component for Payload CMS Admin.

Uses Payload's native `<Button el="anchor">` for direct browser navigation
without intercepting clicks or breaking native link modifiers.

@param properties - Button customization properties.
@returns React client element.
*/
export function OidcLoginButton(properties: OidcLoginButtonProperties): ReactElement {
  const {
    authorizeUrl = DEFAULT_AUTHORIZE_PATH,
    buttonLabel,
    buttonStyle = "secondary",
    buttonSize = "large",
    showDivider = true,
    dividerText,
    providerIcon = "lock",
    className = "",
    style,
  } = properties;

  const { i18n } = useTranslation();
  const locale: "pt" | "en" = i18n.language?.toLowerCase().startsWith("pt") ? "pt" : "en";

  const safeAuthorizeUrl = isSafeReturnToUrl(authorizeUrl) ? authorizeUrl : DEFAULT_AUTHORIZE_PATH;

  const finalButtonText = resolveLocalizedText(
    buttonLabel,
    locale,
    "Login com SSO",
    "Login with SSO",
  );
  const finalDividerText = resolveLocalizedText(dividerText, locale, "ou", "or");
  const Icon = PROVIDER_ICONS[providerIcon] ?? PROVIDER_ICONS.lock;

  return (
    <div className={`${styles.ssoContainer} ${className}`.trim()} style={style}>
      <Suspense>
        <SsoErrorBanner locale={locale} />
      </Suspense>

      <Button
        el="anchor"
        url={safeAuthorizeUrl}
        buttonStyle={buttonStyle}
        size={buttonSize}
        icon={<Icon />}
        iconPosition="left"
        className={styles.ssoPayloadButton}
        aria-label={finalButtonText}
      >
        {finalButtonText}
      </Button>

      {showDivider && (
        <div className={styles.ssoDivider} aria-hidden="true">
          <span>{finalDividerText}</span>
        </div>
      )}
    </div>
  );
}

export default OidcLoginButton;
