import { defineConfig } from "@playwright/test";

const port = Number(process.env.PLAYWRIGHT_PORT || "4329");
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error("PLAYWRIGHT_PORT must be a valid TCP port");
}
const baseURL = `http://127.0.0.1:${port}`;
const base =
  `/${(process.env.ASTRO_BASE_PATH || "").replace(/^\/+|\/+$/g, "")}`.replace(
    /\/$/,
    "",
  );

export default defineConfig({
  testDir: "./test/browser",
  testIgnore:
    process.env.RUN_INTEGRATION_TESTS === "true"
      ? []
      : /integrations\.spec\.ts$/,
  use: { baseURL, trace: "retain-on-failure" },
  webServer: {
    command: `npm run preview -- --host 127.0.0.1 --port ${port} --ignore-lock`,
    url: `${baseURL}${base}/`,
    reuseExistingServer: false,
  },
});
