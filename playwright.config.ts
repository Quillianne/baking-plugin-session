import { tmpdir } from "node:os";
import { join } from "node:path";
import { defineConfig } from "@playwright/test";

// Each test has its own BakingCore, on its own port.
export default defineConfig({
  testDir: "test/browser",
  // Not here: BakingCore loads the plugin again when a file changes in its folder.
  outputDir: join(tmpdir(), "baking-session-results"),
  fullyParallel: true,
  timeout: 40_000,
  use: { viewport: { width: 1100, height: 800 }, locale: "en-GB" },
});
