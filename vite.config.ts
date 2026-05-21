import path from "path"
import { readFileSync } from "fs"
import { defineConfig } from "vitest/config"
import react from "@vitejs/plugin-react"
import tailwindcss from "@tailwindcss/vite"

const pkgJson = JSON.parse(
  readFileSync(path.resolve(__dirname, "package.json"), "utf-8"),
)

// llm_wiki_cloud — pure browser build. No Tauri, no native server.
// Deployable as a static site (GitHub Pages, Netlify, file://, etc.).
export default defineConfig({
  base: "./",
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
      // Redirect every Tauri import to its browser shim. This lets us
      // reuse the upstream business code from `llm_wiki/src` verbatim.
      "@tauri-apps/api/core": path.resolve(
        __dirname,
        "./src/adapters/tauri-shim/core.ts",
      ),
      "@tauri-apps/api/event": path.resolve(
        __dirname,
        "./src/adapters/tauri-shim/event.ts",
      ),
      "@tauri-apps/plugin-store": path.resolve(
        __dirname,
        "./src/adapters/tauri-shim/store.ts",
      ),
      "@tauri-apps/plugin-http": path.resolve(
        __dirname,
        "./src/adapters/tauri-shim/http.ts",
      ),
      "@tauri-apps/plugin-dialog": path.resolve(
        __dirname,
        "./src/adapters/tauri-shim/dialog.ts",
      ),
      "@tauri-apps/plugin-opener": path.resolve(
        __dirname,
        "./src/adapters/tauri-shim/opener.ts",
      ),
    },
  },
  define: {
    __APP_VERSION__: JSON.stringify(pkgJson.version),
  },
  worker: {
    format: "es",
  },
  optimizeDeps: {
    exclude: ["@xenova/transformers"],
  },
  build: {
    chunkSizeWarningLimit: 1500,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes("node_modules")) return undefined
          if (id.includes("pdfjs-dist")) return "vendor-pdfjs"
          if (id.includes("@milkdown") || id.includes("prosemirror"))
            return "vendor-milkdown"
          if (id.includes("sigma") || id.includes("graphology"))
            return "vendor-graph"
          if (id.includes("mammoth")) return "vendor-mammoth"
          if (id.includes("xlsx") || id.includes("sheetjs"))
            return "vendor-xlsx"
          if (id.includes("onnxruntime")) return "vendor-onnxruntime"
          if (id.includes("@xenova/transformers")) return "vendor-transformers"
          if (id.includes("jszip")) return "vendor-jszip"
          if (id.includes("turndown") || id.includes("@mozilla/readability"))
            return "vendor-clipper"
          if (
            id.includes("/react/") ||
            id.includes("/react-dom/") ||
            id.includes("scheduler")
          )
            return "vendor-react"
          if (id.includes("lucide-react") || id.includes("@radix-ui"))
            return "vendor-ui"
          return "vendor"
        },
      },
    },
  },
  server: {
    host: "0.0.0.0",
    port: 1420,
    strictPort: false,
    allowedHosts: true,
    headers: {
      // Required for SharedArrayBuffer (transformers.js / pdfjs)
      "Cross-Origin-Opener-Policy": "same-origin",
      "Cross-Origin-Embedder-Policy": "require-corp",
    },
  },
  preview: {
    host: "0.0.0.0",
    port: 4173,
    strictPort: false,
    allowedHosts: true,
    headers: {
      "Cross-Origin-Opener-Policy": "same-origin",
      "Cross-Origin-Embedder-Policy": "require-corp",
    },
  },
  test: {
    environment: "jsdom",
    setupFiles: ["./src/test-helpers/load-test-env.ts"],
    exclude: [
      "**/node_modules/**",
      "**/dist/**",
      "**/*.real-llm.test.ts",
    ],
  },
})
