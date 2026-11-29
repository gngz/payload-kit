import { readFile } from "node:fs/promises";
import path from "node:path";
import process from "node:process";

import { cleanMdxForLlms } from "@/lib/llms";
import { source } from "@/lib/source";

export const dynamic = "force-static";

const CONTENT_DOCS_ROOT = path.resolve(process.cwd(), "content", "docs");

export function generateStaticParams() {
  return source.generateParams("slug", "lang").map(({ lang, slug }) => ({
    lang,
    slug: slug && slug.length > 0 ? [...slug.slice(0, -1), `${slug.at(-1)}.md`] : ["index.md"],
  }));
}

export async function GET(
  _request: Request,
  context: { params: Promise<{ lang: string; slug: string[] }> },
) {
  const { lang, slug } = await context.params;
  const lastSegment = slug.at(-1) ?? "";
  const docSlug =
    lastSegment === "index.md" && slug.length === 1
      ? []
      : [...slug.slice(0, -1), lastSegment.replace(/\.md$/, "")];

  const page = source.getPage(docSlug, lang);
  if (!page) {
    return new Response("Not Found", { status: 404 });
  }

  const resolvedPath = path.resolve(CONTENT_DOCS_ROOT, page.path);
  if (!resolvedPath.startsWith(`${CONTENT_DOCS_ROOT}${path.sep}`)) {
    return new Response("Not Found", { status: 404 });
  }

  try {
    const raw = await readFile(resolvedPath, "utf8");
    const body = cleanMdxForLlms(raw);
    const description = page.data.description ? `\n\n> ${page.data.description}` : "";
    const markdown = `# ${page.data.title}${description}\n\n${body}\n`;
    return new Response(markdown, {
      headers: {
        "Content-Type": "text/markdown; charset=utf-8",
      },
    });
  } catch {
    return new Response("Not Found", { status: 404 });
  }
}
