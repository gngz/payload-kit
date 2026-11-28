import type { RbacPluginOptions } from "./types";

/**
Module-level storage holding the active RBAC configuration.
*/
const rbacRegistryState: {
  activeConfig?: RbacPluginOptions<string, string>;
} = {};

/**
Registers an RBAC configuration into the active runtime context.

@param config - The RBAC configuration options to activate.
*/
export function registerRbacConfig<
  TRole extends string = string,
  TCapability extends string = string,
>(config: RbacPluginOptions<TRole, TCapability>): void {
  rbacRegistryState.activeConfig = config as RbacPluginOptions<string, string>;
}

/**
Retrieves the currently registered RBAC configuration.

@returns The active configuration, or undefined if not yet configured.
*/
export function getRbacConfig<
  TRole extends string = string,
  TCapability extends string = string,
>(): RbacPluginOptions<TRole, TCapability> | undefined {
  return rbacRegistryState.activeConfig as RbacPluginOptions<TRole, TCapability> | undefined;
}

/**
Clears the active RBAC configuration. Primarily utilized in test suites to prevent leaks.
*/
export function resetRbacConfig(): void {
  rbacRegistryState.activeConfig = undefined;
}
