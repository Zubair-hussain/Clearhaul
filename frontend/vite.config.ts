import react from "@vitejs/plugin-react";
import { loadEnv, type Plugin } from "vite";
import { defineConfig } from "vitest/config";

/** Fills in the public address, which canonical links and the sitemap need in full. */
function siteUrl(url: string): Plugin {
  return {
    name: "site-url",
    transformIndexHtml: (html) => html.replaceAll("%SITE_URL%", url),
    generateBundle() {
      this.emitFile({
        type: "asset",
        fileName: "robots.txt",
        source: `User-agent: *\nAllow: /\n\nSitemap: ${url}/sitemap.xml\n`,
      });
      this.emitFile({
        type: "asset",
        fileName: "sitemap.xml",
        source:
          '<?xml version="1.0" encoding="UTF-8"?>\n' +
          '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' +
          `<url><loc>${url}/</loc></url></urlset>\n`,
      });
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, ".", "");
  const vercelHost = env.VERCEL_PROJECT_PRODUCTION_URL;
  const url = env.VITE_SITE_URL || (vercelHost ? `https://${vercelHost}` : "http://localhost:5173");
  return {
    plugins: [react(), siteUrl(url.replace(/\/$/, ""))],
    worker: { format: "es" },
    build: { target: "es2022", chunkSizeWarningLimit: 1200 },
    server: { port: 5173, proxy: { "/api": "http://127.0.0.1:8000" } },
    preview: { port: 4173, proxy: { "/api": "http://127.0.0.1:8000" } },
    test: {
      globals: true,
      environment: "jsdom",
      // Shares jsdom start-up between files while keeping each file isolated.
      pool: "vmThreads",
      setupFiles: "./src/test/setup.ts",
      css: false,
      coverage: {
        provider: "v8",
        include: ["src/**/*.{ts,tsx}"],
        exclude: ["src/main.tsx", "src/test/**", "src/api/types.ts", "src/**/*.test.*"],
        reporter: ["text", "html"],
        thresholds: { statements: 90, branches: 90, functions: 90, lines: 90 },
      },
    },
  };
});
