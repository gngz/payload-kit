import { or, readOnlyField } from "@payload-kit/rbac";
import type { CollectionConfig } from "payload";

import { rbac } from "../access/rbac";

export const Posts: CollectionConfig = {
  slug: "posts",
  admin: {
    useAsTitle: "title",
  },
  access: {
    create: rbac.requireCapability("posts:create"),
    read: or(rbac.requireCapability("posts:read"), () => ({
      status: { equals: "published" },
    })),
    update: rbac.requireCapability("posts:update"),
    delete: rbac.requireRole("admin"),
  },
  fields: [
    {
      name: "title",
      type: "text",
      required: true,
      label: { en: "Title", pt: "Título" },
    },
    {
      name: "slug",
      type: "text",
      required: true,
      unique: true,
      access: readOnlyField(),
    },
    {
      name: "excerpt",
      type: "textarea",
      label: { en: "Excerpt", pt: "Resumo" },
    },
    {
      name: "status",
      type: "select",
      defaultValue: "draft",
      options: [
        { label: { en: "Draft", pt: "Rascunho" }, value: "draft" },
        { label: { en: "Published", pt: "Publicado" }, value: "published" },
      ],
    },
    {
      name: "publishedAt",
      type: "date",
      label: { en: "Published At", pt: "Data de Publicação" },
    },
    {
      name: "content",
      type: "textarea",
      label: { en: "Content", pt: "Conteúdo" },
    },
  ],
};
