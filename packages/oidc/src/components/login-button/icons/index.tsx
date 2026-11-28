import { LockIcon as RawPayloadLockIcon } from "@payloadcms/ui/icons/Lock";
import { PeopleIcon as RawPayloadUserIcon } from "@payloadcms/ui/icons/People";
import type { ReactElement, ReactNode } from "react";

/**
Props shared by built-in SSO button icon components.
*/
export interface SsoIconProperties {
  className?: string;
  size?: number;
}

interface SsoSvgWrapperProperties extends SsoIconProperties {
  strokeWidth?: number;
  children: ReactNode;
}

function SsoSvgIcon({
  className,
  size = 18,
  strokeWidth = 2,
  children,
}: SsoSvgWrapperProperties): ReactElement {
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {children}
    </svg>
  );
}

/**
Payload CMS native security padlock icon wrapper.

@param properties - Icon presentation properties.
@returns React SVG element.
*/
export function PayloadLockIcon({ className }: SsoIconProperties = {}): ReactElement {
  return <RawPayloadLockIcon className={className} />;
}

/**
Payload CMS native user / people icon wrapper.

@param properties - Icon presentation properties.
@returns React SVG element.
*/
export function PayloadUserIcon({ className = "" }: SsoIconProperties = {}): ReactElement {
  return <RawPayloadUserIcon className={className} />;
}

/**
Key vector icon (standard Lucide / Feather icon design).

@param properties - Icon presentation properties.
@returns SVG icon element.
*/
export function KeySsoIcon({ className, size }: SsoIconProperties): ReactElement {
  return (
    <SsoSvgIcon className={className} size={size}>
      <circle cx="7.5" cy="15.5" r="5.5" />
      <path d="m21 2-9.6 9.6" />
      <path d="m15.5 7.5 2.3 2.3a1 1 0 0 0 1.4 0l2.1-2.1a1 1 0 0 0 0-1.4L19 4" />
    </SsoSvgIcon>
  );
}

/**
Security Shield with verified checkmark vector icon.

@param properties - Icon presentation properties.
@returns SVG icon element.
*/
export function ShieldSsoIcon({ className, size }: SsoIconProperties): ReactElement {
  return (
    <SsoSvgIcon className={className} size={size}>
      <path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z" />
      <path d="m9 12 2 2 4-4" />
    </SsoSvgIcon>
  );
}

/**
Biometric / Fingerprint / Passkey vector icon.

@param properties - Icon presentation properties.
@returns SVG icon element.
*/
export function FingerprintSsoIcon({ className, size }: SsoIconProperties): ReactElement {
  return (
    <SsoSvgIcon className={className} size={size}>
      <path d="M12 10a2 2 0 0 0-2 2c0 1.02-.1 2.51-.26 4" />
      <path d="M14 13.12c0 2.38 0 6.38-1 8.88" />
      <path d="M17.29 21.02c.12-.6.43-2.3.5-3.02" />
      <path d="M2 12a10 10 0 0 1 18-6" />
      <path d="M2 16h.01" />
      <path d="M21.8 16c.2-2 .131-5.354 0-6" />
      <path d="M5 19.5C5.5 18 6 15 6 12a6 6 0 0 1 .34-2" />
      <path d="M8.65 22c.21-.66.45-1.32.57-2" />
      <path d="M9 6.8a6 6 0 0 1 9 5.2v2" />
    </SsoSvgIcon>
  );
}

/**
Clean circular loading spinner vector icon.

@param properties - Icon presentation properties.
@returns SVG icon element.
*/
export function LoadingSpinnerIcon({ className, size }: SsoIconProperties): ReactElement {
  return (
    <SsoSvgIcon className={className} size={size} strokeWidth={2.5}>
      <path d="M21 12a9 9 0 1 1-6.219-8.56" />
    </SsoSvgIcon>
  );
}
