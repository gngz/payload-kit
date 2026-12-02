import { readOnlyField } from "@payload-kit/rbac";
import type { CollectionConfig } from "payload";

import { rbac } from "../access/rbac";

export const Posts: CollectionConfig = {
  slug: "posts",
  admin: {
    useAsTitle: "title",
  },
  access: {
    create: rbac.requireCapability("posts:create"),
    read: rbac.requireCapability("posts:read"),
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
      name: "status",
      type: "select",
      defaultValue: "draft",
      options: [
        { label: { en: "Draft", pt: "Rascunho" }, value: "draft" },
        { label: { en: "Published", pt: "Publicado" }, value: "published" },
      ],
    },
    {
      name: "slug",
      type: "text",
      access: readOnlyField(),
    },
    {
      name: "content",
      type: "richText",
      label: { en: "Content", pt: "Conteúdo" },
    },
  ],
};
