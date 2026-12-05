import { expect, test } from "@playwright/test";

const base =
  `/${(process.env.ASTRO_BASE_PATH || "").replace(/^\/+|\/+$/g, "")}`.replace(
    /\/$/,
    "",
  );
const origin = (process.env.ASTRO_SITE_ORIGIN || "https://example.com").replace(
  /\/$/,
  "",
);

test("Astro preview serves the home page and custom 404", async ({ page }) => {
  await page.route(/^https:\/\//, (route) => route.abort());

  const home = await page.goto(`${base}/`);
  expect(home?.status()).toBe(200);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Hello, world!",
  );
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
    "href",
    `${origin}${base}/`,
  );

  const missing = await page.goto(`${base}/nonexistent-preview-test-route/`);
  expect(missing?.status()).toBe(404);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Page not found.",
  );
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
    "content",
    "noindex,follow",
  );
  await expect(
    page.getByRole("link", { name: "Go to the home page" }),
  ).toHaveAttribute("href", `${base}/`);
});
