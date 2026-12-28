import { glob } from "node:fs/promises";
import AxeBuilder from "@axe-core/playwright";
import { expect, localPages, test } from "./site-fixture";

const base = (process.env.ASTRO_BASE_PATH || "").replace(/\/$/, "");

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
      await page.emulateMedia({ reducedMotion: "reduce" });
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
    });
  }
}

test("navigation and the custom 404 work in the browser", async ({ page }) => {
  const home = await page.goto(`${base}/`);
  expect(home?.status()).toBe(200);
  await page.keyboard.press("Tab");
  await expect(
    page.getByRole("link", { name: "Skip to content" }),
  ).toBeFocused();
  const nav = page.getByRole("navigation", { name: "Main navigation" });
  const link = nav
    .locator(`:scope > a[href^="/"]:not([href^="//"]):not([href="${base}/"])`)
    .first();
  if (await link.count()) {
    const href = await link.getAttribute("href");
    if (!href) throw new Error("A navigation link is missing its destination");
    const destination = new URL(href, page.url()).href;
    await link.click();
    await expect(page).toHaveURL(destination);
    await expect(page.locator("main h1")).toBeVisible();
  }
  const missing = await page.goto(`${base}/missing-page/`);
  expect(missing?.status()).toBe(404);
  await expect(page.locator("main h1")).toBeVisible();
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
    "content",
    "noindex,follow",
  );
});

test("reveal content stays visible with reduced motion", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  for (const route of localPages) {
    await page.goto(`${base}${route}`);
    if (await page.locator(".reveal").count()) break;
  }
  const reveal = page.locator(".reveal").first();
  test.skip(
    !(await reveal.count()),
    "No reveal content is used by the configured pages",
  );
  await expect(reveal).toBeVisible();
  expect(
    await reveal.evaluate((node) => getComputedStyle(node).transform),
  ).toBe("none");
});

test("content-list links identify their destinations", async ({ page }) => {
  const rows = page.locator("main li").filter({
    has: page.locator("a.cta-link"),
  });
  for (const route of localPages) {
    await page.goto(`${base}${route}`);
    if (await rows.count()) break;
  }
  test.skip(!(await rows.count()), "No linked content list is in use");
  for (const row of await rows.all()) {
    const link = row.locator("a.cta-link").first();
    const description = await link.locator("..").evaluate((node) =>
      [...node.childNodes]
        .filter((child) => child.nodeType === Node.TEXT_NODE)
        .map((child) => child.textContent)
        .join("")
        .trim(),
    );
    const label = (await link.textContent())?.trim();
    expect(description).toBeTruthy();
    expect(label).toBeTruthy();
    await expect(link).toHaveAccessibleName(`${label}: ${description}`);
  }
});

test("shared content grids adapt to their available width", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const grid = page
    .locator("main section > .container-content.grid")
    .filter({ has: page.locator("img") })
    .first();
  for (const route of localPages) {
    await page.goto(`${base}${route}`);
    if (await grid.count()) break;
  }
  test.skip(!(await grid.count()), "No shared image and text grid is in use");
  const container = grid.locator("..");
  const columns = () =>
    grid.evaluate(
      (node) => getComputedStyle(node).gridTemplateColumns.split(" ").length,
    );
  await container.evaluate((node) => {
    node.style.width = "28rem";
  });
  await expect.poll(columns).toBe(1);
  await container.evaluate((node) => {
    node.style.width = "64rem";
  });
  await expect.poll(columns).toBe(2);
  await container.evaluate((node) => {
    node.style.width = "55rem";
  });
  const photo = grid.locator("img").first();
  await photo.scrollIntoViewIfNeeded();
  await expect
    .poll(() =>
      photo.evaluate((node) => {
        if (!(node instanceof HTMLImageElement)) return false;
        const candidates = node.srcset.split(",").map((entry) => {
          const [url, width] = entry.trim().split(/\s+/);
          return {
            url: new URL(url, location.href).href,
            width: Number.parseInt(width, 10),
          };
        });
        const selected = candidates.find(
          (candidate) => candidate.url === node.currentSrc,
        );
        const required = Math.min(
          Math.ceil(node.getBoundingClientRect().width * devicePixelRatio),
          Math.max(...candidates.map((candidate) => candidate.width)),
        );
        return !!selected && selected.width >= required;
      }),
    )
    .toBe(true);
});

test("global styles can override shared component styles", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  const hero = page.locator(".page-hero").first();
  for (const route of localPages) {
    await page.goto(`${base}${route}`);
    if (await hero.count()) break;
  }
  test.skip(!(await hero.count()), "No shared page hero is in use");
  await page.addStyleTag({ content: ".page-hero { padding-block: 0; }" });
  await expect(hero).toHaveCSS("padding-top", "0px");
  await expect(hero).toHaveCSS("padding-bottom", "0px");
});
