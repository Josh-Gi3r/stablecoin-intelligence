import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import path from "path";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "client", "src"),
      "@shared": path.resolve(import.meta.dirname, "shared"),
      "@assets": path.resolve(import.meta.dirname, "attached_assets"),
    },
  },
  root: path.resolve(import.meta.dirname, "client"),
  publicDir: path.resolve(import.meta.dirname, "client", "public"),
  build: {
    outDir: path.resolve(import.meta.dirname, "dist/public"),
    emptyOutDir: true,
    rollupOptions: {
      output: {
        // Split heavy page-specific vendors out of the main bundle.
        // IMPORTANT: @privy-io and web3 (walletconnect/reown/viem/wagmi)
        // share a circular CJS-interop dependency — privy imports from web3,
        // and web3 calls privy's wae() at top-level init. If they land in
        // separate chunks, Rollup ESM live-binding init order causes
        // "Cannot set properties of undefined (setting 'exports')" and a
        // white screen. They MUST stay in the same chunk.
        manualChunks(id) {
          // Tiny Vite/Rollup runtime helpers (__vitePreload, the modulepreload
          // polyfill, and the CJS interop helpers like getDefaultExportFromCjs)
          // are needed by almost every chunk. If Rollup parks them inside a big
          // vendor chunk, every page statically imports that chunk just to get a
          // helper — that is exactly what pinned the 3.76MB `wallet` chunk and
          // the 109KB-gzip `charts` chunk onto the critical path. Corral them
          // into one micro-chunk so feature chunks stay loadable on demand.
          if (
            id.includes("vite/preload-helper") ||
            id.includes("vite/modulepreload-polyfill") ||
            id.includes("commonjsHelpers")
          )
            return "runtime";
          if (!id.includes("node_modules")) return;
          // React runtime in ONE stable chunk so feature chunks can't absorb
          // it. recharts/d3 had pulled react-dom into `charts`, and since every
          // component needs React, that pinned the entire 133KB-gzip charting
          // payload onto the critical path. Must come before charts/radix/etc.
          if (
            id.includes("/react/") ||
            id.includes("/react-dom/") ||
            id.includes("/react-is/") ||
            id.includes("/scheduler/") ||
            id.includes("react/jsx-runtime") ||
            id.includes("react/jsx-dev-runtime")
          )
            return "react";
          // Tiny, universally-imported utilities — clsx/tailwind-merge/cva
          // power the cn() helper used by nearly every component, so they are
          // eager by nature. Pin them into one small chunk; otherwise Rollup
          // parks them inside a big feature chunk (clsx had been colocated in
          // `charts`, which pinned all ~109KB-gzip of recharts onto the
          // critical path even though no eager screen renders a chart).
          if (
            id.includes("/clsx/") ||
            id.includes("/tailwind-merge/") ||
            id.includes("/class-variance-authority/")
          )
            return "utils";
          // NOTE: no forced "charts" bucket. recharts + d3 are only reached
          // through async routes (PriceChart, ui/chart, PegAtlas, DollarMap,
          // mermaid via streamdown/MarkdownBody). Forcing them into one bucket
          // dragged the whole 128KB-gzip payload eager whenever Rollup parked a
          // shared util in it. Letting Rollup split naturally keeps recharts in
          // an async chunk and isolates any genuinely-shared util on its own.
          if (id.includes("recharts") || id.includes("victory-vendor"))
            return "charts";
          if (id.includes("@radix-ui")) return "radix";
          // privy + web3 in ONE chunk to avoid circular init crash
          if (
            id.includes("@privy-io") ||
            id.includes("@walletconnect") ||
            id.includes("@web3modal") ||
            id.includes("@reown") ||
            id.includes("/viem/") ||
            id.includes("/wagmi/")
          )
            return "wallet";
          if (
            id.includes("@noble") ||
            id.includes("secp256k1") ||
            id.includes("@scure")
          )
            return "crypto";
        },
      },
    },
  },
  server: { host: true },
});
