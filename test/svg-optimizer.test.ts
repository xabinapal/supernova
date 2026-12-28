import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { join, resolve } from "node:path";
import test from "node:test";
import { build } from "astro";
import { svgoOptimizer } from "astro/config";
import { parse, serializeOuter, type DefaultTreeAdapterMap } from "parse5";
import sharp from "sharp";

// Exercise the selector adapter used by SVGO's default preset. The three
// rules select different elements, so broken selector handling changes pixels.
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 30 10" width="30" height="10">
  <style>
    .group > rect:first-child { fill: #ff0000 }
    .group > rect[data-preserve="yes"] { fill: #0000ff }
    .group > rect:last-child { fill: #008000 }
  </style>
  <g class="group">
    <rect x="0" width="10" height="10"/>
    <rect x="10" width="10" height="10" data-preserve="yes"/>
    <rect x="20" width="10" height="10"/>
  </g>
</svg>`;

async function pixels(input: string | Uint8Array) {
  const { data, info } = await sharp(Buffer.from(input))
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  assert.equal(info.width, 30);
  assert.equal(info.height, 10);
  return [5, 15, 25].map((x) => {
    const offset = (5 * info.width + x) * 4;
    return [...data.subarray(offset, offset + 4)];
  });
}

const expected = [
  [255, 0, 0, 255],
  [0, 0, 255, 255],
  [0, 128, 0, 255],
];

test("Astro's SVG optimizer preserves styled selector results", async () => {
  assert.deepEqual(await pixels(svg), expected);
  const optimized = await svgoOptimizer().optimize(svg, "fixture.svg");
  assert.deepEqual(await pixels(optimized), expected);
});

test("SVGO's CommonJS entry remains usable with the pinned Node version", async () => {
  const requireFromAstro = createRequire(import.meta.resolve("astro/config"));
  const { optimize } = requireFromAstro("svgo");
  const optimized = optimize(svg, { path: "fixture.svg" }).data;
  assert.deepEqual(await pixels(optimized), expected);
});

test("Astro builds an optimized SVG component under a project subpath", async () => {
  await mkdir(".tmp", { recursive: true });
  const root = await mkdtemp(resolve(".tmp/svg-build-"));
  try {
    await mkdir(join(root, "src/pages"), { recursive: true });
    await writeFile(join(root, "src/fixture.svg"), svg);
    await writeFile(
      join(root, "src/pages/index.astro"),
      '---\nimport Image from "../fixture.svg";\n---\n<html lang="en"><body><Image /><a href={import.meta.env.BASE_URL.replace(/\\/$/, "") + "/"}>Home</a></body></html>',
    );
    await build({
      root,
      site: "https://example.test",
      base: "/project",
      configFile: false,
      logLevel: "error",
      experimental: { svgOptimizer: svgoOptimizer() },
    });
    const document = parse(
      await readFile(join(root, "dist/index.html"), "utf8"),
    );
    type Node = DefaultTreeAdapterMap["node"];
    type Element = DefaultTreeAdapterMap["element"];
    const elements = (node: Node): Node[] => [
      node,
      ...("childNodes" in node ? node.childNodes.flatMap(elements) : []),
    ];
    const nodes = elements(document);
    const image = nodes.find(
      (node): node is Element => "tagName" in node && node.tagName === "svg",
    );
    assert.ok(image, "the built page renders its SVG component");
    let renderedSvg = serializeOuter(image);
    if (!image.attrs.some((attribute) => attribute.name === "xmlns")) {
      renderedSvg = renderedSvg.replace(
        "<svg",
        '<svg xmlns="http://www.w3.org/2000/svg"',
      );
    }
    assert.deepEqual(await pixels(renderedSvg), expected);
    const link = nodes.find(
      (node): node is Element => "tagName" in node && node.tagName === "a",
    );
    assert.equal(
      link?.attrs.find((attribute) => attribute.name === "href")?.value,
      "/project/",
    );
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
