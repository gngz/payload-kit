import { getPayload } from "payload";

import config from "./payload.config";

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

  const existingPosts = await payload.count({ collection: "posts" });
  if (existingPosts.totalDocs === 0) {
    await payload.create({
      collection: "posts",
      data: {
        title: "Bem-vindo ao Payload Kit",
        slug: "bem-vindo-ao-payload-kit",
        status: "published",
      },
    });
  }

  await payload.destroy();
}

await seed();
