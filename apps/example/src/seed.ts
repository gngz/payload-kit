import { getPayload } from "payload";

import config from "./payload.config";

const SEED_POSTS = [
  {
    title: "Bem-vindo ao Blog de Exemplo do Payload Kit",
    slug: "bem-vindo-ao-payload-kit",
    excerpt:
      "Explora os cinco plugins do @payload-kit a funcionar em conjunto numa app real de Payload CMS 3.",
    status: "published" as const,
    publishedAt: "2026-01-15T10:00:00.000Z",
    content:
      "Esta aplicação demonstra como combinar @payload-kit/rbac, @payload-kit/password-policy, @payload-kit/audit-logs, @payload-kit/oidc e @payload-kit/language-pt-pt num único projeto.\n\nInicia sessão no painel /admin como administrador ou editor para testar permissões, histórico de auditoria e a interface em Português Europeu.",
  },
  {
    title: "Controlo de Acesso com RBAC e Capabilities",
    slug: "controlo-de-acesso-rbac",
    excerpt:
      "Os leitores só veem artigos publicados, os editores criam e editam, e apenas administradores eliminam.",
    status: "published" as const,
    publishedAt: "2026-01-16T10:00:00.000Z",
    content:
      "A coleção de artigos usa o combinador `or()` do @payload-kit/rbac para permitir leitura pública de artigos publicados enquanto restringe rascunhos e operações de escrita por capability.",
  },
  {
    title: "Rascunho Interno (apenas visível no Admin)",
    slug: "rascunho-interno",
    excerpt: "Este artigo está em rascunho e não aparece no blog público.",
    status: "draft" as const,
    content:
      "Apenas utilizadores autenticados com permissão `posts:read` conseguem ver este rascunho.",
  },
];

async function seed(): Promise<void> {
  const payload = await getPayload({ config });

  const seedPassword = process.env.SEED_PASSWORD ?? "K9#mP2!vQ8$xL4@n";

  const existingAdmin = await payload.find({
    collection: "users",
    where: { email: { equals: "admin@example.com" } },
    limit: 1,
  });

  if (existingAdmin.totalDocs === 0) {
    await payload.create({
      collection: "users",
      data: {
        email: "admin@example.com",
        name: "Admin User",
        password: seedPassword,
        role: "admin",
      },
    });
  }

  const existingEditor = await payload.find({
    collection: "users",
    where: { email: { equals: "editor@example.com" } },
    limit: 1,
  });

  if (existingEditor.totalDocs === 0) {
    await payload.create({
      collection: "users",
      data: {
        email: "editor@example.com",
        name: "Editor User",
        password: seedPassword,
        role: "editor",
      },
    });
  }

  for (const post of SEED_POSTS) {
    const existing = await payload.find({
      collection: "posts",
      where: { slug: { equals: post.slug } },
      limit: 1,
    });
    if (existing.totalDocs === 0) {
      await payload.create({
        collection: "posts",
        data: post,
      });
    }
  }

  await payload.destroy();
}

await seed();
