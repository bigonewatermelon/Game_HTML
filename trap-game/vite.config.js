import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { defineConfig } from "vite";

function distPathFromHtmlRef(distDir, ref) {
  return resolve(distDir, ref.replace(/^\.\//, "").replace(/^\//, ""));
}

function standaloneHtmlPlugin() {
  return {
    name: "trap-standalone-html",
    apply: "build",
    closeBundle() {
      const distDir = resolve(process.cwd(), "dist");
      const htmlPath = resolve(distDir, "index.html");
      let html = readFileSync(htmlPath, "utf8");

      html = html.replace(/<link rel="stylesheet" crossorigin href="([^"]+)">/g, (_tag, href) => {
        const css = readFileSync(distPathFromHtmlRef(distDir, href), "utf8");
        return `<style>\n${css}\n</style>`;
      });

      html = html.replace(/<script type="module" crossorigin src="([^"]+)"><\/script>/g, (_tag, src) => {
        const js = readFileSync(distPathFromHtmlRef(distDir, src), "utf8");
        return `<script type="module">\n${js}\n<\/script>`;
      });

      const outputPath = resolve(distDir, "David'Game.html");
      mkdirSync(dirname(outputPath), { recursive: true });
      writeFileSync(outputPath, html, "utf8");
    }
  };
}

export default defineConfig({
  base: "./",
  build: {
    outDir: "dist",
    emptyOutDir: true,
    assetsDir: "assets",
    modulePreload: {
      polyfill: false
    }
  },
  plugins: [standaloneHtmlPlugin()]
});
