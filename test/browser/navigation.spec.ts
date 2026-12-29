import AxeBuilder from "@axe-core/playwright";
import { documentationPath } from "../../src/data/documentation.ts";
import { site } from "../../src/lib/site.ts";
import { expect, test } from "./site-fixture";

const base =
  `/${(process.env.ASTRO_BASE_PATH || "").replace(/^\/+|\/+$/g, "")}`.replace(
    /\/$/,
    "",
  );
const secondary = site.navigation.find(
  (item) =>
    item.path.startsWith("/") &&
    !item.path.startsWith("//") &&
    item.path !== "/",
);
const groups: readonly {
  label: string;
  items: readonly { label: string; path: string }[];
}[] = site.navigationGroups;
const group = groups[0];

test("the header stays usable when navigation scripts fail", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.route("**/*.js", (route) => route.abort());
  await page.goto(`${base}/`);
  await expect(page.locator(".menu-toggle")).toBeHidden();
  await expect(
    page.locator("#menu-mobile nav").getByRole("link").first(),
  ).toBeVisible();
  for (const button of await page
    .locator('[data-site-search] > button, [data-cc="show-preferencesModal"]')
    .all()) {
    await expect(button).toBeDisabled();
  }
});

test("late webfonts do not reflow the heading or navigation", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 390, height: 844 });
  const fonts = Promise.withResolvers<void>();
  const requested: string[] = [];
  await page.route("**/*.woff2", async (route) => {
    requested.push(route.request().url());
    await fonts.promise;
    await route.fallback();
  });
  const boxes = () =>
    page
      .locator("header, main h1, main")
      .evaluateAll((nodes) =>
        nodes.map((node) => [node.clientWidth, node.clientHeight]),
      );
  try {
    await page.goto(`${base}/`, { waitUntil: "domcontentloaded" });
    const preloads = await page
      .locator('head link[as="font"]')
      .evaluateAll((links) =>
        links.map((node) => (node as HTMLLinkElement).href),
      );
    if (!preloads.length) {
      expect(requested).toEqual([]);
      return;
    }
    // Allow optional faces to reach their fallback before releasing the requests.
    await page.waitForTimeout(300);
    const before = await boxes();
    fonts.resolve();
    await page.evaluate(() => document.fonts.ready);
    await page.waitForLoadState("load");
    expect(await boxes()).toEqual(before);
    expect(requested).toEqual(expect.arrayContaining(preloads));
    expect(new Set(requested).size).toBe(requested.length);
  } finally {
    fonts.resolve();
  }
});

test("desktop navigation identifies the current page and follows a link", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(`${base}/`);
  const nav = page.getByRole("navigation", { name: "Main navigation" });
  const home = nav.locator(`:scope > a[href="${base}/"]`);
  if (await home.count())
    await expect(home).toHaveAttribute("aria-current", "page");
  if (secondary) {
    const link = nav.getByRole("link", { name: secondary.label, exact: true });
    const destination = new URL(`${base}${secondary.path}`, page.url()).href;
    await link.click();
    await expect(page).toHaveURL(destination);
    await expect(page.locator("main h1")).toBeVisible();
    if (!secondary.path.includes("#"))
      await expect(link).toHaveAttribute("aria-current", "page");
  }
});

test("desktop menus open on keyboard focus and Escape returns focus", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(`${base}/`);
  test.skip(!group?.items.length, "No navigation group is configured");
  const trigger = page.getByRole("button", { name: group?.label });
  for (
    let i = 0;
    i < 10 &&
    !(await trigger.evaluate((node) => node === document.activeElement));
    i++
  ) {
    await page.keyboard.press("Tab");
  }
  await expect(trigger).toBeFocused();
  await expect(trigger).toHaveAttribute("aria-expanded", "true");
  const firstItem = page
    .locator(".nav-dropdown")
    .getByRole("link", { name: group?.items[0]?.label });
  await expect(firstItem).toBeVisible();
  await page.keyboard.press("Tab");
  await expect(firstItem).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(trigger).toBeFocused();
  await expect(trigger).toHaveAttribute("aria-expanded", "false");
});

test("choosing a same-page link closes the desktop dropdown", async ({
  page,
}) => {
  const item = group?.items.find(({ path }) => /^\/(?!\/).*#./.test(path));
  if (!item) return test.skip(true, "No local section link is configured");

  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(`${base}${item.path.split("#")[0]}`);
  const trigger = page.getByRole("button", { name: group.label });
  await trigger.hover();
  await page
    .locator(".nav-dropdown")
    .getByRole("link", { name: item.label, exact: true })
    .click();
  await expect(page).toHaveURL(new URL(`${base}${item.path}`, page.url()).href);
  await expect(trigger).toHaveAttribute("aria-expanded", "false");
});

test("desktop menu trigger toggles its expanded state", async ({ page }) => {
  test.skip(!group, "No navigation group is configured");
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(`${base}/`);
  const trigger = page.getByRole("button", { name: group?.label });
  await trigger.focus();
  await expect(trigger).toHaveAttribute("aria-expanded", "true");
  await trigger.press("Enter");
  await expect(trigger).toHaveAttribute("aria-expanded", "false");
  await trigger.press("Enter");
  await expect(trigger).toHaveAttribute("aria-expanded", "true");
  await trigger.click();
  await expect(trigger).toHaveAttribute("aria-expanded", "false");
});

test("desktop dropdowns open on the first touch", async ({
  browser,
  baseURL,
}) => {
  test.skip(!group?.items.length, "No navigation group is configured");
  const context = await browser.newContext({
    baseURL,
    hasTouch: true,
    isMobile: true,
    viewport: { width: 1024, height: 768 },
  });
  try {
    const page = await context.newPage();
    await page.goto(`${base}/`);
    const trigger = page.getByRole("button", { name: group?.label });
    await trigger.tap();
    await expect(trigger).toHaveAttribute("aria-expanded", "true");
    await expect(page.locator(".nav-dropdown").first()).toBeVisible();
    await trigger.tap();
    await expect(trigger).toHaveAttribute("aria-expanded", "false");
    await trigger.tap();
    await expect(trigger).toHaveAttribute("aria-expanded", "true");
    await page.locator("main h1").tap();
    await expect(trigger).toHaveAttribute("aria-expanded", "false");
  } finally {
    await context.close();
  }
});

test("mobile menu traps focus, closes on Escape and restores focus", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 800 });
  await page.goto(`${base}/`);
  const toggle = page.getByRole("button", { name: "Open menu" });
  await toggle.click();
  await expect(page.getByRole("dialog", { name: "Menu" })).toBeVisible();
  await expect(page.locator("main")).toHaveAttribute("inert", "");
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  const nav = page.getByRole("navigation", { name: "Site navigation" });
  await expect(nav.locator("a:visible").first()).toBeFocused();
  const home = nav.locator(`:scope > ul > li > a[href="${base}/"]`);
  if (await home.count())
    await expect(home).toHaveCSS("text-decoration-line", "underline");
  const lastLink = nav.locator("a:visible").last();
  await lastLink.focus();
  await page.keyboard.press("Tab");
  await expect(
    page.getByRole("link", { name: `${site.name} home` }),
  ).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await expect(lastLink).toBeFocused();
  for (let i = 0; i < 8; i++) {
    await page.keyboard.press("Tab");
    expect(
      await page.evaluate(
        () => !!document.activeElement?.closest('[role="dialog"]'),
      ),
    ).toBe(true);
  }
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog", { name: "Menu" })).toHaveCount(0);
  await expect(page.locator("main")).not.toHaveAttribute("inert");
  await expect(toggle).toBeFocused();
});

for (const route of ["/", ...(documentationPath ? [documentationPath] : [])]) {
  test(`mobile navigation follows a section link on ${route}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`${base}${route}`);
    await page.evaluate(() => {
      const main = document.querySelector("main");
      const list = document.querySelector("#menu-mobile nav > ul");
      if (!main || !list) throw new Error("Site navigation is missing");
      const target = document.createElement("section");
      target.id = "navigation-test-target";
      target.style.marginTop = "150vh";
      target.textContent = "Navigation target";
      const button = document.createElement("button");
      button.textContent = "Continue at target";
      target.append(button);
      main.append(target);
      const item = document.createElement("li");
      const link = document.createElement("a");
      link.href = `${location.pathname}#navigation-test-target`;
      link.textContent = "Go to target";
      item.append(link);
      list.append(item);
    });
    await page.getByRole("button", { name: "Open menu" }).click();
    const nav = page.getByRole("navigation", { name: "Site navigation" });
    await expect(nav.locator("a:visible").first()).toBeFocused();
    const link = nav.getByRole("link", { name: "Go to target" });
    await link.focus();
    await expect(link).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/#navigation-test-target$/);
    await expect
      .poll(() =>
        page.locator("#navigation-test-target").evaluate((node) => {
          const top = node.getBoundingClientRect().top;
          return top >= 0 && top < window.innerHeight;
        }),
      )
      .toBe(true);
    await page.keyboard.press("Tab");
    await expect(
      page.getByRole("button", { name: "Continue at target" }),
    ).toBeFocused();
  });
}

test("mobile links opened separately restore menu focus and scroll", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(`${base}/`);
  const contentTop = await page.evaluate(() => {
    const main = document.querySelector("main");
    const list = document.querySelector("#menu-mobile nav > ul");
    if (!main || !list) throw new Error("Site navigation is missing");
    const spacer = document.createElement("div");
    spacer.style.height = "2000px";
    main.append(spacer);
    const top = main.offsetTop;
    window.scrollTo({ top: 800, behavior: "instant" });
    const item = document.createElement("li");
    const link = document.createElement("a");
    link.href = `${location.pathname}#navigation-test-target`;
    link.textContent = "Open target in a new tab";
    link.addEventListener("click", (event) => event.preventDefault(), {
      once: true,
    });
    item.append(link);
    list.append(item);
    return top;
  });
  await expect(page.locator(".site-header")).toHaveClass(/nav-compact/);
  expect(
    await page.evaluate(() => document.querySelector("main")?.offsetTop),
  ).toBe(contentTop);
  const scrollY = await page.evaluate(() => window.scrollY);
  expect(scrollY).toBe(800);
  const toggle = page.getByRole("button", { name: "Open menu" });
  const nav = page.getByRole("navigation", { name: "Site navigation" });
  const openMenu = async () => {
    const box = await toggle.boundingBox();
    if (!box) throw new Error("The mobile menu button is missing");
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    await expect(nav.locator("a:visible").first()).toBeFocused();
    // Back remembers the document position at the moment we follow a link.
    expect(await page.evaluate(() => window.scrollY)).toBe(scrollY);
  };
  await openMenu();
  const link = nav.getByRole("link", { name: "Open target in a new tab" });
  await link.focus();
  await link.dispatchEvent("click", { ctrlKey: true });
  await expect(toggle).toBeFocused();
  await expect(nav).toBeHidden();
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(scrollY);

  await openMenu();
  const home = page.locator("header .site-name");
  await home.evaluate((node) => node.setAttribute("target", "_blank"));
  const popup = page.waitForEvent("popup");
  await home.press("Enter");
  await (await popup).close();
  await expect(nav).toBeHidden();
  await expect(toggle).toBeFocused();
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(scrollY);

  await openMenu();
  const middlePopup = page.context().waitForEvent("page");
  await link.click({ button: "middle" });
  await (await middlePopup).close();
  await expect(toggle).toBeFocused();
  await expect(nav).toBeHidden();
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(scrollY);
});

test("resizing an open mobile menu restores the page", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 });
  await page.goto(`${base}/`);
  await page.getByRole("button", { name: "Open menu" }).click();
  await page.setViewportSize({ width: 1280, height: 800 });
  await expect(page.getByRole("dialog", { name: "Menu" })).toHaveCount(0);
  await expect(page.locator("main")).not.toHaveAttribute("inert", "");
  await expect(
    page.getByRole("navigation", { name: "Main navigation" }),
  ).toBeVisible();
});

for (const width of [375, 1280]) {
  test(`navigation remains usable without JavaScript at ${width}px`, async ({
    browser,
    baseURL,
  }) => {
    const context = await browser.newContext({
      javaScriptEnabled: false,
      viewport: { width, height: 800 },
      baseURL,
    });
    try {
      const page = await context.newPage();
      await page.goto(`${base}/`);
      const nav = page.locator("#menu-mobile nav");
      await expect(nav).toBeVisible();
      await expect(
        page.getByRole("navigation", { name: "Main navigation" }),
      ).toBeHidden();
      await expect(
        page.getByRole("button", { name: "Open menu" }),
      ).toBeHidden();
      const link = nav
        .locator('a[href^="/"]:not([href^="//"]):visible')
        .first();
      test.skip(
        !(await link.count()),
        "No local navigation link is configured",
      );
      const href = await link.getAttribute("href");
      if (!href)
        throw new Error("A navigation link is missing its destination");
      const destination = new URL(href, page.url()).href;
      await link.click();
      await expect(page).toHaveURL(destination);
      await expect(page.locator("main h1")).toBeVisible();
    } finally {
      await context.close();
    }
  });
}

test("header compacts while reading and expands at the top", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(`${base}/`);
  await page.evaluate(() => {
    const spacer = document.createElement("div");
    spacer.style.height = "2000px";
    document.querySelector("main")?.append(spacer);
  });
  const header = page.locator("header");
  const before = (await header.boundingBox())?.height;
  expect(before).toBeDefined();
  await page.evaluate(() => globalThis.scrollTo(0, 400));
  await expect(header).toHaveClass(/nav-compact/);
  await expect
    .poll(async () => (await header.boundingBox())?.height)
    .toBeLessThan(before ?? 0);
  await page.evaluate(() => globalThis.scrollTo(0, 0));
  await expect(header).not.toHaveClass(/nav-compact/);
});
