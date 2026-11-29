import process from "node:process";

export const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH || "";
export const SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL || "https://payload-kit.pages.dev"
).replace(/\/$/, "");
export const OG_IMAGE_PATH = `${BASE_PATH}/og-image.png`;

export function getOgImage(locale: string) {
  return {
    url: OG_IMAGE_PATH,
    width: 1200,
    height: 630,
    alt:
      locale === "pt"
        ? "payload-kit — Plugins essenciais para Payload"
        : "payload-kit — Essential plugins for Payload",
  };
}
