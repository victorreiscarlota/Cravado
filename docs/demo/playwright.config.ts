import { defineConfig } from "@playwright/test";

// Records the README demo (docs/demo.mp4 and docs/demo.gif) from real practice rounds.
// Not part of the test suites. Run from the repo root, with the site running:
//   pnpm exec playwright test -c docs/demo
// BASE_URL picks another server (default http://localhost:3000). Needs ffmpeg on PATH.
export default defineConfig({
  testDir: ".",
  testMatch: "record.spec.ts",
  timeout: 600_000,
  workers: 1,
  reporter: [["list"]],
  outputDir: ".work/results",
  use: {
    baseURL: process.env.BASE_URL ?? "http://localhost:3000",
    browserName: "chromium",
    channel: "chrome",
    locale: "pt-BR",
    actionTimeout: 30_000,
  },
});
