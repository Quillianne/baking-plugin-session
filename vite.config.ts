import { readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { svelte } from "@sveltejs/vite-plugin-svelte";
import { defineConfig } from "vite";

const src = (path: string) => fileURLToPath(new URL(`src/${path}`, import.meta.url));

// `baking.json` refers to the names of these modules.
const elements = readdirSync(src("elements"), { withFileTypes: true })
  .filter((file) => file.isFile())
  .map(({ name }) => `elements/${name.replace(/\.ts$/, "")}`);

export default defineConfig(({ mode }) => {
  // The process: a single file for Node.js.
  if (mode === "logic") {
    return {
      ssr: { noExternal: true },
      build: {
        ssr: src("logic/main.ts"),
        target: "node22",
        outDir: "dist",
        emptyOutDir: false,
        rolldownOptions: { output: { entryFileNames: "main.js" } },
      },
    };
  }
  // The panel, and the elements for overlays.
  return {
    root: "src",
    base: "./",
    plugins: [svelte()],
    build: {
      target: "es2022",
      outDir: "../dist/web",
      emptyOutDir: true,
      license: { fileName: "licenses/code.md" },
      modulePreload: { polyfill: false },
      rolldownOptions: {
        // The app gives the SDK that matches its version.
        external: ["@bakingcore/sdk"],
        preserveEntrySignatures: "strict",
        input: {
          panel: src("panel.html"),
          settings: src("settings.html"),
          ...Object.fromEntries(elements.map((name) => [name, src(`${name}.ts`)])),
        },
        output: {
          paths: { "@bakingcore/sdk": "/sdk.js" },
          entryFileNames: ({ name }) =>
            name.startsWith("elements/") ? "[name].js" : "assets/[name]-[hash].js",
        },
      },
    },
  };
});
