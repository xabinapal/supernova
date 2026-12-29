import AxeBuilder from "@axe-core/playwright";
import { loadEnv } from "vite";
import { expect, localPages, test } from "./site-fixture";
const base = (process.env.ASTRO_BASE_PATH || "").replace(/\/$/, "");
const publicEnv = loadEnv(
  process.env.NODE_ENV || "production",
  process.cwd(),
  "PUBLIC_",
);
const configured = !!publicEnv.PUBLIC_GA_MEASUREMENT_ID;

test.use({ launchOptions: { ignoreDefaultArgs: ["--hide-scrollbars"] } });

for (const width of [390, 1440]) {
  test(`header and footer controls keep their space while scripts load at ${width}px`, async ({
    page,
  }) => {
    test.skip(
      process.env.RUN_INTEGRATION_TESTS !== "true",
      "Requires the non-delivering fixture build",
    );
    await page.emulateMedia({
      reducedMotion: "reduce",
      colorScheme: width === 390 ? "dark" : "light",
    });
    await page.setViewportSize({ width, height: 844 });
    await page.addInitScript(() =>
      Object.defineProperty(navigator, "webdriver", { get: () => false }),
    );
    const scripts = Promise.withResolvers<void>();
    await page.route("**/*.js", async (route) => {
      await scripts.promise;
      await route.fallback();
    });
    const footer = page.locator(
      '.site-footer [data-cc="show-preferencesModal"]',
    );
    const trigger = page.locator("[data-site-search] > button");
    const geometry = () =>
      page
        .locator(
          "header nav a:first-child, [data-site-search] > button, .menu-toggle, .site-footer, .site-footer [data-cc]",
        )
        .evaluateAll((nodes) =>
          nodes.map((node) => {
            const box = node.getBoundingClientRect();
            return [box.x, box.width, box.height];
          }),
        );
    try {
      await page.goto(`${base}/`, { waitUntil: "commit" });
      await expect(footer).toBeVisible();
      await expect(footer).toBeDisabled();
      if (await trigger.count()) {
        await expect(trigger).toBeVisible();
        await expect(trigger).toBeDisabled();
      }
      // The font set can wait for deferred scripts even after each face loads.
      await page.waitForFunction(() =>
        Array.from(document.fonts).every((face) => face.status !== "loading"),
      );
      const before = await geometry();
      scripts.resolve();
      await page.waitForLoadState("load");
      await expect(footer).toBeEnabled();
      if (await trigger.count()) await expect(trigger).toBeEnabled();
      expect(await geometry()).toEqual(before);
    } finally {
      scripts.resolve();
    }

    await page
      .locator('[data-cookie-consent] [data-role="necessary"]:visible')
      .click();
    await page.evaluate(() =>
      window.scrollTo({
        top: document.documentElement.scrollHeight,
        behavior: "instant",
      }),
    );
    await footer.focus();
    const position = () =>
      footer.evaluate((button) => [
        window.scrollY,
        button.getBoundingClientRect().y,
        document.body.clientWidth,
      ]);
    const before = await position();
    await page.keyboard.press("Enter");
    await expect(page.locator("html")).toHaveClass(/show--preferences/);
    const dialog = '[role="dialog"]:focus-within';
    await expect(page.locator(dialog)).toBeVisible();
    const contrast = await new AxeBuilder({ page })
      .include(dialog)
      .withRules(["color-contrast"])
      .analyze();
    expect(contrast.violations).toEqual([]);
    expect(await position()).toEqual(before);
    await page.keyboard.press("Escape");
    await expect(footer).toBeFocused();
    expect(await position()).toEqual(before);
  });
}

test("consent gates optional services and honors withdrawal", async ({
  page,
}) => {
  test.skip(
    !configured || process.env.RUN_INTEGRATION_TESTS !== "true",
    "Requires the non-delivering fixture build",
  );
  await page.addInitScript(() =>
    Object.defineProperty(navigator, "webdriver", { get: () => false }),
  );
  const requests: string[] = [];
  await page.route(
    /https:\/\/(?:[^/]+\.)?(?:google|googletagmanager|google-analytics)\.com\//,
    (route) => {
      requests.push(route.request().url());
      return route.abort();
    },
  );
  await page.context().addCookies([
    {
      name: "_ga_OTHERPROJECT",
      value: "other-project",
      domain: "127.0.0.1",
      path: "/",
    },
  ]);
  await page.goto(`${base}/`);
  const banner = page.getByRole("region", {
    name: "Cookie preferences",
  });
  const tag = page.locator(
    'script[src^="https://www.googletagmanager.com/gtag/js"]',
  );
  await expect(banner).toBeVisible();
  await expect(
    banner.getByRole("button", { name: "Accept all" }),
  ).not.toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  await expect(tag).toHaveCount(0);
  expect(requests).toEqual([]);
  await banner.getByRole("button", { name: "Reject optional" }).click();
  expect(
    (await page.context().cookies()).some(
      (cookie) => cookie.name === "_ga_OTHERPROJECT",
    ),
  ).toBe(true);
  await page.reload();
  await expect(banner).toBeHidden();
  const preferences = page.getByRole("dialog", { name: "Cookie preferences" });
  const open = () =>
    page
      .locator(".site-footer")
      .getByRole("button", { name: "Cookie preferences" })
      .click();
  await open();
  await preferences.getByRole("checkbox", { name: "Analytics" }).check();
  await preferences.getByRole("button", { name: "Save preferences" }).click();
  await expect(tag).toHaveCount(1);
  const config = await page.evaluate(() => {
    const queue: unknown[] = Reflect.get(window, "dataLayer") ?? [];
    const entry = queue.find(
      (item) => item && Reflect.get(item as object, "0") === "config",
    );
    return Reflect.get(entry as object, "2") as {
      cookie_path: string;
      cookie_prefix: string;
    };
  });
  expect(config.cookie_path).toBe(`${base}/`);
  expect(config.cookie_prefix).toBeTruthy();
  await page.context().addCookies(
    [`${config.cookie_prefix}_ga`, `${config.cookie_prefix}_ga_TEST12345`].map(
      (name) => ({
        name,
        value: "this-project",
        domain: new URL(page.url()).hostname,
        path: config.cookie_path,
      }),
    ),
  );
  await open();
  await preferences.getByRole("button", { name: "Reject optional" }).click();
  await expect(tag).toHaveCount(0);
  const cookies = await page.context().cookies();
  expect(cookies.some((cookie) => cookie.name === "_ga_OTHERPROJECT")).toBe(
    true,
  );
  expect(
    cookies.some((cookie) =>
      cookie.name.startsWith(`${config.cookie_prefix}_ga`),
    ),
  ).toBe(false);
});

test("consent changes synchronize across open tabs", async ({
  page,
  baseURL,
}) => {
  test.skip(
    !configured || process.env.RUN_INTEGRATION_TESTS !== "true",
    "Requires the non-delivering fixture build",
  );
  if (!baseURL) throw new Error("Browser tests require a base URL");
  const origin = new URL(baseURL).origin;
  await page
    .context()
    .route("**/*", (route) =>
      new URL(route.request().url()).origin === origin
        ? route.continue()
        : route.abort(),
    );
  await page
    .context()
    .addInitScript(() =>
      Object.defineProperty(navigator, "webdriver", { get: () => false }),
    );
  await page.goto(`${base}/`);
  const other = await page.context().newPage();
  try {
    await other.goto(page.url());
    const banner = (tab: typeof page) =>
      tab.getByRole("region", { name: "Cookie preferences" });
    const tag = (tab: typeof page) =>
      tab.locator('script[src*="googletagmanager"]');
    await expect(banner(other)).toBeVisible();
    const accepted = other.waitForEvent("load");
    await banner(page).getByRole("button", { name: "Accept all" }).click();
    await accepted;
    await expect(banner(other)).toBeHidden();
    await expect(tag(page)).toHaveCount(1);
    await expect(tag(other)).toHaveCount(1);

    let reloads = 0;
    page.on("load", () => reloads++);
    const withdrawn = page.waitForEvent("load");
    await other
      .locator(".site-footer")
      .getByRole("button", { name: "Cookie preferences" })
      .click();
    await other
      .getByRole("dialog", { name: "Cookie preferences" })
      .getByRole("button", { name: "Reject optional" })
      .click();
    await withdrawn;
    await expect(tag(page)).toHaveCount(0);
    await expect(tag(other)).toHaveCount(0);
    await page.waitForTimeout(300);
    expect(reloads).toBe(1);
  } finally {
    await other.close();
  }
});

test("mobile navigation keeps the consent banner out of its modal", async ({
  page,
}) => {
  test.skip(
    process.env.RUN_INTEGRATION_TESTS !== "true",
    "Requires the non-delivering fixture build",
  );
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() =>
    Object.defineProperty(navigator, "webdriver", { get: () => false }),
  );
  await page.goto(`${base}/`);
  const host = page.locator("[data-cookie-consent]");
  const banner = page.getByRole("region", { name: "Cookie preferences" });
  const menu = page.getByRole("dialog", { name: "Menu" });
  await expect(banner).toBeVisible();
  await page.getByRole("button", { name: "Open menu" }).click();
  await expect(menu).toBeVisible();
  await expect(host).toHaveAttribute("inert", "");
  await expect(banner).toBeHidden();
  await page.keyboard.press("Escape");
  await expect(menu).toBeHidden();
  await expect(host).not.toHaveAttribute("inert");
  await expect(banner).toBeVisible();
  await banner.getByRole("button", { name: "Manage preferences" }).click();
  const preferences = page.getByRole("dialog", { name: "Cookie preferences" });
  await expect(preferences).toBeVisible();
  await preferences.getByRole("checkbox", { name: "Analytics" }).check();
  await expect(menu).toBeHidden();
  await page.keyboard.press("Escape");
  await expect(preferences).toBeHidden();
  await expect(banner).toBeVisible();
});

test("a root site's consent does not authorize a project site", async ({
  page,
}) => {
  test.skip(
    process.env.RUN_INTEGRATION_TESTS !== "true" || !base,
    "Requires a project-path integration fixture",
  );
  await page.addInitScript(() =>
    Object.defineProperty(navigator, "webdriver", { get: () => false }),
  );
  const timestamp = new Date().toISOString();
  const value = encodeURIComponent(
    JSON.stringify({
      categories: ["necessary", "analytics"],
      revision: 1,
      consentId: "another-site",
      consentTimestamp: timestamp,
      lastConsentTimestamp: timestamp,
      services: {},
      languageCode: "en",
    }),
  );
  await page.context().addCookies(
    ["site_consent", "site_2f_consent"].map((name) => ({
      name,
      value,
      domain: "127.0.0.1",
      path: "/",
    })),
  );
  await page.goto(`${base}/`);
  await expect(
    page.getByRole("region", { name: "Cookie preferences" }),
  ).toBeVisible();
  await expect(page.locator('script[src*="googletagmanager"]')).toHaveCount(0);
});

test("consent and analytics are disabled until explicitly enabled", async ({
  page,
}) => {
  test.skip(
    publicEnv.PUBLIC_ENABLE_CONSENT === "true",
    "Consent is enabled in the fixture",
  );
  for (const route of localPages) {
    await page.goto(`${base}${route}`);
    await expect(
      page.locator('[data-cookie-consent], [data-cc="show-preferencesModal"]'),
    ).toHaveCount(0);
    await expect(page.locator('script[src*="googletagmanager"]')).toHaveCount(
      0,
    );
  }
});
