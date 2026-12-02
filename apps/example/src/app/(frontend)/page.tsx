import Link from "next/link";

export default function HomePage() {
  return (
    <main>
      <h1>Payload Kit — Example App</h1>
      <p>
        Reference Payload CMS 3 + Next.js 16 application configured with{" "}
        <code>@payload-kit/rbac</code>, <code>@payload-kit/password-policy</code>,{" "}
        <code>@payload-kit/audit-logs</code>, <code>@payload-kit/oidc</code>, and{" "}
        <code>@payload-kit/language-pt-pt</code>.
      </p>
      <p>
        <Link href="/admin">Open Payload Admin →</Link>
      </p>
    </main>
  );
}
