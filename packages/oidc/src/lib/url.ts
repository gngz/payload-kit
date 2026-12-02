import { hasControlChars } from "@payload-kit/internal-utils/sanitize";

/**
Validates that a redirect path is a safe, strictly relative internal route to prevent Open Redirect attacks.
Browser-safe helper (zero Node-only imports) suitable for both Client and Server Components.

@param path - The candidate returnTo path.
@returns Type predicate confirming path is a safe relative internal route string.
*/
export function isSafeReturnToUrl(path?: unknown): path is string {
  if (
    typeof path !== "string" ||
    !path.startsWith("/") ||
    path.startsWith("//") ||
    path.startsWith("/\\") ||
    path.includes("\\") ||
    hasControlChars(path)
  ) {
    return false;
  }

  try {
    const parsed = new URL(path, "http://localhost");
    return parsed.origin === "http://localhost" && !parsed.pathname.endsWith("/login");
  } catch {
    return false;
  }
}

/**
Returns a sanitized internal redirect path, falling back to `fallback` (default `'/admin'`) if unsafe.

@param path - Candidate returnTo path.
@param fallback - Fallback path used when `path` is missing or unsafe.
@returns Safe relative internal route.
*/
export function sanitizeReturnToUrl(path?: unknown, fallback = "/admin"): string {
  return isSafeReturnToUrl(path) ? path : fallback;
}
