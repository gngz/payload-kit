/**
Resolves the best-effort client IP address from common proxy headers.

@remarks
Prefers Cloudflare's `cf-connecting-ip`, followed by the first address in
`x-forwarded-for`, and falls back to `x-real-ip` when present.

@param headers - Standard Fetch `Headers` instance.
@returns The client IP address, or `undefined` when unavailable.
*/
export function getClientIp(headers?: Pick<Headers, "get">): string | undefined {
  if (!headers) {
    return undefined;
  }

  const rawIp =
    headers.get("cf-connecting-ip") ||
    headers.get("x-forwarded-for")?.split(",", 1)[0] ||
    headers.get("x-real-ip");

  return rawIp?.trim() || undefined;
}
