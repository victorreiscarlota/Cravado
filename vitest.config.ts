import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const root = fileURLToPath(new URL(".", import.meta.url));

// Unit and logic tests: `pnpm test`. They also run before every production build
// (see "build" in package.json), so a failing test stops a deploy.
// Browser tests are separate: `pnpm test:e2e` (playwright.config.ts).
export default defineConfig({
  resolve: {
    alias: [
      { find: /^@\//, replacement: root },
      // The real package refuses to load outside a server bundle
      { find: /^server-only$/, replacement: `${root}tests/support/empty.ts` },
    ],
  },
  test: {
    include: ["tests/unit/**/*.test.ts", "tests/integration/**/*.test.ts"],
    environment: "node",
    restoreMocks: true,
    coverage: {
      provider: "v8",
      include: ["lib/rules/**/*.ts", "lib/daily.ts", "lib/format.ts", "lib/cloud.ts", "lib/ranking.ts", "lib/storage.ts", "app/api/**/*.ts"],
      reporter: ["text-summary", "text"],
      thresholds: { lines: 85, functions: 85, branches: 75, statements: 85 },
    },
  },
});
