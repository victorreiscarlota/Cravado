import { defineConfig, devices } from "@playwright/test";

// Browser tests: `pnpm test:e2e`. Against the local dev server by default (started if
// it isn't running), or any deployment with BASE_URL, e.g. a Vercel preview:
//   BASE_URL=https://cravado-xyz.vercel.app pnpm test:e2e
// Uses the installed Google Chrome, on a phone-sized screen and on a desktop one.
const baseURL = process.env.BASE_URL ?? "http://localhost:3000";

export default defineConfig({
  testDir: "tests/e2e",
  timeout: 90_000,
  expect: { timeout: 15_000 },
  fullyParallel: true,
  workers: process.env.CI ? 2 : 3,
  retries: process.env.CI ? 1 : 0,
  reporter: [["list"]],
  use: {
    baseURL,
    locale: "pt-BR",
    trace: "retain-on-failure",
    launchOptions: { args: ["--autoplay-policy=no-user-gesture-required"] },
  },
  projects: [
    { name: "phone", use: { ...devices["iPhone 14"], browserName: "chromium", channel: "chrome" } },
    { name: "desktop", use: { browserName: "chromium", channel: "chrome", viewport: { width: 1280, height: 900 } } },
  ],
  webServer: process.env.BASE_URL
    ? undefined
    : { command: "pnpm dev", url: baseURL, reuseExistingServer: true, timeout: 180_000 },
});
