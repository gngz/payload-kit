import { readFile } from "node:fs/promises";
import path from "node:path";
import process from "node:process";

import { BASE_PATH, SITE_URL } from "@/lib/site";
import { source } from "@/lib/source";

const CONTENT_DOCS_ROOT = path.resolve(process.cwd(), "content", "docs");

interface LlmsSection {
  title: string;
  pages: ReturnType<typeof source.getPages>;
}

const SECTION_ORDER: ReadonlyArray<{
  title: string;
  match: (slugs: string[]) => boolean;
}> = [
  {
    title: "Getting Started",
    match: (slugs) => slugs.length === 0 || slugs[0] === "installation",
  },
  {
    title: "Security and Access",
    match: (slugs) =>
      slugs[0] === "plugins" &&
      ["oidc", "rbac", "audit-logs", "password-policy"].includes(slugs[1] ?? ""),
  },
  {
    title: "Localization",
    match: (slugs) => slugs[0] === "plugins" && slugs[1] === "language-pt-pt",
  },
  {
    title: "Guides",
    match: (slugs) => slugs[0] === "guides",
  },
];

const PLUGIN_ORDER = ["oidc", "rbac", "audit-logs", "password-policy", "language-pt-pt"];

function getMarkdownUrl(slugs: string[]): string {
  const relativePath = slugs.length > 0 ? `${slugs.join("/")}.md` : "index.md";
  return `${SITE_URL}${BASE_PATH}/docs-md/en/${relativePath}`;
}

function comparePages(
  left: ReturnType<typeof source.getPages>[number],
  right: ReturnType<typeof source.getPages>[number],
): number {
  const leftSlugs = left.slugs;
  const rightSlugs = right.slugs;

  if (leftSlugs[0] === "plugins" && rightSlugs[0] === "plugins") {
    const leftPluginIndex = PLUGIN_ORDER.indexOf(leftSlugs[1] ?? "");
    const rightPluginIndex = PLUGIN_ORDER.indexOf(rightSlugs[1] ?? "");
    if (leftPluginIndex !== rightPluginIndex) {
      if (leftPluginIndex === -1) return 1;
      if (rightPluginIndex === -1) return -1;
      return leftPluginIndex - rightPluginIndex;
    }
  }

  return leftSlugs.length === rightSlugs.length
    ? leftSlugs.join("/").localeCompare(rightSlugs.join("/"))
    : leftSlugs.length - rightSlugs.length;
}

function getGroupedEnglishPages(): LlmsSection[] {
  const allPages = source.getPages("en");
  const assigned = new Set<string>();
  const sections: LlmsSection[] = [];

  for (const definition of SECTION_ORDER) {
    const matched = allPages
      .filter((page) => !assigned.has(page.url) && definition.match(page.slugs))
      .toSorted(comparePages);

    for (const page of matched) {
      assigned.add(page.url);
    }

    if (matched.length > 0) {
      sections.push({
        title: definition.title,
        pages: matched,
      });
    }
  }

  const remaining = allPages.filter((page) => !assigned.has(page.url)).toSorted(comparePages);
  if (remaining.length > 0) {
    sections.push({
      title: "Additional Documentation",
      pages: remaining,
    });
  }

  return sections;
}

function stripFrontmatter(raw: string): string {
  return raw.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n*/, "");
}

export function cleanMdxForLlms(raw: string): string {
  let content = stripFrontmatter(raw);

  // Convert <PackageInstall ... /> to a bash install/exec block regardless of attribute order or quotes
  content = content.replaceAll(/<PackageInstall\s+([\s\S]*?)\/>/g, (match, attributes: string) => {
    const packagesMatch = /\bpackages=(["'])([^"']+)\1/.exec(attributes);
    if (packagesMatch?.[2]) {
      return `\`\`\`bash\npnpm add ${packagesMatch[2]}\n\`\`\``;
    }

    const commandsMatch = /\bcommands=\{\s*\[([\s\S]*?)\]\s*\}/.exec(attributes);
    if (commandsMatch?.[1]) {
      const commands = commandsMatch[1]
        .matchAll(/(["'])([^"']+)\1/g)
        .map((entry) => `pnpm ${entry[2]}`)
        .toArray()
        .join("\n");
      if (commands) {
        return `\`\`\`bash\n${commands}\n\`\`\``;
      }
    }

    return match;
  });

  // Convert <Card ... /> to a markdown list item
  content = content.replaceAll(/^[ \t]*<Card\s+([\s\S]*?)\/>/gm, (_match, attributes: string) => {
    const title = /title="([^"]+)"/.exec(attributes)?.[1] ?? "";
    const href = /href="([^"]+)"/.exec(attributes)?.[1] ?? "";
    const description = /description="([^"]+)"/.exec(attributes)?.[1] ?? "";
    const absoluteHref = href.startsWith("/") ? `${SITE_URL}${href}` : href;
    return `- [${title}](${absoluteHref}): ${description}`;
  });

  // Convert <Callout title="..."> to a blockquote heading
  content = content.replaceAll(
    /<Callout[^>]*title="([^"]+)"[^>]*>/g,
    (_match, title: string) => `> **${title}**\n>`,
  );
  content = content.replaceAll(/<Callout[^>]*>/g, ">");
  content = content.replaceAll("</Callout>", "");

  // Convert <Tab value="..."> to a subheading
  content = content.replaceAll(
    /<Tab[^>]*value="([^"]+)"[^>]*>/g,
    (_match, value: string) => `#### ${value}`,
  );
  content = content.replaceAll("</Tab>", "");

  // Strip structural MDX wrappers
  content = content.replaceAll(/<\/?(?:Steps|Step|Cards|Tabs)(?:\s[^>]*)?>/g, "");

  // Collapse excess blank lines
  return content.replaceAll(/\n{3,}/g, "\n\n").trim();
}

export function buildLlmsTxt(): string {
  const sections = getGroupedEnglishPages();
  const lines: string[] = [
    "# payload-kit",
    "",
    "> Modular, type-safe ESM plugins for Payload CMS: OIDC SSO, RBAC, audit logs, password policy, and European Portuguese (pt-PT) translations.",
    "",
    `Full documentation in one file: ${SITE_URL}/llms-full.txt`,
    "",
    "Install the Agent Skill for Claude Code, Cursor, Codex, Antigravity, Copilot, or Windsurf:",
    "",
    "```bash",
    "npx skills add gngz/payload-kit",
    "```",
  ];

  for (const section of sections) {
    lines.push("", `## ${section.title}`, "");
    for (const page of section.pages) {
      const markdownUrl = getMarkdownUrl(page.slugs);
      const description = page.data.description ? `: ${page.data.description}` : "";
      lines.push(`- [${page.data.title}](${markdownUrl})${description}`);
    }
  }

  lines.push("");
  return lines.join("\n");
}

export async function buildLlmsFullTxt(): Promise<string> {
  const sections = getGroupedEnglishPages();
  const blocks: string[] = [
    [
      "# payload-kit Documentation",
      "",
      "> Complete English documentation for @payload-kit/* plugins for Payload CMS.",
      "",
      `Index: ${SITE_URL}/llms.txt`,
      "Agent Skill: `npx skills add gngz/payload-kit`",
    ].join("\n"),
  ];

  for (const section of sections) {
    for (const page of section.pages) {
      const resolvedPath = path.resolve(CONTENT_DOCS_ROOT, page.path);
      if (!resolvedPath.startsWith(`${CONTENT_DOCS_ROOT}${path.sep}`)) {
        continue;
      }

      const raw = await readFile(resolvedPath, "utf8");
      const body = cleanMdxForLlms(raw);
      const htmlUrl = `${SITE_URL}${page.url}`;
      const markdownUrl = getMarkdownUrl(page.slugs);

      blocks.push(
        [`# ${page.data.title}`, "", `URL: ${htmlUrl}`, `Markdown: ${markdownUrl}`, "", body].join(
          "\n",
        ),
      );
    }
  }

  return `${blocks.join("\n\n---\n\n")}\n`;
}
