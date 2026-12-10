import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";
import { readFile } from "node:fs/promises";
import { componentTagger } from "lovable-tagger";
import { VitePWA } from "vite-plugin-pwa";

function tileMediaProxy(mode: string) {
  const target = loadEnv(mode, process.cwd()).VITE_SUPABASE_URL;
  return target ? {
    "^/media/tile-assets/(faculty|department)/[a-f0-9-]+\\.webp$": {
      target,
      changeOrigin: true,
      rewrite: (requestPath: string) => requestPath.replace(/^\/media/, "/storage/v1/object/public/avatars"),
    },
  } : undefined;
}

// Match Vite's generated graph so a new install downloads the shell and offline
// library without warming unrelated routes or optional tools in the background.
async function offlinePrecache(entries: { url: string; revision?: string | null }[]) {
  type Chunk = { file: string; css?: string[]; imports?: string[]; assets?: string[] };
  const chunks = JSON.parse(await readFile("dist/.vite/manifest.json", "utf8")) as Record<string, Chunk>;
  const files = new Set(["index.html", "favicon.ico", "robots.txt", "pdfnest-logo.png"]);
  const visited = new Set<string>();
  const include = (key: string) => {
    if (visited.has(key)) return;
    visited.add(key);
    const chunk = chunks[key];
    if (!chunk) throw new Error(`Missing offline entry in Vite manifest: ${key}`);
    for (const file of [chunk.file, ...(chunk.css ?? []), ...(chunk.assets ?? [])]) files.add(file);
    chunk.imports?.forEach(include);
  };
  ["index.html", "src/pages/Index.tsx", "src/components/PdfReadingViewer.tsx"].forEach(include);
  return { manifest: entries.filter(({ url }) =>
    files.has(url) || url.startsWith("faculty-backgrounds/") || /^assets\/pdf\.worker.*\.mjs$/.test(url)) };
}

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => ({
  server: {
    host: "0.0.0.0",
    port: 3000,
    proxy: tileMediaProxy(mode),
  },
  plugins: [
    react(),
    mode === "development" && componentTagger(),
    VitePWA({
      registerType: "autoUpdate",
      includeAssets: ["favicon.ico", "robots.txt"],
      manifest: {
        name: "PDF Nest - Organize Your PDFs",
        short_name: "PDF Nest",
        description: "Upload, categorize, and manage your PDF documents effortlessly",
        theme_color: "#ef4444",
        background_color: "#ffffff",
        display: "standalone",
        scope: "/",
        start_url: "/",
        icons: [
          {
            src: "/icon-192.png",
            sizes: "192x192",
            type: "image/png",
          },
          {
            src: "/icon-512.png",
            sizes: "512x512",
            type: "image/png",
          },
          {
            src: "/icon-512.png",
            sizes: "512x512",
            type: "image/png",
            purpose: "any maskable",
          },
        ],
      },
      workbox: {
        cleanupOutdatedCaches: true,
        globPatterns: ["**/*.{js,mjs,css,html}", "faculty-backgrounds/*.webp", "pdfnest-logo.png"],
        manifestTransforms: [offlinePrecache],
        skipWaiting: true,
        navigateFallbackDenylist: [/^\/~oauth/],
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
        runtimeCaching: [
          {
            urlPattern: ({ url, sameOrigin }) => sameOrigin && /^\/assets\/[^/]+-[A-Za-z0-9_-]+\.(?:js|mjs|css)$/.test(url.pathname),
            handler: "CacheFirst",
            options: {
              cacheName: "pdfnest-versioned-assets",
              expiration: { maxEntries: 80, maxAgeSeconds: 30 * 24 * 60 * 60 },
              cacheableResponse: { statuses: [200] },
            },
          },
          {
            urlPattern: ({ url, sameOrigin }) => sameOrigin && /^\/media\/tile-assets\/(faculty|department)\/[a-f0-9-]+\.webp$/.test(url.pathname),
            handler: "CacheFirst",
            options: {
              cacheName: "pdfnest-public-tile-images",
              expiration: { maxEntries: 60, maxAgeSeconds: 30 * 24 * 60 * 60 },
              cacheableResponse: { statuses: [200] },
            },
          },
          {
            // Only anonymous catalog responses can share a cache across sessions.
            urlPattern: ({ url, request }) => {
              const authorization = request.headers.get("authorization");
              const key = request.headers.get("apikey");
              return url.hostname.endsWith(".supabase.co") &&
                /^\/rest\/v1\/(faculties|departments|courses)$/.test(url.pathname) &&
                (!authorization || (!!key && authorization === "Bearer " + key));
            },
            handler: "NetworkFirst",
            options: {
              cacheName: "pdfnest-anonymous-catalog",
              networkTimeoutSeconds: 4,
              expiration: {
                maxEntries: 60,
                maxAgeSeconds: 60 * 60, // 1 hour
              },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
        ],
      },
    }),
  ].filter(Boolean),
  build: {
    manifest: true,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes("pdfjs-dist")) {
            return "pdfjs";
          }
        },
      },
    },
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
}));
