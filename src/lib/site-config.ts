import { existsSync } from "node:fs";
import {
  glob,
  readdir,
  readFile,
  rename,
  unlink,
  writeFile,
} from "node:fs/promises";
import { join } from "node:path";
import { URL } from "node:url";
import sitemap from "@astrojs/sitemap";
import tailwindcss from "@tailwindcss/vite";
import type { AstroIntegration, AstroUserConfig } from "astro";
import { envField } from "astro/config";
import llmsTxt from "astro-llms-txt";
import { loadEnv } from "vite";
import { isNoindexPath, shouldNoindexBuild } from "./indexing.ts";
import { site } from "./site.ts";
import { withBase } from "./urls.ts";

async function prepareMarkdown(dir: URL, root: URL) {
  // Only link to generated pages. Downloads in public/ must stay byte-for-byte intact.
  const files = (await Array.fromAsync(glob("**/*.md", { cwd: dir }))).filter(
    (name) => !existsSync(join("public", name)),
  );
  const pages = new Map<string, string>();
  for (const name of files) {
    const url = new URL(name, root).href;
    pages.set(url.replace(/(?:\/index)?\.md$/, ""), url);
  }

  // Skip code examples and keep query strings and section anchors.
  const linkPages = (text: string) =>
    text.replace(
      /(`+)[\s\S]*?\1|\]\((https?:\/\/[^\s)?#]+?)\/?([?#][^\s)]*)?\)/g,
      (match, code, href, suffix = "") => {
        if (code) return match;
        const target = pages.get(href);
        return target ? `](${target}${suffix})` : match;
      },
    );

  for (const name of files) {
    const file = new URL(name, dir);
    const text = await readFile(file, "utf8");
    const linked = linkPages(text);
    if (linked !== text) await writeFile(file, linked);
  }
}

export function createSiteConfig(
  extraIntegrations: AstroIntegration[] = [],
): AstroUserConfig {
  const environment = loadEnv(
    process.env.NODE_ENV || "production",
    process.cwd(),
    "SITE_",
  );
  const noindex = shouldNoindexBuild(environment.SITE_NOINDEX);
  const base = process.env.ASTRO_BASE_PATH || "/";
  const origin = process.env.ASTRO_SITE_ORIGIN || site.origin;
  return {
    site: origin,
    base,
    outDir: process.env.ASTRO_OUTPUT_DIR || "./dist",
    output: "static",
    trailingSlash: "ignore",
    scopedStyleStrategy: "where",
    prefetch: false,
    devToolbar: { enabled: false },
    env: {
      schema: {
        PUBLIC_CLOUDFLARE_COOKIE: envField.boolean({
          context: "client",
          access: "public",
          default: false,
        }),
      },
    },
    image: {
      service: {
        entrypoint: "astro/assets/services/sharp",
        config: { jpeg: { mozjpeg: true } },
      },
    },
    integrations: [
      // Starlight installs a sitemap automatically when none is registered.
      sitemap({
        filter: (url) => !isNoindexPath(new URL(url).pathname, base),
      }),
      ...extraIntegrations,
      llmsTxt({ llmsFullTxt: false }),
      {
        name: "static-site-output",
        hooks: {
          "astro:build:done": async ({ dir }) => {
            const chunks = (await readdir(dir)).filter((file) =>
              /^sitemap-\d+\.xml$/.test(file),
            );
            if (chunks.length !== 1 || chunks[0] !== "sitemap-0.xml") {
              throw new Error(
                "Expected one sitemap file; check sitemap generation and the single-file limit",
              );
            }
            await rename(
              new URL("sitemap-0.xml", dir),
              new URL("sitemap.xml", dir),
            );
            await unlink(new URL("sitemap-index.xml", dir));
            await prepareMarkdown(dir, new URL(withBase("/", base), origin));

            const headers = new URL("_headers", dir);
            const prefix = base.replace(/^\/+|\/+$/g, "");
            let rules = await readFile(headers, "utf8");
            if (prefix)
              rules = rules.replace(/^\/_astro\//m, `/${prefix}/_astro/`);
            if (noindex) rules += "\n/*\n  X-Robots-Tag: noindex\n";
            await writeFile(headers, rules);
          },
        },
      },
    ],
    vite: {
      plugins: [tailwindcss()],
      build: { assetsInlineLimit: 0 },
    },
  };
}
