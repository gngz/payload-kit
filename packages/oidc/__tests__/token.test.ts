// @vitest-environment node
import http from "node:http";

import { exportJWK, generateKeyPair, type JWK, SignJWT } from "jose";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import {
  clearJwksCache,
  DEFAULT_ALLOWED_ASYMMETRIC_ALGORITHMS,
  exchangeCodeForTokens,
  OidcTokenError,
  resolveAllowedAlgorithms,
  resolveUserClaims,
  verifyIdToken,
} from "../src/lib/token";

describe("OIDC Token & Claims (JWKS Cryptographic Verification)", () => {
  const issuer = "https://auth.example.com";
  const clientId = "test-client-id";

  let privateKey: Awaited<ReturnType<typeof generateKeyPair>>["privateKey"];
  let publicJwk: JWK;
  let mlDsaPrivateKey: Awaited<ReturnType<typeof generateKeyPair>>["privateKey"] | undefined;
  let mlDsaPublicJwk: JWK | undefined;
  let server: http.Server;
  let baseUrl: string;
  let jwksUri: string;

  beforeAll(async () => {
    const pair = await generateKeyPair("RS256");
    privateKey = pair.privateKey;
    publicJwk = await exportJWK(pair.publicKey);
    publicJwk.kid = "test-key-1";
    publicJwk.use = "sig";
    publicJwk.alg = "RS256";

    try {
      const pqcPair = await generateKeyPair("ML-DSA-65");
      mlDsaPrivateKey = pqcPair.privateKey;
      mlDsaPublicJwk = await exportJWK(pqcPair.publicKey);
      mlDsaPublicJwk.kid = "test-pqc-key-1";
      mlDsaPublicJwk.use = "sig";
      mlDsaPublicJwk.alg = "ML-DSA-65";
    } catch {
      // Node.js < 24.7.0 / OpenSSL < 3.5 does not provide native ML-DSA primitives
      mlDsaPrivateKey = undefined;
      mlDsaPublicJwk = undefined;
    }

    server = http.createServer((request, response) => {
      if (request.url === "/.well-known/jwks.json") {
        response.writeHead(200, { "Content-Type": "application/json" });
        const keys = mlDsaPublicJwk ? [publicJwk, mlDsaPublicJwk] : [publicJwk];
        response.end(JSON.stringify({ keys }));
        return;
      }
      if (request.url === "/oauth/userinfo") {
        response.writeHead(200, { "Content-Type": "application/json" });
        response.end(JSON.stringify({ sub: "user-456", groups: ["admin"], name: "Alice" }));
        return;
      }
      if (request.url === "/oauth/userinfo-mismatch") {
        response.writeHead(200, { "Content-Type": "application/json" });
        response.end(JSON.stringify({ sub: "different-user-999" }));
        return;
      }
      if (request.url === "/oauth/userinfo-missing-sub") {
        response.writeHead(200, { "Content-Type": "application/json" });
        response.end(JSON.stringify({ name: "No Sub User", groups: ["admin"] }));
        return;
      }
      if (request.url === "/oauth/userinfo-envelope-spoof") {
        response.writeHead(200, { "Content-Type": "application/json" });
        response.end(
          JSON.stringify({
            sub: "user-456",
            iss: "https://spoofed.example.com",
            aud: "spoofed-client",
            nonce: "spoofed-nonce",
            groups: ["admin"],
          }),
        );
        return;
      }
      if (request.url === "/oauth/userinfo-non-object") {
        response.writeHead(200, { "Content-Type": "application/json" });
        response.end("null");
        return;
      }
      if (request.url === "/oauth/token-null") {
        response.writeHead(200, { "Content-Type": "application/json" });
        response.end("null");
        return;
      }
      if (request.url === "/oauth/token-missing-access") {
        response.writeHead(200, { "Content-Type": "application/json" });
        response.end(JSON.stringify({ token_type: "Bearer" }));
        return;
      }
      if (request.url === "/oauth/token-502-html") {
        response.writeHead(502, { "Content-Type": "text/html" });
        response.end("<html>Bad Gateway</html>");
        return;
      }
      response.writeHead(404);
      response.end();
    });

    await new Promise<void>((resolve) => {
      server.listen(0, "127.0.0.1", () => resolve());
    });
    const address = server.address() as { port: number };
    baseUrl = `http://127.0.0.1:${address.port}`;
    jwksUri = `${baseUrl}/.well-known/jwks.json`;
  });

  afterAll(async () => {
    await new Promise<void>((resolve) => {
      server.close(() => resolve());
    });
  });

  afterEach(() => {
    clearJwksCache();
    vi.restoreAllMocks();
  });

  async function signTestIdToken(
    claims: Record<string, unknown>,
    options: {
      exp?: number | string;
      nbf?: number;
      issuer?: string;
      audience?: string | string[];
    } = {},
  ): Promise<string> {
    const signer = new SignJWT(claims)
      .setProtectedHeader({ alg: "RS256", kid: "test-key-1" })
      .setIssuer(options.issuer ?? issuer)
      .setAudience(options.audience ?? clientId)
      .setIssuedAt();

    signer.setExpirationTime(options.exp === undefined ? "5m" : options.exp);

    if (options.nbf !== undefined) {
      signer.setNotBefore(options.nbf);
    }

    return signer.sign(privateKey);
  }

  describe("verifyIdToken", () => {
    it("should cryptographically verify a valid signed id_token via JWKS", async () => {
      const idToken = await signTestIdToken({
        sub: "user-456",
        email: "alice@example.com",
        nonce: "nonce-123",
      });

      const verified = await verifyIdToken({
        idToken,
        jwksUri,
        expectedIssuer: issuer,
        clientId,
        expectedNonce: "nonce-123",
      });

      expect(verified.sub).toBe("user-456");
      expect(verified.email).toBe("alice@example.com");
    });

    it("should reject an expired id_token with sso_token_expired", async () => {
      const expiredAt = Math.floor(Date.now() / 1000) - 300;
      const idToken = await signTestIdToken({ sub: "user-1" }, { exp: expiredAt });

      await expect(
        verifyIdToken({
          idToken,
          jwksUri,
          expectedIssuer: issuer,
          clientId,
        }),
      ).rejects.toMatchObject({ code: "sso_token_expired" });
    });

    it("should reject a future nbf id_token with sso_token_not_active", async () => {
      const futureNbf = Math.floor(Date.now() / 1000) + 300;
      const idToken = await signTestIdToken({ sub: "user-1" }, { nbf: futureNbf });

      await expect(
        verifyIdToken({
          idToken,
          jwksUri,
          expectedIssuer: issuer,
          clientId,
        }),
      ).rejects.toMatchObject({ code: "sso_token_not_active" });
    });

    it("should reject audience mismatch with sso_audience_mismatch", async () => {
      const idToken = await signTestIdToken({ sub: "user-1" }, { audience: "other-client" });

      await expect(
        verifyIdToken({
          idToken,
          jwksUri,
          expectedIssuer: issuer,
          clientId,
        }),
      ).rejects.toMatchObject({ code: "sso_audience_mismatch" });
    });

    it("should reject issuer mismatch with sso_issuer_mismatch", async () => {
      const idToken = await signTestIdToken(
        { sub: "user-1" },
        { issuer: "https://evil.example.com" },
      );

      await expect(
        verifyIdToken({
          idToken,
          jwksUri,
          expectedIssuer: issuer,
          clientId,
        }),
      ).rejects.toMatchObject({ code: "sso_issuer_mismatch" });
    });

    it("should reject nonce mismatch with sso_invalid_nonce", async () => {
      const idToken = await signTestIdToken({ sub: "user-1", nonce: "wrong-nonce" });

      await expect(
        verifyIdToken({
          idToken,
          jwksUri,
          expectedIssuer: issuer,
          clientId,
          expectedNonce: "expected-nonce",
        }),
      ).rejects.toMatchObject({ code: "sso_invalid_nonce" });
    });

    it("should reject tampered JWT signatures with sso_invalid_token", async () => {
      const idToken = await signTestIdToken({ sub: "user-1" });
      const parts = idToken.split(".");
      const tamperedPayload = Buffer.from(
        JSON.stringify({ sub: "admin-override", iss: issuer, aud: clientId }),
      ).toString("base64url");
      const tamperedJwt = `${parts[0]}.${tamperedPayload}.${parts[2]}`;

      await expect(
        verifyIdToken({
          idToken: tamperedJwt,
          jwksUri,
          expectedIssuer: issuer,
          clientId,
        }),
      ).rejects.toMatchObject({ code: "sso_invalid_token" });
    });

    it("should reject when jwks_uri is missing", async () => {
      const idToken = await signTestIdToken({ sub: "user-1" });

      await expect(
        verifyIdToken({
          idToken,
          jwksUri: undefined,
          expectedIssuer: issuer,
          clientId,
        }),
      ).rejects.toBeInstanceOf(OidcTokenError);
    });

    it("should reject multi-audience id_token without matching azp", async () => {
      const idToken = await signTestIdToken(
        { sub: "user-1" },
        { audience: [clientId, "other-client"] },
      );

      await expect(
        verifyIdToken({
          idToken,
          jwksUri,
          expectedIssuer: issuer,
          clientId,
        }),
      ).rejects.toMatchObject({ code: "sso_audience_mismatch" });
    });

    it("should accept multi-audience id_token when azp matches client_id", async () => {
      const idToken = await signTestIdToken(
        { sub: "user-1", azp: clientId },
        { audience: [clientId, "other-client"] },
      );

      const verified = await verifyIdToken({
        idToken,
        jwksUri,
        expectedIssuer: issuer,
        clientId,
      });
      expect(verified.azp).toBe(clientId);
    });

    it("should report verified JWS header metadata via onVerified", async () => {
      const idToken = await signTestIdToken({ sub: "user-1" });
      const onVerified = vi.fn();

      await verifyIdToken({
        idToken,
        jwksUri,
        expectedIssuer: issuer,
        clientId,
        onVerified,
      });

      expect(onVerified).toHaveBeenCalledWith({ alg: "RS256", kid: "test-key-1" });
    });

    it("should reject tokens signed with an algorithm excluded by allowedAlgorithms", async () => {
      const idToken = await signTestIdToken({ sub: "user-1" });

      await expect(
        verifyIdToken({
          idToken,
          jwksUri,
          expectedIssuer: issuer,
          clientId,
          allowedAlgorithms: ["ML-DSA-65"],
        }),
      ).rejects.toMatchObject({ code: "sso_invalid_token" });
    });

    it("should not invoke onVerified when post-signature claim validation fails", async () => {
      const idToken = await signTestIdToken({ sub: "user-1", nonce: "actual-nonce" });
      const onVerified = vi.fn();

      await expect(
        verifyIdToken({
          idToken,
          jwksUri,
          expectedIssuer: issuer,
          clientId,
          expectedNonce: "different-nonce",
          onVerified,
        }),
      ).rejects.toMatchObject({ code: "sso_invalid_nonce" });

      expect(onVerified).not.toHaveBeenCalled();
    });

    it("should verify post-quantum ML-DSA-65 id_tokens via JWKS when runtime supports ML-DSA", async (ctx) => {
      if (!mlDsaPrivateKey) {
        ctx.skip();
        return;
      }

      const pqcIdToken = await new SignJWT({
        sub: "pqc-user-1",
        email: "pqc@example.com",
        nonce: "pqc-nonce-1",
      })
        .setProtectedHeader({ alg: "ML-DSA-65", kid: "test-pqc-key-1" })
        .setIssuer(issuer)
        .setAudience(clientId)
        .setIssuedAt()
        .setExpirationTime("5m")
        .sign(mlDsaPrivateKey);

      const onVerified = vi.fn();
      const verifiedDefault = await verifyIdToken({
        idToken: pqcIdToken,
        jwksUri,
        expectedIssuer: issuer,
        clientId,
        expectedNonce: "pqc-nonce-1",
        onVerified,
      });

      expect(verifiedDefault.sub).toBe("pqc-user-1");
      expect(onVerified).toHaveBeenCalledWith({ alg: "ML-DSA-65", kid: "test-pqc-key-1" });

      const verifiedPqcOnly = await verifyIdToken({
        idToken: pqcIdToken,
        jwksUri,
        expectedIssuer: issuer,
        clientId,
        expectedNonce: "pqc-nonce-1",
        allowedAlgorithms: ["ML-DSA-65"],
      });

      expect(verifiedPqcOnly.sub).toBe("pqc-user-1");
    });
  });

  describe("resolveAllowedAlgorithms", () => {
    it("should include NIST FIPS 204 ML-DSA algorithms in the default allowlist", () => {
      const resolved = resolveAllowedAlgorithms();

      expect(resolved).toEqual([...DEFAULT_ALLOWED_ASYMMETRIC_ALGORITHMS]);
      expect(resolved).toContain("ML-DSA-44");
      expect(resolved).toContain("ML-DSA-65");
      expect(resolved).toContain("ML-DSA-87");
    });

    it("should normalize and deduplicate custom asymmetric allowlists", () => {
      expect(resolveAllowedAlgorithms([" ML-DSA-65 ", "ES256", "ML-DSA-65"])).toEqual([
        "ML-DSA-65",
        "ES256",
      ]);
    });

    it("should reject empty, none, and symmetric HS* algorithms", () => {
      expect(() => resolveAllowedAlgorithms([])).toThrow(OidcTokenError);
      expect(() => resolveAllowedAlgorithms(["none"])).toThrow(OidcTokenError);
      expect(() => resolveAllowedAlgorithms(["NONE"])).toThrow(OidcTokenError);
      expect(() => resolveAllowedAlgorithms(["HS256"])).toThrow(OidcTokenError);
      expect(() => resolveAllowedAlgorithms(["ES256", "hs512"])).toThrow(OidcTokenError);
      expect(() => resolveAllowedAlgorithms([" ".repeat(3)])).toThrow(OidcTokenError);
    });
  });

  describe("resolveUserClaims", () => {
    it("should merge userinfo claims when sub matches verified id_token sub", async () => {
      const idToken = await signTestIdToken({
        sub: "user-456",
        email: "alice@example.com",
      });

      const claims = await resolveUserClaims({
        idToken,
        accessToken: "mock-access-token",
        userinfoEndpoint: `${baseUrl}/oauth/userinfo`,
        jwksUri,
        expectedIssuer: issuer,
        clientId,
      });

      expect(claims.sub).toBe("user-456");
      expect(claims.groups).toEqual(["admin"]);
      expect(claims.name).toBe("Alice");
    });

    it("should reject with sso_subject_mismatch when userinfo sub differs from id_token sub", async () => {
      const idToken = await signTestIdToken({ sub: "user-456" });

      await expect(
        resolveUserClaims({
          idToken,
          accessToken: "mock-access-token",
          userinfoEndpoint: `${baseUrl}/oauth/userinfo-mismatch`,
          jwksUri,
          expectedIssuer: issuer,
          clientId,
        }),
      ).rejects.toMatchObject({ code: "sso_subject_mismatch" });
    });

    it("should reject if id_token is missing when expectedNonce is provided", async () => {
      await expect(
        resolveUserClaims({
          idToken: undefined,
          accessToken: "mock-access-token",
          userinfoEndpoint: `${baseUrl}/oauth/userinfo`,
          jwksUri,
          expectedIssuer: issuer,
          clientId,
          expectedNonce: "expected-nonce",
        }),
      ).rejects.toMatchObject({ code: "sso_invalid_nonce" });
    });

    it("should reject an id_token missing the required exp claim (SEC-07)", async () => {
      const tokenWithoutExp = await new SignJWT({ sub: "user-no-exp" })
        .setProtectedHeader({ alg: "RS256", kid: "test-key-1" })
        .setIssuer(issuer)
        .setAudience(clientId)
        .setIssuedAt()
        .sign(privateKey);

      await expect(
        verifyIdToken({
          idToken: tokenWithoutExp,
          jwksUri,
          expectedIssuer: issuer,
          clientId,
        }),
      ).rejects.toMatchObject({ code: "sso_invalid_token" });
    });

    it("should reject if sub is missing from claims", async () => {
      const idToken = await signTestIdToken({ email: "no-sub@example.com" });

      await expect(
        resolveUserClaims({
          idToken,
          accessToken: "mock-access-token",
          jwksUri,
          expectedIssuer: issuer,
          clientId,
        }),
      ).rejects.toMatchObject({ code: "sso_invalid_token" });
    });

    it("should reject with sso_subject_mismatch when userinfo omits sub", async () => {
      const idToken = await signTestIdToken({ sub: "user-456" });

      await expect(
        resolveUserClaims({
          idToken,
          accessToken: "mock-access-token",
          userinfoEndpoint: `${baseUrl}/oauth/userinfo-missing-sub`,
          jwksUri,
          expectedIssuer: issuer,
          clientId,
        }),
      ).rejects.toMatchObject({ code: "sso_subject_mismatch" });
    });

    it("should preserve verified id_token envelope claims when merging userinfo", async () => {
      const idToken = await signTestIdToken({ sub: "user-456", nonce: "nonce-ok" });

      const claims = await resolveUserClaims({
        idToken,
        accessToken: "mock-access-token",
        userinfoEndpoint: `${baseUrl}/oauth/userinfo-envelope-spoof`,
        jwksUri,
        expectedIssuer: issuer,
        clientId,
        expectedNonce: "nonce-ok",
      });

      expect(claims.iss).toBe(issuer);
      expect(claims.aud).toBe(clientId);
      expect(claims.nonce).toBe("nonce-ok");
      expect(claims.groups).toEqual(["admin"]);
    });

    it("should reject non-object userinfo payloads safely", async () => {
      await expect(
        resolveUserClaims({
          idToken: undefined,
          accessToken: "mock-access-token",
          userinfoEndpoint: `${baseUrl}/oauth/userinfo-non-object`,
          jwksUri,
          expectedIssuer: issuer,
          clientId,
        }),
      ).rejects.toMatchObject({ code: "sso_invalid_token" });
    });
  });

  describe("exchangeCodeForTokens", () => {
    it("should reject non-object JSON payloads from token endpoint", async () => {
      await expect(
        exchangeCodeForTokens({
          tokenEndpoint: `${baseUrl}/oauth/token-null`,
          code: "code-1",
          codeVerifier: "verifier-1",
          redirectUri: "http://localhost:3000/api/sso/callback",
          clientId,
        }),
      ).rejects.toThrow("non-object JSON payload");
    });

    it("should reject token responses missing access_token", async () => {
      await expect(
        exchangeCodeForTokens({
          tokenEndpoint: `${baseUrl}/oauth/token-missing-access`,
          code: "code-1",
          codeVerifier: "verifier-1",
          redirectUri: "http://localhost:3000/api/sso/callback",
          clientId,
        }),
      ).rejects.toThrow("missing 'access_token'");
    });

    it("should report HTTP status when non-OK token endpoint returns non-JSON error body", async () => {
      await expect(
        exchangeCodeForTokens({
          tokenEndpoint: `${baseUrl}/oauth/token-502-html`,
          code: "code-1",
          codeVerifier: "verifier-1",
          redirectUri: "http://localhost:3000/api/sso/callback",
          clientId,
        }),
      ).rejects.toThrow("Token exchange failed: HTTP 502");
    });
  });
});
