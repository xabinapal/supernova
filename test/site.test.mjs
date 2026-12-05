import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { join, relative, resolve, sep } from "node:path";
import test from "node:test";
import { URL } from "node:url";
import { parse } from "parse5";

const base =
  `/${(process.env.ASTRO_BASE_PATH || "").replace(/^\/+|\/+$/g, "")}`.replace(
    /\/$/,
    "",
  );
const origin = (process.env.ASTRO_SITE_ORIGIN || "https://example.com").replace(
  /\/$/,
  "",
);
const dist = resolve("dist");

async function filesUnder(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const groups = await Promise.all(
    entries.map(async (entry) => {
      const path = join(directory, entry.name);
      return entry.isDirectory() ? filesUnder(path) : [path];
    }),
  );
  return groups.flat();
}

function walk(node) {
  return [node, ...(node.childNodes ?? []).flatMap(walk)];
}

function attr(node, name) {
  return node?.attrs?.find((attribute) => attribute.name === name)?.value;
}

function relativePath(root, path) {
  return relative(root, path).split(sep).join("/");
}

async function output(path) {
  return readFile(join(dist, path), "utf8");
}

test("the home page renders with canonical URL and styling", async () => {
  const html = await output("index.html");
  const nodes = walk(parse(html));
  const canonical = nodes.find(
    (node) => node.tagName === "link" && attr(node, "rel") === "canonical",
  );
  const robots = nodes.find(
    (node) => node.tagName === "meta" && attr(node, "name") === "robots",
  );
  const hasStyle = nodes.some(
    (node) =>
      node.tagName === "style" ||
      (node.tagName === "link" &&
        attr(node, "rel") === "stylesheet" &&
        attr(node, "href")?.startsWith(`${base}/_astro/`)),
  );

  assert.ok(html.includes("Hello, world!"));
  assert.equal(attr(canonical, "href"), `${origin}${base}/`);
  assert.equal(attr(robots, "content"), "index,follow");
  assert.ok(hasStyle);
});

test("the sitemap uses the configured public URL and excludes 404", async () => {
  const indexXml = await output("sitemap-index.xml");
  const sitemapXml = await output("sitemap-0.xml");

  assert.ok(indexXml.includes(`${origin}${base}/sitemap-0.xml`));
  assert.ok(sitemapXml.includes(`<loc>${origin}${base}/</loc>`));
  assert.ok(!sitemapXml.includes("404"));
});

test("the not-found page links to the home page and sets noindex", async () => {
  const html = await output("404.html");
  const nodes = walk(parse(html));
  const canonical = nodes.find(
    (node) => node.tagName === "link" && attr(node, "rel") === "canonical",
  );
  const robots = nodes.find(
    (node) => node.tagName === "meta" && attr(node, "name") === "robots",
  );

  assert.ok(html.includes("Page not found"));
  assert.ok(html.includes(`href="${base}/"`));
  assert.equal(attr(canonical, "href"), `${origin}${base}/404.html`);
  assert.equal(attr(robots, "content"), "noindex,follow");
});

test("all internal links, assets, and heading fragments resolve within the built artifact", async () => {
  const files = await filesUnder(dist);
  const filePaths = new Set(
    files.map((file) => `${base}/${relativePath(dist, file)}`),
  );
  const htmlFiles = files.filter((file) => file.endsWith(".html"));
  const pages = new Map(
    await Promise.all(
      htmlFiles.map(async (file) => {
        const pageRel = relativePath(dist, file);
        const pagePath = `${base}/${pageRel === "index.html" ? "" : pageRel.replace(/index\.html$/, "")}`;
        const nodes = walk(parse(await readFile(file, "utf8")));
        return [
          pagePath,
          {
            ids: new Set(nodes.map((node) => attr(node, "id")).filter(Boolean)),
            nodes,
          },
        ];
      }),
    ),
  );

  for (const [pagePath, { nodes }] of pages) {
    for (const node of nodes) {
      for (const attribute of ["href", "src", "poster"]) {
        const target = attr(node, attribute);
        if (!target) continue;
        if (node.tagName === "link" && attr(node, "rel") === "canonical") {
          continue;
        }
        const url = new URL(target, new URL(pagePath, origin));
        if (url.origin !== origin) continue;
        const pathname = decodeURIComponent(url.pathname);
        const page = pages.get(pathname) ?? pages.get(`${pathname}/`);
        if (page) {
          if (url.hash) {
            assert.ok(
              page.ids.has(decodeURIComponent(url.hash.slice(1))),
              `${pagePath} -> ${target}`,
            );
          }
        } else {
          assert.ok(filePaths.has(pathname), `${pagePath} -> ${target}`);
        }
      }
    }
  }
});
