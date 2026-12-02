import { randomBytes } from "node:crypto";
import { postgresAdapter } from "@payloadcms/db-postgres";
import { buildConfig, type Config, getPayload, type Payload } from "payload";

import { createIsolatedDatabase, dropIsolatedDatabase } from "./postgres.js";

/**
Options for creating an isolated Payload CMS instance backed by PostgreSQL.
*/
export interface CreateTestPayloadOptions extends Partial<Omit<Config, "db" | "secret">> {
  /**
  Override the base PostgreSQL URI used to provision the isolated database.
  */
  postgresUri?: string;
  /**
  Whether Drizzle should push the schema automatically on startup (defaults to `true`).
  */
  push?: boolean;
  /**
  Payload encryption secret (defaults to a deterministic test secret).
  */
  secret?: string;
}

/**
Handle returned by {@link createTestPayload}.
*/
export interface TestPayloadContext {
  /**
  Destroys the Payload instance and drops its isolated PostgreSQL database.
  */
  cleanup: () => Promise<void>;
  /**
  Connection URI of the isolated PostgreSQL database.
  */
  connectionString: string;
  /**
  Generated PostgreSQL database identifier.
  */
  databaseName: string;
  /**
  Live Payload Local API instance.
  */
  payload: Payload;
}

interface DestroyablePool {
  end: () => Promise<void>;
}

function getPostgresPool(payload: Payload): DestroyablePool | undefined {
  const db = payload.db as { pool?: unknown } | undefined;
  const pool = db?.pool;
  return typeof pool === "object" &&
    pool !== null &&
    "end" in pool &&
    typeof (pool as { end?: unknown }).end === "function"
    ? (pool as DestroyablePool)
    : undefined;
}

/**
Provisions a fresh PostgreSQL database on the Testcontainers server, builds a
Payload config, initializes a dedicated `Payload` instance, and returns a
`cleanup()` handle that tears both down.

Each call uses a unique Payload cache `key` so multiple tests in the same
Vitest worker never collide on Payload's internal singleton cache.

@param options Partial Payload config overrides (collections, globals, plugins, i18n, etc.).
@returns Active Payload instance along with database metadata and `cleanup()`.
*/
export async function createTestPayload(
  options: CreateTestPayloadOptions = {},
): Promise<TestPayloadContext> {
  const {
    postgresUri,
    push = true,
    secret = randomBytes(24).toString("hex"),
    ...configOverrides
  } = options;

  // `@payloadcms/drizzle` memoizes the last pushed schema at module scope and skips
  // pushing when a second test database uses an identical schema unless forced.
  if (push) {
    process.env.PAYLOAD_FORCE_DRIZZLE_PUSH = "true";
  }

  const { connectionString, databaseName } = await createIsolatedDatabase(postgresUri);

  let payload: Payload | undefined;
  let isCleanedUp = false;

  const cleanup = async (): Promise<void> => {
    if (isCleanedUp) {
      return;
    }
    isCleanedUp = true;

    try {
      if (payload) {
        const pool = getPostgresPool(payload);
        await payload.destroy();
        // `@payloadcms/drizzle`'s `destroy()` does not close the underlying pg.Pool.
        if (pool) {
          await pool.end();
        }
      }
    } finally {
      await dropIsolatedDatabase(databaseName, postgresUri);
    }
  };

  try {
    const config = await buildConfig({
      logger: {
        options: {
          level: "silent",
        },
      },
      telemetry: false,
      ...configOverrides,
      db: postgresAdapter({
        pool: {
          connectionString,
        },
        push,
      }),
      secret,
    });

    payload = await getPayload({
      config,
      key: databaseName,
    });

    return {
      cleanup,
      connectionString,
      databaseName,
      payload,
    };
  } catch (error) {
    await cleanup();
    throw error;
  }
}
