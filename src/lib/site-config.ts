import { appendFile, readdir, rename, unlink } from "node:fs/promises";
import { URL } from "node:url";
import type { AstroIntegration, AstroUserConfig } from "astro";
import sitemap from "@astrojs/sitemap";
import tailwindcss from "@tailwindcss/vite";
import llmsTxt from "astro-llms-txt";
import { loadEnv } from "vite";
import { isNoindexPath, shouldNoindexBuild } from "./indexing.ts";
import { site } from "./site.ts";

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
  return {
    site: process.env.ASTRO_SITE_ORIGIN || site.origin,
    base,
    outDir: process.env.ASTRO_OUTPUT_DIR || "./dist",
    output: "static",
    trailingSlash: "ignore",
    scopedStyleStrategy: "where",
    prefetch: false,
    devToolbar: { enabled: false },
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
            if (noindex) {
              await appendFile(
                new URL("_headers", dir),
                "\n/*\n  X-Robots-Tag: noindex\n",
              );
            }
          },
        },
      },
      ...extraIntegrations,
      llmsTxt({ llmsFullTxt: false }),
    ],
    vite: {
      plugins: [tailwindcss()],
      build: { assetsInlineLimit: 0 },
    },
  };
}
