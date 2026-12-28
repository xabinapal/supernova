import { test as base, expect } from "@playwright/test";
import { site } from "../../src/lib/site.ts";

export const localPages = [
  ...new Set([
    "/",
    ...site.navigation
      .map((item) => item.path)
      .filter((path) => path.startsWith("/") && !path.startsWith("//"))
      .map((path) => path.split(/[?#]/, 1)[0]),
  ]),
];

export const test = base.extend({
  page: async ({ page, baseURL }, use) => {
    if (!baseURL) throw new Error("Browser tests require a base URL");
    await page.route("**/*", async (route) => {
      if (new URL(route.request().url()).origin !== new URL(baseURL).origin)
        return route.abort();
      await route.continue();
    });
    await use(page);
  },
});
export { expect };
