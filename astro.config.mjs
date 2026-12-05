import sitemap from "@astrojs/sitemap";
import { defineConfig } from "astro/config";

export default defineConfig({
  site: process.env.ASTRO_SITE_ORIGIN || "https://example.com",
  base: process.env.ASTRO_BASE_PATH || "/",
  output: "static",
  trailingSlash: "ignore",
  devToolbar: { enabled: false },
  integrations: [
    sitemap({
      filter: (page) => !page.endsWith("/404/") && !page.endsWith("/404.html"),
    }),
  ],
});
