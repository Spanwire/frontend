import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// The UI's unit tests: pages' hooks against a fake hub (tests/fake-hub.ts), components, the hub client and the station wire's fixtures.
export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL(".", import.meta.url)) } },
  test: {
    include: ["tests/**/*.test.ts"],
    // `vitest run --coverage` (CI) writes coverage/unit/lcov.info; its paths start at the repository's root (web/…), as Teamscale analyzes them.
    coverage: {
      provider: "v8",
      reporter: [["lcovonly", { projectRoot: ".." }], "text-summary"],
      reportsDirectory: "coverage/unit",
      include: ["{app,client,components,lib}/**/*.{ts,tsx}", "public/sw.js", "scripts/web-version.ts"],
      exclude: ["**/*.test.ts"],
    },
  },
});
