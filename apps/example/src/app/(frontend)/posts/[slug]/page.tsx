import config from "@payload-config";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getPayload } from "payload";

export const dynamic = "force-dynamic";

type Args = {
  params: Promise<{
    slug: string;
  }>;
};

export default async function PostPage({ params }: Args) {
  const { slug } = await params;
  const payload = await getPayload({ config });

  const result = await payload.find({
    collection: "posts",
    where: {
      and: [{ slug: { equals: slug } }, { status: { equals: "published" } }],
    },
    limit: 1,
  });

  const post = result.docs[0];
  if (!post) {
    notFound();
  }

  return (
    <main>
      <p style={{ marginBottom: "1.5rem" }}>
        <Link href="/">← Voltar aos artigos</Link>
      </p>
      <article>
        <h1 style={{ marginBottom: "0.5rem" }}>{String(post.title)}</h1>
        {typeof post.publishedAt === "string" ? (
          <p style={{ color: "#6b7280", fontSize: "0.9rem", marginBottom: "1.5rem" }}>
            Publicado em {new Date(post.publishedAt).toLocaleDateString("pt-PT")}
          </p>
        ) : null}
        {typeof post.content === "string" ? (
          <div style={{ lineHeight: 1.7, whiteSpace: "pre-wrap" }}>{post.content}</div>
        ) : null}
      </article>
    </main>
  );
}
