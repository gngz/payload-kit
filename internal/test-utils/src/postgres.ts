import { randomBytes } from "node:crypto";
import { Client } from "pg";

/**
Environment variable holding the base PostgreSQL connection URI provided by
the Testcontainers global setup (or a developer override).
*/
export const TEST_POSTGRES_URI_ENV = "PAYLOAD_KIT_TEST_PG_URI";

const DATABASE_NAME_PATTERN = /^pk_test_[0-9a-f]{12}$/;

/**
Connection details for an isolated per-test PostgreSQL database.
*/
export interface IsolatedDatabase {
  /**
  Connection string pointing to the isolated database.
  */
  connectionString: string;
  /**
  Generated PostgreSQL database identifier.
  */
  databaseName: string;
}

/**
Resolves the base PostgreSQL URI from the test environment.

@param overrideUri Optional explicit URI that takes precedence over the environment variable.
@returns PostgreSQL connection URI for the admin/maintenance database.
*/
export function getBasePostgresUri(overrideUri?: string): string {
  const uri = overrideUri ?? process.env[TEST_POSTGRES_URI_ENV];
  if (!uri) {
    throw new Error(
      `Missing ${TEST_POSTGRES_URI_ENV}. Run integration tests with "pnpm test:integration" or set ${TEST_POSTGRES_URI_ENV} to a PostgreSQL connection URI.`,
    );
  }
  return uri;
}

/**
Replaces the database name in a PostgreSQL connection URI.

@param baseUri Base PostgreSQL connection URI.
@param databaseName Target database name.
@returns Connection URI targeting `databaseName`.
*/
export function buildDatabaseUri(baseUri: string, databaseName: string): string {
  const url = new URL(baseUri);
  url.pathname = `/${databaseName}`;
  return url.href;
}

/**
Creates a fresh isolated PostgreSQL database on the shared test server.

@param baseUri Optional override for the base PostgreSQL URI.
@returns The generated database name and its connection URI.
*/
export async function createIsolatedDatabase(baseUri?: string): Promise<IsolatedDatabase> {
  const adminUri = getBasePostgresUri(baseUri);
  const databaseName = `pk_test_${randomBytes(6).toString("hex")}`;

  const client = new Client({ connectionString: adminUri });
  await client.connect();
  try {
    await client.query(`CREATE DATABASE "${databaseName}"`);
  } finally {
    await client.end();
  }

  return {
    connectionString: buildDatabaseUri(adminUri, databaseName),
    databaseName,
  };
}

/**
Drops an isolated PostgreSQL database created by {@link createIsolatedDatabase}.

@param databaseName Generated database name matching `pk_test_<hex>`.
@param baseUri Optional override for the base PostgreSQL URI.
*/
export async function dropIsolatedDatabase(databaseName: string, baseUri?: string): Promise<void> {
  if (!DATABASE_NAME_PATTERN.test(databaseName)) {
    throw new Error(`Refusing to drop non-test database: "${databaseName}"`);
  }

  const adminUri = getBasePostgresUri(baseUri);
  const client = new Client({ connectionString: adminUri });
  await client.connect();
  try {
    await client.query(`DROP DATABASE IF EXISTS "${databaseName}" WITH (FORCE)`);
  } finally {
    await client.end();
  }
}
