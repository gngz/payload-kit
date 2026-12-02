import path from "node:path";
import { fileURLToPath } from "node:url";
import { auditPlugin } from "@payload-kit/audit-logs";
import { languagePtPtPlugin } from "@payload-kit/language-pt-pt";
import { oidcPlugin } from "@payload-kit/oidc";
import { passwordPolicyPlugin } from "@payload-kit/password-policy";
import { postgresAdapter } from "@payloadcms/db-postgres";
import { lexicalEditor } from "@payloadcms/richtext-lexical";
import { buildConfig } from "payload";

import { rbac } from "./access/rbac";
import { Posts } from "./collections/posts";
import { Users } from "./collections/users";
import { SiteSettings } from "./globals/site-settings";

const filename = fileURLToPath(import.meta.url);
const dirname = path.dirname(filename);

export default buildConfig({
  admin: {
    user: Users.slug,
    importMap: {
      baseDir: path.resolve(dirname),
    },
  },
  collections: [Users, Posts],
  globals: [SiteSettings],
  editor: lexicalEditor(),
  secret: process.env.PAYLOAD_SECRET ?? "",
  serverURL: process.env.NEXT_PUBLIC_SERVER_URL ?? "http://localhost:3000",
  typescript: {
    outputFile: path.resolve(dirname, "payload-types.ts"),
  },
  db: postgresAdapter({
    pool: {
      connectionString: process.env.DATABASE_URI ?? "",
    },
  }),
  plugins: [
    rbac.plugin(),
    passwordPolicyPlugin({ defaultLocale: "pt" }),
    auditPlugin({
      collections: {
        users: { trackDiff: true },
        posts: { trackDiff: true },
      },
      globals: {
        "site-settings": { trackDiff: true },
      },
    }),
    oidcPlugin({
      issuer: process.env.OIDC_ISSUER ?? "",
      clientId: process.env.OIDC_CLIENT_ID ?? "",
      clientSecret: process.env.OIDC_CLIENT_SECRET ?? "",
      enableAdminSettingsGlobal: true,
      autoCreateUser: true,
      roleMapping: {
        claim: "groups",
        defaultRole: "viewer",
        map: {
          admins: "admin",
          editors: "editor",
        },
      },
    }),
    languagePtPtPlugin(),
  ],
});
