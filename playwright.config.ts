import { defineConfig } from "@playwright/test";
import { base } from "./test/paths.ts";

const port = Number(process.env.PLAYWRIGHT_PORT || "4329");
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error("PLAYWRIGHT_PORT must be a valid TCP port");
}
const baseURL = `http://127.0.0.1:${port}`;
const useCloudflare = !base && !process.env.ASTRO_OUTPUT_DIR;

export default defineConfig({
  testDir: "./test/browser",
  grep: process.env.CHECK_PROJECT_PATHS === "true" ? /@subpath/ : undefined,
  testIgnore:
    process.env.RUN_INTEGRATION_TESTS === "true"
      ? []
      : /integrations\.spec\.ts$/,
  use: { baseURL, trace: "retain-on-failure" },
  webServer: {
    command: useCloudflare
      ? `npm exec -- wrangler dev --local --ip 127.0.0.1 --port ${port} --inspector-port 0 --persist-to .tmp/wrangler --log-level warn --show-interactive-dev-session=false`
      : `npm run preview -- --host 127.0.0.1 --port ${port} --ignore-lock`,
    env: useCloudflare
      ? {
          WRANGLER_SEND_METRICS: "false",
          WRANGLER_WRITE_LOGS: "false",
          CLOUDFLARE_LOAD_DEV_VARS_FROM_DOT_ENV: "false",
          CLOUDFLARE_INCLUDE_PROCESS_ENV: "false",
        }
      : undefined,
    url: `${baseURL}${base}/`,
    reuseExistingServer: false,
  },
});
