import config from "@payload-config";
import Link from "next/link";
import { getPayload } from "payload";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const payload = await getPayload({ config });

  const [siteSettings, postsResult] = await Promise.all([
    payload.findGlobal({ slug: "site-settings" }),
    payload.find({
      collection: "posts",
      where: { status: { equals: "published" } },
      sort: "-publishedAt",
      limit: 20,
    }),
  ]);

  const siteName =
    typeof siteSettings.siteName === "string" && siteSettings.siteName.length > 0
      ? siteSettings.siteName
      : "Payload Kit Blog";

  return (
    <main>
      <header
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "baseline",
          borderBottom: "1px solid #e5e7eb",
          paddingBottom: "1rem",
          marginBottom: "2rem",
        }}
      >
        <div>
          <h1 style={{ margin: 0 }}>{siteName}</h1>
          <p style={{ margin: "0.25rem 0 0", color: "#6b7280", fontSize: "0.9rem" }}>
            Blog de exemplo com @payload-kit (RBAC, OIDC, Audit Logs, Password Policy e PT-PT)
          </p>
        </div>
        <Link href="/admin" style={{ fontWeight: 600 }}>
          Abrir Admin →
        </Link>
      </header>

      {siteSettings.maintenanceMode ? (
        <p
          style={{
            background: "#fef3c7",
            border: "1px solid #f59e0b",
            borderRadius: "6px",
            padding: "0.75rem 1rem",
            marginBottom: "1.5rem",
          }}
        >
          Modo de manutenção ativo nas Definições do Site.
        </p>
      ) : null}

      {postsResult.docs.length === 0 ? (
        <p style={{ color: "#6b7280" }}>
          Ainda não existem artigos publicados. Corre{" "}
          <code>pnpm --filter @payload-kit/example seed</code> ou cria um artigo no{" "}
          <Link href="/admin">painel de administração</Link>.
        </p>
      ) : (
        <ul style={{ listStyle: "none", padding: 0, display: "grid", gap: "1.5rem" }}>
          {postsResult.docs.map((post) => (
            <li
              key={String(post.id)}
              style={{
                border: "1px solid #e5e7eb",
                borderRadius: "8px",
                padding: "1.25rem",
              }}
            >
              <h2 style={{ margin: "0 0 0.5rem" }}>
                <Link href={`/posts/${String(post.slug)}`} style={{ textDecoration: "none" }}>
                  {String(post.title)}
                </Link>
              </h2>
              {typeof post.excerpt === "string" && post.excerpt.length > 0 ? (
                <p style={{ margin: "0 0 0.75rem", color: "#374151" }}>{post.excerpt}</p>
              ) : null}
              <Link href={`/posts/${String(post.slug)}`} style={{ fontSize: "0.9rem" }}>
                Ler artigo →
              </Link>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
