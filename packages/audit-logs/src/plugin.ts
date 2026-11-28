import type { CollectionConfig, Config, GlobalConfig, Plugin } from "payload";

import { createAuditLogsCollection } from "./collections/audit-logs";
import { createAuditAfterChangeHook } from "./hooks/after-change";
import { createAuditGlobalAfterChangeHook } from "./hooks/after-change-global";
import { createAuditAfterDeleteHook } from "./hooks/after-delete";
import { createAuditAfterLoginHook } from "./hooks/after-login";
import { createAuditAfterLogoutHook } from "./hooks/after-logout";
import { createPruneAuditLogsTask } from "./tasks/prune-task";
import type { AuditCollectionOptions, AuditPluginOptions } from "./types";

/**
Resolves monitored collections map from plugin options.

@param collections - Configured collections option.
@param availableCollections - All collections currently present in the configuration.
@param auditCollectionSlug - Slug of the audit collection itself to prevent self-auditing.
@returns Map of collection slug to its active {@link AuditCollectionOptions}.
*/
function resolveMonitoredCollections(
  collections: AuditPluginOptions["collections"],
  availableCollections: CollectionConfig[],
  auditCollectionSlug: string,
): Map<string, AuditCollectionOptions> {
  const map = new Map<string, AuditCollectionOptions>();

  if (Array.isArray(collections)) {
    for (const slug of collections) {
      if (slug !== auditCollectionSlug) {
        map.set(slug, {});
      }
    }
    return map;
  }

  if (collections && typeof collections === "object") {
    for (const [slug, options] of Object.entries(collections)) {
      if (slug === auditCollectionSlug || options === false) {
        continue;
      }
      map.set(slug, typeof options === "object" ? options : {});
    }
    return map;
  }

  // By default, monitor all collections present in the config, except the audit-logs collection itself
  for (const col of availableCollections) {
    if (col.slug !== auditCollectionSlug) {
      map.set(col.slug, {});
    }
  }

  return map;
}

/**
Resolves monitored globals map from plugin options.

@param globals - Configured globals option.
@param availableGlobals - All globals currently present in the configuration.
@returns Map of global slug to its active {@link AuditCollectionOptions}.
*/
function resolveMonitoredGlobals(
  globals: AuditPluginOptions["globals"],
  availableGlobals: GlobalConfig[],
): Map<string, AuditCollectionOptions> {
  const map = new Map<string, AuditCollectionOptions>();

  if (Array.isArray(globals)) {
    for (const slug of globals) {
      map.set(slug, {});
    }
    return map;
  }

  if (globals && typeof globals === "object") {
    for (const [slug, options] of Object.entries(globals)) {
      if (options === false) {
        continue;
      }
      map.set(slug, typeof options === "object" ? options : {});
    }
    return map;
  }

  // By default, monitor all globals present in the config
  for (const globalConfig of availableGlobals) {
    map.set(globalConfig.slug, {});
  }

  return map;
}

/**
Payload CMS Audit Trail and Activity Logging Plugin.

@remarks
Injects an immutable `audit-logs` collection into Payload CMS and attaches non-blocking
lifecycle hooks (`afterChange`, `afterDelete`, `afterLogin`, `afterLogout`) to track
administrative and document changes across collections and globals.

@param options - Configuration options for the audit plugin.
@returns A Payload {@link Plugin} function that transforms the incoming Payload configuration.

@example
```typescript
import { buildConfig } from 'payload';
import { auditPlugin } from './plugins/payload-plugin-audit-logs';

export default buildConfig({
  // ...
  plugins: [
    auditPlugin({
      collections: {
        'print-orders': { trackDiff: true },
        'filament-stock': { trackDiff: true },
      },
      globals: {
        'site-settings': { trackDiff: true },
      },
    }),
  ],
});
```

@public
*/
export const auditPlugin =
  (options: AuditPluginOptions = {}): Plugin =>
  (incomingConfig: Config): Config => {
    const {
      enabled = true,
      collectionSlug = "audit-logs",
      usersCollectionSlug = "users",
      trackAuth = true,
    } = options;

    if (!enabled) {
      return incomingConfig;
    }

    const initialCollections = incomingConfig.collections ? [...incomingConfig.collections] : [];
    const monitoredMap = resolveMonitoredCollections(
      options.collections,
      initialCollections,
      collectionSlug,
    );

    const transformedCollections = initialCollections.map((col): CollectionConfig => {
      const colOptions = monitoredMap.get(col.slug);
      const isMonitored = Boolean(colOptions);
      const isAuthCollection = col.slug === usersCollectionSlug && trackAuth;

      if (!isMonitored && !isAuthCollection) {
        return col;
      }

      const existingHooks = col.hooks || {};
      const newAfterChange = [...(existingHooks.afterChange || [])];
      const newAfterDelete = [...(existingHooks.afterDelete || [])];
      const newAfterLogin = [...(existingHooks.afterLogin || [])];
      const newAfterLogout = [...(existingHooks.afterLogout || [])];

      if (isMonitored && colOptions) {
        newAfterChange.push(
          createAuditAfterChangeHook(col.slug, {
            collectionOptions: colOptions,
            pluginOptions: options,
          }),
        );
        newAfterDelete.push(
          createAuditAfterDeleteHook(col.slug, {
            collectionOptions: colOptions,
            pluginOptions: options,
          }),
        );
      }

      if (isAuthCollection) {
        newAfterLogin.push(createAuditAfterLoginHook(col.slug, options));
        newAfterLogout.push(createAuditAfterLogoutHook(col.slug, options));
      }

      return {
        ...col,
        hooks: {
          ...existingHooks,
          afterChange: newAfterChange,
          afterDelete: newAfterDelete,
          ...(isAuthCollection && {
            afterLogin: newAfterLogin,
            afterLogout: newAfterLogout,
          }),
        },
      };
    });

    // Ensure the audit collection itself is registered once
    const hasAuditCollection = transformedCollections.some((col) => col.slug === collectionSlug);
    if (!hasAuditCollection) {
      transformedCollections.push(createAuditLogsCollection(options));
    }

    // Transform globals to track changes
    const initialGlobals = incomingConfig.globals ? [...incomingConfig.globals] : [];
    const monitoredGlobalsMap = resolveMonitoredGlobals(options.globals, initialGlobals);

    const transformedGlobals = initialGlobals.map((globalConfig): GlobalConfig => {
      const globalOptions = monitoredGlobalsMap.get(globalConfig.slug);
      if (!globalOptions) {
        return globalConfig;
      }

      const existingHooks = globalConfig.hooks || {};
      const newAfterChange = [
        ...(existingHooks.afterChange || []),
        createAuditGlobalAfterChangeHook(globalConfig.slug, {
          globalOptions,
          pluginOptions: options,
        }),
      ];

      return {
        ...globalConfig,
        hooks: {
          ...existingHooks,
          afterChange: newAfterChange,
        },
      };
    });

    // Register native Payload Jobs Queue task for audit log pruning
    const retention = options.retention;
    const isJobEnabled =
      retention?.job !== false &&
      (typeof retention?.job === "object" ? retention.job.enabled !== false : Boolean(retention));

    let updatedJobs = incomingConfig.jobs;

    if (isJobEnabled) {
      const pruneTask = createPruneAuditLogsTask(options);
      const existingJobs = incomingConfig.jobs || {};
      const existingTasks = existingJobs.tasks ? [...existingJobs.tasks] : [];

      const hasTask = existingTasks.some((task) => task.slug === pruneTask.slug);
      const tasks = hasTask ? existingTasks : [...existingTasks, pruneTask];

      updatedJobs = {
        ...existingJobs,
        tasks,
      };
    }

    return {
      ...incomingConfig,
      collections: transformedCollections,
      globals: transformedGlobals,
      ...(updatedJobs && { jobs: updatedJobs }),
    };
  };
