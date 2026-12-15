import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";
import { fillServiceWorker, precacheList } from "./src/precache";

/** Writes sw.js with every built file listed, so the game plays offline after one visit. */
function serviceWorker(): Plugin {
  return {
    name: "fsl-service-worker",
    apply: "build",
    generateBundle(_options, bundle) {
      const latest = JSON.parse(readFileSync("public/data/latest.json", "utf8")) as {
        file: string;
      };
      const files = precacheList(Object.keys(bundle), latest.file);
      const build = createHash("sha256")
        .update(files.join("\n"))
        .update(latest.file)
        .digest("hex")
        .slice(0, 12);
      const template = readFileSync("sw/sw.js", "utf8");
      this.emitFile({
        type: "asset",
        fileName: "sw.js",
        source: fillServiceWorker(template, build, files),
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), serviceWorker()],
  base: "./",
});
