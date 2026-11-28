import { loader } from "fumadocs-core/source";
import { docs } from "fumadocs-mdx:collections/server";
import { BookOpen, Globe, KeyRound, Lock, ScrollText, ShieldCheck, Wrench } from "lucide-react";
import { createElement } from "react";

import { i18n } from "@/lib/i18n";

const ICONS = {
  BookOpen,
  Globe,
  KeyRound,
  Lock,
  ScrollText,
  ShieldCheck,
  Wrench,
} as const;

export const source = loader({
  baseUrl: "/docs",
  i18n,
  source: docs.toFumadocsSource(),
  icon(name) {
    if (!name || !Object.hasOwn(ICONS, name)) return;
    return createElement(ICONS[name as keyof typeof ICONS]);
  },
});
