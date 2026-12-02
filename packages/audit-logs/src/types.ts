import type { Access, PayloadRequest } from "payload";

/**
Supported audit action types.
*/
export type AuditAction = "create" | "update" | "delete" | "login" | "logout";

/**
Representation of a field-level change between previous and current state.
*/
export type AuditFieldChange = {
  /**
  The value prior to the change.
  */
  before: unknown;
  /**
  The value following the change.
  */
  after: unknown;
};

/**
Map of field names to their respective before-and-after values.
*/
export type AuditDiff = Record<string, AuditFieldChange>;

/**
Configuration options for monitoring a specific collection.
*/
export interface AuditCollectionOptions {
  /**
  Whether to calculate and persist field-level diffs (`before` and `after`).
  
  @defaultValue `true`
  */
  trackDiff?: boolean;

  /**
  Whether to persist a complete snapshot of the document upon creation or deletion.
  
  @defaultValue `false`
  */
  trackSnapshot?: boolean;

  /**
  Specific fields to exclude from audit diffs and snapshots (e.g., sensitive attributes).
  */
  excludeFields?: string[];

  /**
  Explicit allowlist of fields to track. If provided, only changes to these fields are logged.
  */
  includeFields?: string[];
}

/**
Configuration options for the native Payload Jobs Queue pruning task.
*/
export interface AuditRetentionJobOptions {
  /**
  Whether to register the pruning task in Payload's Jobs Queue (`config.jobs.tasks`).
  
  @defaultValue `true`
  */
  enabled?: boolean;

  /**
  Unique task slug for the pruning task.
  
  @defaultValue `"pruneAuditLogs"`
  */
  taskSlug?: string;

  /**
  Optional cron expression for recurring scheduled execution (e.g., `'0 3 * * *'` for daily at 3am).
  */
  cron?: string;

  /**
  Target queue name for scheduled executions.
  
  @defaultValue `"default"`
  */
  queue?: string;

  /**
  Number of retries on task failure.
  
  @defaultValue `1`
  */
  retries?: number;
}

/**
Audit log retention and cleanup configuration.
*/
export interface AuditRetentionOptions {
  /**
  Maximum age in days before an audit record is eligible for pruning.
  E.g. `60` preserves logs for 60 days.
  
  @defaultValue `90`
  */
  days?: number;

  /**
  Maximum number of audit records to retain (oldest records beyond this count are purged).
  */
  maxRecords?: number;

  /**
  Configuration for the native Payload Jobs Queue task.
  Pass `true` or an object to enable the job task.
  
  @defaultValue `true`
  */
  job?: AuditRetentionJobOptions | boolean;
}

/**
Custom resolver function for extracting the client IP address from an incoming Payload request.

The returned value is automatically sanitized and validated as an IPv4/IPv6 address before being stored.
*/
export type AuditClientIpResolver = (req: PayloadRequest) => string | null | undefined;

/**
Options for configuring the Payload CMS Audit Plugin.
*/
export interface AuditPluginOptions {
  /**
  Whether the audit plugin is enabled.
  
  @defaultValue `true`
  */
  enabled?: boolean;

  /**
  The slug for the audit logs collection.
  
  @defaultValue `"audit-logs"`
  */
  collectionSlug?: string;

  /**
  The navigation group name or localized labels for the audit collection in the admin sidebar.
  If omitted, no group is assigned by default, allowing the consumer to customize or leave it ungrouped.
  */
  adminGroup?:
    | false
    | string
    | {
        en: string;
        pt: string;
        [key: string]: string;
      };

  /**
  The slug of the users collection containing authenticated administrators/users.
  
  @defaultValue `"users"`
  */
  usersCollectionSlug?: string;

  /**
  Collections to monitor for changes.
  
  Can be specified as a list of collection slugs (using default options),
  or as a record mapping collection slugs to collection-specific options.
  
  @example
  ```typescript
  collections: {
    orders: { trackDiff: true },
    inventory: { trackDiff: true },
    'users': { excludeFields: ['password', 'totpSecret'] },
  }
  ```
  */
  collections?: string[] | Record<string, AuditCollectionOptions | boolean>;

  /**
  Globals to monitor for changes (e.g. site settings).
  
  Can be specified as a list of global slugs (using default options),
  or as a record mapping global slugs to options.
  If omitted, all globals present in the configuration are monitored by default.
  
  @example
  ```typescript
  globals: {
    'site-settings': { trackDiff: true, trackSnapshot: true },
  }
  ```
  */
  globals?: string[] | Record<string, AuditCollectionOptions | boolean>;

  /**
  Whether to log authentication events (e.g., successful logins) on the users collection.
  
  @defaultValue `true`
  */
  trackAuth?: boolean;

  /**
  Global list of field names that should never be recorded in audit logs (passwords, salts, tokens).
  */
  globalExcludeFields?: string[];

  /**
  Whether to extract client metadata (IP address and User Agent) from the request.
  
  @defaultValue `true`
  */
  captureMetadata?: boolean;

  /**
  Custom function to resolve the client IP address from the incoming request.

  By default, `@payload-kit/audit-logs` inspects `x-forwarded-for` (first entry) and falls back
  to `x-real-ip`. Provider-specific headers such as `cf-connecting-ip` are not trusted by default;
  provide `resolveClientIp` to read them or to select a specific hop in multi-proxy topologies.

  @example
  ```typescript
  // Behind Cloudflare
  resolveClientIp: (req) => req.headers?.get("cf-connecting-ip") ?? undefined
  ```
  */
  resolveClientIp?: AuditClientIpResolver;

  /**
  Custom access control overrides for the audit logs collection and `/prune` endpoint.
  */
  access?: {
    /**
    Access control for reading audit logs. Defaults to users with the `"admin"` role.
    */
    read?: Access;
    /**
    Access control for deleting audit logs. Defaults to `() => false` (immutable).
    */
    delete?: Access;
    /**
    Access control for the `POST /api/<collectionSlug>/prune` endpoint.
    Defaults to users with the `"admin"` role.
    */
    prune?: (arguments_: { req: PayloadRequest }) => boolean | Promise<boolean>;
  };

  /**
  Historical log retention and pruning configuration, including native Payload Jobs Queue task integration.
  */
  retention?: AuditRetentionOptions;
}
