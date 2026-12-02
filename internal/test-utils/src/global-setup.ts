import { PostgreSqlContainer } from "@testcontainers/postgresql";

import { TEST_POSTGRES_URI_ENV } from "./postgres.js";

const DEFAULT_POSTGRES_IMAGE = "postgres:17-alpine";

/**
Vitest global setup that starts a single PostgreSQL Testcontainer for the
integration test run and tears it down when all suites finish.

If `PAYLOAD_KIT_TEST_PG_URI` is already set in the environment, container
startup is skipped and the existing database server is reused.

@returns Teardown function that stops the started container, if any.
*/
export default async function setup(): Promise<() => Promise<void>> {
  const existingUri = process.env[TEST_POSTGRES_URI_ENV];
  if (existingUri) {
    return async () => {};
  }

  const image = process.env.PAYLOAD_KIT_POSTGRES_IMAGE ?? DEFAULT_POSTGRES_IMAGE;
  const container = await new PostgreSqlContainer(image).start();

  process.env[TEST_POSTGRES_URI_ENV] = container.getConnectionUri();

  return async () => {
    delete process.env[TEST_POSTGRES_URI_ENV];
    await container.stop();
  };
}
