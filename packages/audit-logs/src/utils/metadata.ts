import { sanitizeHeaderValue } from "@payload-kit/internal-utils/sanitize";
import type { PayloadRequest } from "payload";

import type { AuditClientIpResolver } from "../types";
import { getClientIp, normalizeClientIp } from "./client-ip";

/**
Maximum stored length for the `metadata.userAgent` header value.
*/
const MAX_USER_AGENT_LENGTH = 512;

/**
Extracted client metadata for audit logs.
*/
export interface AuditRequestMetadata {
  /**
  Client IP address.
  */
  ip?: string;
  /**
  Browser or client User-Agent string.
  */
  userAgent?: string;
}

/**
Options controlling how client metadata is extracted from a Payload request.
*/
export interface ExtractRequestMetadataOptions {
  /**
  Custom client IP resolver. Its return value is sanitized and validated as an IPv4/IPv6 address.
  */
  resolveClientIp?: AuditClientIpResolver;
}

/**
Safely extracts client metadata (IP address and User Agent) from a Payload request.

@param request - The current PayloadRequest object.
@param options - Optional extraction settings, including a custom `resolveClientIp` callback.
@returns An {@link AuditRequestMetadata} object containing sanitized IP and User Agent if available.
*/
export function extractRequestMetadata(
  request?: PayloadRequest,
  options?: ExtractRequestMetadataOptions,
): AuditRequestMetadata {
  if (!request) {
    return {};
  }

  const ip = options?.resolveClientIp
    ? normalizeClientIp(options.resolveClientIp(request))
    : getClientIp(request.headers);

  const userAgent = sanitizeHeaderValue(request.headers?.get("user-agent"), MAX_USER_AGENT_LENGTH);

  return {
    ...(ip && { ip }),
    ...(userAgent && { userAgent }),
  };
}
