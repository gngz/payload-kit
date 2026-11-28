import type { PayloadRequest } from "payload";

import { getClientIp } from "./client-ip";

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
Safely extracts client metadata (IP address and User Agent) from a Payload request.

@param request - The current PayloadRequest object.
@returns An {@link AuditRequestMetadata} object containing IP and User Agent if available.
*/
export function extractRequestMetadata(request?: PayloadRequest): AuditRequestMetadata {
  const headers = request?.headers;
  if (!headers) {
    return {};
  }

  const ip = getClientIp(headers);
  const userAgent = headers.get("user-agent") || undefined;

  return {
    ...(ip && { ip }),
    ...(userAgent && { userAgent }),
  };
}
