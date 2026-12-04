import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { exportJWK, generateKeyPair, SignJWT } from "jose";
import { type CollectionConfig, createLocalReq } from "payload";
import { afterEach, describe, expect, it } from "vitest";

import {
  createTestPayload,
  type TestPayloadContext,
} from "../../../internal/test-utils/src/index.js";
import {
  clearDiscoveryCache,
  clearJwksCache,
  ENDPOINT_AUTHORIZE_PATH,
  ENDPOINT_CALLBACK_PATH,
  oidcPlugin,
} from "../src/index.js";

interface MockIdpClaims {
  email: string;
  groups?: string[];
  name?: string;
  sub: string;
}

interface MockOidcServer {
  close: () => Promise<void>;
  issuer: string;
  setNextClaims: (claims: MockIdpClaims) => void;
  setNextNonce: (nonce: string) => void;
}

async function startMockOidcServer(
  options: { alg?: "RS256" | "ML-DSA-65" } = {},
): Promise<MockOidcServer> {
  const alg = options.alg ?? "RS256";
  const kid = alg === "RS256" ? "test-key-1" : "test-pqc-key-1";
  const { privateKey, publicKey } = await generateKeyPair(alg);
  const publicJwk = await exportJWK(publicKey);
  publicJwk.kid = kid;
  publicJwk.alg = alg;
  publicJwk.use = "sig";

  let nextClaims: MockIdpClaims = {
    sub: "oidc-user-1",
    email: "sso-user@example.com",
    name: "SSO User",
    groups: ["editors"],
  };
  let nextNonce = "";

  let issuer = "";

  const server: Server = createServer(async (req, res) => {
    const reqUrl = new URL(req.url ?? "/", issuer);

    if (reqUrl.pathname === "/.well-known/openid-configuration") {
      res.writeHead(200, { "content-type": "application/json" });
      res.end(
        JSON.stringify({
          issuer,
          authorization_endpoint: `${issuer}/authorize`,
          token_endpoint: `${issuer}/token`,
          jwks_uri: `${issuer}/jwks`,
          userinfo_endpoint: `${issuer}/userinfo`,
          response_types_supported: ["code"],
          subject_types_supported: ["public"],
          id_token_signing_alg_values_supported: [alg],
        }),
      );
      return;
    }

    if (reqUrl.pathname === "/jwks") {
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify({ keys: [publicJwk] }));
      return;
    }

    if (reqUrl.pathname === "/token" && req.method === "POST") {
      const idToken = await new SignJWT({
        email: nextClaims.email,
        email_verified: true,
        groups: nextClaims.groups,
        name: nextClaims.name,
        nonce: nextNonce,
      })
        .setProtectedHeader({ alg, kid })
        .setIssuer(issuer)
        .setSubject(nextClaims.sub)
        .setAudience("test-client-id")
        .setIssuedAt()
        .setExpirationTime("5m")
        .sign(privateKey);

      res.writeHead(200, { "content-type": "application/json" });
      res.end(
        JSON.stringify({
          access_token: "mock-access-token",
          token_type: "Bearer",
          expires_in: 300,
          id_token: idToken,
        }),
      );
      return;
    }

    res.writeHead(404);
    res.end();
  });

  await new Promise<void>((resolve) => {
    server.listen(0, "127.0.0.1", () => resolve());
  });

  const { port } = server.address() as AddressInfo;
  issuer = `http://127.0.0.1:${port}`;

  return {
    issuer,
    setNextClaims: (claims) => {
      nextClaims = claims;
    },
    setNextNonce: (nonce) => {
      nextNonce = nonce;
    },
    close: () =>
      new Promise<void>((resolve, reject) => {
        server.close((error) => {
          if (error) reject(error);
          else resolve();
        });
      }),
  };
}

function extractCookieHeader(response: Response): string {
  const setCookies = response.headers.getSetCookie();
  return setCookies.map((cookie) => cookie.split(";", 1)[0]).join("; ");
}

const USERS_COLLECTION: CollectionConfig = {
  slug: "users",
  auth: true,
  fields: [
    {
      name: "name",
      type: "text",
    },
    {
      name: "role",
      type: "select",
      options: ["admin", "editor", "viewer"],
      defaultValue: "viewer",
    },
  ],
};

describe("@payload-kit/oidc integration", () => {
  const contexts: TestPayloadContext[] = [];
  const servers: MockOidcServer[] = [];

  afterEach(async () => {
    clearDiscoveryCache();
    clearJwksCache();
    while (contexts.length > 0) {
      const ctx = contexts.pop();
      if (ctx) {
        await ctx.cleanup();
      }
    }
    while (servers.length > 0) {
      const idp = servers.pop();
      if (idp) {
        await idp.close();
      }
    }
  });

  it("completes authorize -> callback -> user provisioning -> Payload session auth", async () => {
    const idp = await startMockOidcServer();
    servers.push(idp);

    const ctx = await createTestPayload({
      collections: [USERS_COLLECTION],
      plugins: [
        oidcPlugin({
          issuer: idp.issuer,
          clientId: "test-client-id",
          clientSecret: "test-client-secret",
          redirectUri: "http://localhost:3000/api/auth/oidc/callback",
          autoCreateUser: true,
          roleMapping: {
            claim: "groups",
            defaultRole: "viewer",
            map: {
              editors: "editor",
              admins: "admin",
            },
          },
        }),
      ],
    });
    contexts.push(ctx);

    const authorizeEndpoint = ctx.payload.config.endpoints.find(
      (endpoint) => endpoint.path === ENDPOINT_AUTHORIZE_PATH,
    );
    const callbackEndpoint = ctx.payload.config.endpoints.find(
      (endpoint) => endpoint.path === ENDPOINT_CALLBACK_PATH,
    );
    expect(authorizeEndpoint).toBeDefined();
    expect(callbackEndpoint).toBeDefined();

    // 1. Call authorize endpoint
    const authorizeReq = await createLocalReq(
      { req: { url: "http://localhost:3000/api/auth/oidc/authorize?returnTo=/admin" } },
      ctx.payload,
    );
    const authorizeRes = await authorizeEndpoint!.handler(authorizeReq);
    expect(authorizeRes.status).toBe(302);

    const location = authorizeRes.headers.get("location");
    expect(location).toBeTruthy();
    const idpRedirect = new URL(location!);
    expect(idpRedirect.origin).toBe(idp.issuer);
    const state = idpRedirect.searchParams.get("state");
    const nonce = idpRedirect.searchParams.get("nonce");
    expect(state).toBeTruthy();
    expect(nonce).toBeTruthy();

    idp.setNextNonce(nonce!);
    const authorizeCookies = extractCookieHeader(authorizeRes);

    // 2. Call callback endpoint with valid code, state, and cookies
    const callbackReq = await createLocalReq(
      {
        req: {
          url: `http://localhost:3000/api/auth/oidc/callback?code=mock-auth-code&state=${encodeURIComponent(state!)}`,
          headers: new Headers({ cookie: authorizeCookies }),
        },
      },
      ctx.payload,
    );

    const callbackRes = await callbackEndpoint!.handler(callbackReq);
    expect(callbackRes.status).toBe(302);
    expect(callbackRes.headers.get("location")).toBe("/admin");

    // 3. Verify user was provisioned in PostgreSQL with mapped role
    const users = await ctx.payload.find({
      collection: "users",
      where: { email: { equals: "sso-user@example.com" } },
    });
    expect(users.totalDocs).toBe(1);
    expect(users.docs[0]?.role).toBe("editor");

    // 4. Verify the issued Payload session cookie authenticates via payload.auth()
    const sessionCookies = extractCookieHeader(callbackRes);
    const authResult = await ctx.payload.auth({
      headers: new Headers({ cookie: sessionCookies }),
    });
    expect(authResult.user?.email).toBe("sso-user@example.com");
  });

  it("rejects tampered state on callback", async () => {
    const idp = await startMockOidcServer();
    servers.push(idp);

    const ctx = await createTestPayload({
      collections: [USERS_COLLECTION],
      plugins: [
        oidcPlugin({
          issuer: idp.issuer,
          clientId: "test-client-id",
          clientSecret: "test-client-secret",
          redirectUri: "http://localhost:3000/api/auth/oidc/callback",
        }),
      ],
    });
    contexts.push(ctx);

    const callbackEndpoint = ctx.payload.config.endpoints.find(
      (endpoint) => endpoint.path === ENDPOINT_CALLBACK_PATH,
    );
    const callbackReq = await createLocalReq(
      {
        req: { url: "http://localhost:3000/api/auth/oidc/callback?code=abc&state=tampered.state" },
      },
      ctx.payload,
    );

    const callbackRes = await callbackEndpoint!.handler(callbackReq);
    expect(callbackRes.status).toBe(302);
    expect(callbackRes.headers.get("location")).toContain("error=");
  });

  it("links an existing user and syncs their mapped role on callback", async () => {
    const idp = await startMockOidcServer();
    servers.push(idp);

    idp.setNextClaims({
      sub: "oidc-existing-1",
      email: "existing@example.com",
      name: "Existing User",
      groups: ["admins"],
    });

    const ctx = await createTestPayload({
      collections: [USERS_COLLECTION],
      plugins: [
        oidcPlugin({
          issuer: idp.issuer,
          clientId: "test-client-id",
          clientSecret: "test-client-secret",
          redirectUri: "http://localhost:3000/api/auth/oidc/callback",
          autoCreateUser: false,
          roleMapping: {
            claim: "groups",
            defaultRole: "viewer",
            map: {
              admins: "admin",
              editors: "editor",
            },
          },
        }),
      ],
    });
    contexts.push(ctx);

    const existing = await ctx.payload.create({
      collection: "users",
      data: {
        email: "existing@example.com",
        password: "K9#mP2!vQ8$xL4@n",
        role: "viewer",
      },
    });

    const authorizeEndpoint = ctx.payload.config.endpoints.find(
      (endpoint) => endpoint.path === ENDPOINT_AUTHORIZE_PATH,
    );
    const callbackEndpoint = ctx.payload.config.endpoints.find(
      (endpoint) => endpoint.path === ENDPOINT_CALLBACK_PATH,
    );

    const authorizeReq = await createLocalReq(
      { req: { url: "http://localhost:3000/api/auth/oidc/authorize?returnTo=/admin" } },
      ctx.payload,
    );
    const authorizeRes = await authorizeEndpoint!.handler(authorizeReq);
    const idpRedirect = new URL(authorizeRes.headers.get("location")!);
    const state = idpRedirect.searchParams.get("state")!;
    const nonce = idpRedirect.searchParams.get("nonce")!;
    idp.setNextNonce(nonce);

    const callbackReq = await createLocalReq(
      {
        req: {
          url: `http://localhost:3000/api/auth/oidc/callback?code=mock-code&state=${encodeURIComponent(state)}`,
          headers: new Headers({ cookie: extractCookieHeader(authorizeRes) }),
        },
      },
      ctx.payload,
    );
    const callbackRes = await callbackEndpoint!.handler(callbackReq);
    expect(callbackRes.status).toBe(302);
    expect(callbackRes.headers.get("location")).toBe("/admin");

    const updated = await ctx.payload.findByID({
      collection: "users",
      id: existing.id,
    });
    expect(updated.role).toBe("admin");

    const count = await ctx.payload.count({ collection: "users" });
    expect(count.totalDocs).toBe(1);
  });

  it("respects runtime sso-settings global when SSO is disabled", async () => {
    const idp = await startMockOidcServer();
    servers.push(idp);

    const ctx = await createTestPayload({
      collections: [USERS_COLLECTION],
      plugins: [
        oidcPlugin({
          issuer: idp.issuer,
          clientId: "test-client-id",
          clientSecret: "test-client-secret",
          redirectUri: "http://localhost:3000/api/auth/oidc/callback",
          enableAdminSettingsGlobal: true,
        }),
      ],
    });
    contexts.push(ctx);

    await ctx.payload.updateGlobal({
      slug: "sso-settings",
      data: { enabled: false },
    });

    const authorizeEndpoint = ctx.payload.config.endpoints.find(
      (endpoint) => endpoint.path === ENDPOINT_AUTHORIZE_PATH,
    );
    const authorizeReq = await createLocalReq(
      { req: { url: "http://localhost:3000/api/auth/oidc/authorize" } },
      ctx.payload,
    );
    const authorizeRes = await authorizeEndpoint!.handler(authorizeReq);
    expect(authorizeRes.status).toBe(302);
    expect(authorizeRes.headers.get("location")).toContain("error=sso_disabled");
  });

  it("completes full PQC ML-DSA-65 authorize -> callback -> PostgreSQL provisioning -> session auth", async () => {
    const idp = await startMockOidcServer({ alg: "ML-DSA-65" });
    servers.push(idp);

    idp.setNextClaims({
      sub: "oidc-pqc-user-1",
      email: "pqc-user@example.com",
      name: "PQC User",
      groups: ["admins"],
    });

    const ctx = await createTestPayload({
      collections: [USERS_COLLECTION],
      plugins: [
        oidcPlugin({
          issuer: idp.issuer,
          clientId: "test-client-id",
          clientSecret: "test-client-secret",
          redirectUri: "http://localhost:3000/api/auth/oidc/callback",
          autoCreateUser: true,
          allowedAlgorithms: ["ML-DSA-65"],
          roleMapping: {
            claim: "groups",
            defaultRole: "viewer",
            map: {
              admins: "admin",
            },
          },
        }),
      ],
    });
    contexts.push(ctx);

    const authorizeEndpoint = ctx.payload.config.endpoints.find(
      (endpoint) => endpoint.path === ENDPOINT_AUTHORIZE_PATH,
    );
    const callbackEndpoint = ctx.payload.config.endpoints.find(
      (endpoint) => endpoint.path === ENDPOINT_CALLBACK_PATH,
    );

    const authorizeReq = await createLocalReq(
      { req: { url: "http://localhost:3000/api/auth/oidc/authorize?returnTo=/admin" } },
      ctx.payload,
    );
    const authorizeRes = await authorizeEndpoint!.handler(authorizeReq);
    expect(authorizeRes.status).toBe(302);

    const idpRedirect = new URL(authorizeRes.headers.get("location")!);
    const state = idpRedirect.searchParams.get("state")!;
    const nonce = idpRedirect.searchParams.get("nonce")!;
    idp.setNextNonce(nonce);

    const callbackReq = await createLocalReq(
      {
        req: {
          url: `http://localhost:3000/api/auth/oidc/callback?code=mock-pqc-code&state=${encodeURIComponent(state)}`,
          headers: new Headers({ cookie: extractCookieHeader(authorizeRes) }),
        },
      },
      ctx.payload,
    );
    const callbackRes = await callbackEndpoint!.handler(callbackReq);
    expect(callbackRes.status).toBe(302);
    expect(callbackRes.headers.get("location")).toBe("/admin");

    const users = await ctx.payload.find({
      collection: "users",
      where: { email: { equals: "pqc-user@example.com" } },
    });
    expect(users.totalDocs).toBe(1);
    expect(users.docs[0]?.role).toBe("admin");

    const authResult = await ctx.payload.auth({
      headers: new Headers({ cookie: extractCookieHeader(callbackRes) }),
    });
    expect(authResult.user?.email).toBe("pqc-user@example.com");
  });

  it("rejects classical RS256 id_tokens when allowedAlgorithms restricts to PQC only", async () => {
    const idp = await startMockOidcServer({ alg: "RS256" });
    servers.push(idp);

    const ctx = await createTestPayload({
      collections: [USERS_COLLECTION],
      plugins: [
        oidcPlugin({
          issuer: idp.issuer,
          clientId: "test-client-id",
          clientSecret: "test-client-secret",
          redirectUri: "http://localhost:3000/api/auth/oidc/callback",
          autoCreateUser: true,
          allowedAlgorithms: ["ML-DSA-65"],
        }),
      ],
    });
    contexts.push(ctx);

    const authorizeEndpoint = ctx.payload.config.endpoints.find(
      (endpoint) => endpoint.path === ENDPOINT_AUTHORIZE_PATH,
    );
    const callbackEndpoint = ctx.payload.config.endpoints.find(
      (endpoint) => endpoint.path === ENDPOINT_CALLBACK_PATH,
    );

    const authorizeReq = await createLocalReq(
      { req: { url: "http://localhost:3000/api/auth/oidc/authorize?returnTo=/admin" } },
      ctx.payload,
    );
    const authorizeRes = await authorizeEndpoint!.handler(authorizeReq);
    const idpRedirect = new URL(authorizeRes.headers.get("location")!);
    const state = idpRedirect.searchParams.get("state")!;
    const nonce = idpRedirect.searchParams.get("nonce")!;
    idp.setNextNonce(nonce);

    const callbackReq = await createLocalReq(
      {
        req: {
          url: `http://localhost:3000/api/auth/oidc/callback?code=mock-rs256-code&state=${encodeURIComponent(state)}`,
          headers: new Headers({ cookie: extractCookieHeader(authorizeRes) }),
        },
      },
      ctx.payload,
    );
    const callbackRes = await callbackEndpoint!.handler(callbackReq);
    expect(callbackRes.status).toBe(302);
    expect(callbackRes.headers.get("location")).toContain("error=sso_invalid_token");

    const count = await ctx.payload.count({ collection: "users" });
    expect(count.totalDocs).toBe(0);
  });
});
