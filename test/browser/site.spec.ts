import { glob } from "node:fs/promises";
import AxeBuilder from "@axe-core/playwright";
import { site } from "../../src/lib/site.ts";
import { base, expect, localPages, test } from "./site-fixture";

test("Cloudflare serves static pages and headers", async ({
  page,
  request,
}) => {
  test.skip(
    !!base || !!process.env.ASTRO_OUTPUT_DIR,
    "The local Worker uses the root build in dist",
  );
  const home = await page.goto("/");
  expect(home?.status()).toBe(200);
  expect(home?.headers()["x-content-type-options"]).toBe("nosniff");
  const asset = page
    .locator('link[href^="/_astro/"], script[src^="/_astro/"]')
    .first();
  const assetPath = await asset.evaluate(
    (node) => node.getAttribute("href") ?? node.getAttribute("src"),
  );
  if (!assetPath) throw new Error("A fingerprinted asset is missing");
  const assetResponse = await request.get(assetPath);
  expect(assetResponse.headers()["cache-control"]).toContain("immutable");
  const route = localPages.find((path) => path !== "/" && path.endsWith("/"));
  if (route) {
    const alias = await request.get(route.slice(0, -1), { maxRedirects: 0 });
    expect([301, 302, 307, 308]).toContain(alias.status());
    expect(new URL(alias.headers().location, page.url()).pathname).toBe(route);
  }
  const markdown = await Array.fromAsync(glob("**/*.md", { cwd: "dist" }));
  expect(markdown).toContain("index.md");
  for (const file of ["sitemap.xml", "llms.txt", ...markdown]) {
    const response = await request.get(`/${file}`, { maxRedirects: 0 });
    expect(response.status(), file).toBe(200);
    if (file !== "sitemap.xml") {
      const type = file.endsWith(".md") ? "text/markdown" : "text/plain";
      expect(response.headers()["content-type"], file).toBe(
        `${type}; charset=utf-8`,
      );
    }
  }
  const missing = await request.get("/missing-page/");
  expect(missing.status()).toBe(404);
  expect(await missing.text()).toContain("noindex");
});

for (const width of [320, 1440]) {
  for (const route of [...new Set([...localPages, "/404.html"])]) {
    test(`${route} is accessible and reflows at ${width}px`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.emulateMedia({
        reducedMotion: "reduce",
        colorScheme: width === 320 ? "dark" : "light",
      });
      await page.goto(`${base}${route}`);
      const results = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
        .analyze();
      expect(results.violations).toEqual([]);
      expect(
        await page.evaluate(
          () => globalThis.document.documentElement.scrollWidth,
        ),
      ).toBeLessThanOrEqual(width);
      if (width === 1440) {
        const reveal = page.locator(".reveal").first();
        if (await reveal.count())
          await expect(reveal).toHaveCSS("transform", "none");
        for (const link of await page
          .locator('main ul[role="list"] a.cta-link')
          .all()) {
          await expect(link).toHaveAccessibleName(/.+: .+/);
        }
      }
      const photo = page
        .locator(
          'main section[class~="@container"] > .container-content.grid img[srcset]',
        )
        .first();
      if (await photo.count()) {
        await photo.scrollIntoViewIfNeeded();
        await expect
          .poll(() =>
            photo.evaluate((img: HTMLImageElement) => {
              const candidates = img.srcset.split(",").map((entry) => {
                const [url, width] = entry.trim().split(/\s+/);
                return {
                  url: new URL(url, location.href).href,
                  width: Number.parseInt(width, 10),
                };
              });
              const selected = candidates.find(
                ({ url }) => url === img.currentSrc,
              );
              const required = Math.min(
                Math.ceil(img.getBoundingClientRect().width * devicePixelRatio),
                Math.max(...candidates.map(({ width }) => width)),
              );
              return !!selected && selected.width >= required;
            }),
          )
          .toBe(true);
      }
    });
  }
}

test("the skip link receives focus and missing pages return 404 @subpath", async ({
  page,
}) => {
  const home = await page.goto(`${base}/`);
  expect(home?.status()).toBe(200);
  await page.keyboard.press("Tab");
  await expect(
    page.getByRole("link", { name: site.skipLinkLabel }),
  ).toBeFocused();
  const missing = await page.goto(`${base}/missing-page`);
  expect(missing?.status()).toBe(404);
  await expect(page.locator("main h1")).toBeVisible();
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
    "content",
    "noindex,follow",
  );
});
