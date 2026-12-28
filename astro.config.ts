import { defineConfig } from "astro/config";
import { createSiteConfig } from "./src/lib/site-config.ts";

export default defineConfig(createSiteConfig());
