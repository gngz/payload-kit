import type { SVGProps } from "react";

export function PayloadKitLogo(properties: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 32 32" fill="none" aria-hidden="true" {...properties}>
      <path
        d="M4.5 9C4.5 6.51472 6.51472 4.5 9 4.5H15.5C16.6046 4.5 17.5 5.39543 17.5 6.5V12.5C17.5 13.6046 18.3954 14.5 19.5 14.5H25.5C26.6046 14.5 27.5 15.3954 27.5 16.5V23C27.5 25.4853 25.4853 27.5 23 27.5H9C6.51472 27.5 4.5 25.4853 4.5 23V9Z"
        fill="var(--color-ink)"
      />
      <rect x="19.5" y="3.5" width="9" height="9" rx="2.75" fill="var(--color-accent)" />
    </svg>
  );
}

export function PnpmIcon(properties: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" {...properties}>
      <rect x="2" y="2" width="5.8" height="5.8" rx="1" fill="#F69220" />
      <rect x="9.1" y="2" width="5.8" height="5.8" rx="1" fill="#F69220" />
      <rect x="16.2" y="2" width="5.8" height="5.8" rx="1" fill="#F69220" />
      <rect x="16.2" y="9.1" width="5.8" height="5.8" rx="1" fill="#F69220" />
      <rect x="9.1" y="9.1" width="5.8" height="5.8" rx="1" fill="currentColor" fillOpacity="0.7" />
      <rect x="2" y="16.2" width="5.8" height="5.8" rx="1" fill="currentColor" fillOpacity="0.7" />
      <rect
        x="9.1"
        y="16.2"
        width="5.8"
        height="5.8"
        rx="1"
        fill="currentColor"
        fillOpacity="0.7"
      />
      <rect
        x="16.2"
        y="16.2"
        width="5.8"
        height="5.8"
        rx="1"
        fill="currentColor"
        fillOpacity="0.7"
      />
    </svg>
  );
}

export function NpmIcon(properties: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" {...properties}>
      <rect x="2" y="2" width="20" height="20" rx="3" fill="#CB3837" />
      <path d="M5.5 5.5h13v13h-3.2V8.7h-3.3v9.8H5.5v-13Z" fill="#ffffff" />
    </svg>
  );
}

export function YarnIcon(properties: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" {...properties}>
      <circle cx="12" cy="12" r="10" fill="#2C8EBB" />
      <path
        d="M9.4 17.6c-.4-1.5-.1-3.1.8-4.5-.9-.6-1.5-1.7-1.5-3 0-1.9 1.3-3.4 3.1-3.6.5-1 1.6-1.3 2.1-.6.4.6.2 1.6-.2 2.2 1.1.7 1.8 1.9 1.7 3.3-.1 1.3-.8 2.4-1.9 3 .4 1 .7 2.2.5 3.2"
        stroke="#ffffff"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function BunIcon(properties: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" {...properties}>
      <path
        d="M12 4.2c5.4 0 9.5 3.6 9.5 8.1 0 4.2-4 7.5-9.5 7.5s-9.5-3.3-9.5-7.5c0-4.5 4.1-8.1 9.5-8.1Z"
        fill="#F6E5C6"
        stroke="#B45309"
        strokeWidth="1.4"
      />
      <path
        d="M8.5 7.2c1.2-.8 2.4-1.1 3.5-1.1"
        stroke="#D97706"
        strokeWidth="1.3"
        strokeLinecap="round"
      />
      <circle cx="8.8" cy="12.6" r="1.2" fill="#1F2937" />
      <circle cx="15.2" cy="12.6" r="1.2" fill="#1F2937" />
      <ellipse cx="6.8" cy="14" rx="1.2" ry="0.7" fill="#F472B6" fillOpacity="0.65" />
      <ellipse cx="17.2" cy="14" rx="1.2" ry="0.7" fill="#F472B6" fillOpacity="0.65" />
      <path
        d="M10.8 14.3c.7.7 1.7.7 2.4 0"
        stroke="#92400E"
        strokeWidth="1.3"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function TypeScriptIcon({
  monochrome = false,
  ...properties
}: SVGProps<SVGSVGElement> & { monochrome?: boolean }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" {...properties}>
      <rect
        x="2"
        y="2"
        width="20"
        height="20"
        rx="3.5"
        fill={monochrome ? "currentColor" : "#3178C6"}
        fillOpacity={monochrome ? 0.14 : undefined}
      />
      <path
        d="M6.2 10.6h6.4v1.55h-2.35v6.35H8.5v-6.35H6.2V10.6Zm10.1-.1c1.25 0 2.2.48 2.75 1.25l-1.22.95c-.38-.48-.85-.75-1.5-.75-.65 0-1.1.28-1.1.75 0 .45.38.68 1.32.95l.65.18c1.42.38 2.18 1.05 2.18 2.28 0 1.52-1.22 2.48-3.02 2.48-1.52 0-2.65-.58-3.22-1.52l1.32-.95c.38.58 1.05.95 1.9.95.75 0 1.22-.28 1.22-.85 0-.48-.38-.75-1.32-.95l-.65-.18c-1.32-.38-2.08-1.05-2.08-2.18 0-1.42 1.22-2.38 2.85-2.38Z"
        fill={monochrome ? "currentColor" : "#ffffff"}
      />
    </svg>
  );
}

export function PayloadIcon(properties: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" {...properties}>
      <path d="M11.068 2 20.8 7.77v10.89l-7.532 4.34V12.11L3.536 6.34 11.068 2Zm-1.08 11.73v7.93L3.2 17.64v-7.93l6.788 4.02Z" />
    </svg>
  );
}

export function NextjsIcon(properties: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" {...properties}>
      <circle cx="12" cy="12" r="9.5" stroke="currentColor" strokeWidth="1.6" />
      <path
        d="M8.8 16V8.5l8.4 10.6M15.2 8.5v4.8"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
