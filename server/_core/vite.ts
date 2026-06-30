import express, { type Express } from "express";
import fs from "fs";
import { type Server } from "http";
import { nanoid } from "nanoid";
import path from "path";
import { getOGDataForUrlCached, injectOGTags } from "./ogTags";

// `setupVite` is the dev-only Vite middleware. It MUST NOT introduce any
// top-level `import ... from "vite"` (or from any vite plugin, or from
// vite.config.ts): esbuild bundles the server with --packages=external, so
// static imports get hoisted to the top of dist/index.js and Node resolves
// them eagerly at module load. In the slim runtime image `vite` is not
// installed (it's a devDependency), so any eager resolution crashes with
// ERR_MODULE_NOT_FOUND. All vite-side imports are therefore dynamic and
// fire only when setupVite() is actually called (i.e. NODE_ENV=development).
export async function setupVite(app: Express, server: Server) {
  const serverOptions = {
    middlewareMode: true,
    hmr: { server },
    allowedHosts: true as const,
  };

  // Lazy-import `vite` + its plugins so they are never resolved in
  // production, where `vite` is not installed (it's a devDependency and the
  // runtime image only has --prod deps). setupVite() is dev-only.
  //
  // The config below is the dev-server subset of vite.config.ts (plugins,
  // resolve.alias, root, publicDir). The build.* block there is irrelevant
  // under middlewareMode and intentionally not duplicated here. If you add a
  // plugin or alias to vite.config.ts, mirror it here.
  const [{ createServer: createViteServer }, { default: react }, { default: tailwindcss }] =
    await Promise.all([
      import("vite"),
      import("@vitejs/plugin-react"),
      import("@tailwindcss/vite"),
    ]);

  const clientRoot = path.resolve(import.meta.dirname, "../..", "client");
  const repoRoot = path.resolve(import.meta.dirname, "../..");

  const vite = await createViteServer({
    plugins: [react(), tailwindcss()],
    resolve: {
      alias: {
        "@": path.resolve(clientRoot, "src"),
        "@shared": path.resolve(repoRoot, "shared"),
        "@assets": path.resolve(repoRoot, "attached_assets"),
      },
    },
    root: clientRoot,
    publicDir: path.resolve(clientRoot, "public"),
    configFile: false,
    server: serverOptions,
    appType: "custom",
  });

  app.use(vite.middlewares);
  app.use("*", async (req, res, next) => {
    const url = req.originalUrl;

    try {
      const clientTemplate = path.resolve(
        import.meta.dirname,
        "../..",
        "client",
        "index.html"
      );

      // always reload the index.html file from disk incase it changes
      let template = await fs.promises.readFile(clientTemplate, "utf-8");
      template = template.replace(
        `src="/src/main.tsx"`,
        `src="/src/main.tsx?v=${nanoid()}"`
      );
      let page = await vite.transformIndexHtml(url, template);
      try {
        const ogPath = new URL(req.originalUrl, 'http://localhost').pathname;
        const og = await getOGDataForUrlCached(ogPath);
        page = injectOGTags(page, og);
      } catch (e) {
        console.error('[OGTags] Injection failed for', req.path, ':', e);
        // OG injection failed, serve page as-is
      }
      res.status(200).set({ "Content-Type": "text/html" }).end(page);
    } catch (e) {
      vite.ssrFixStacktrace(e as Error);
      next(e);
    }
  });
}

export function serveStatic(app: Express) {
  const distPath =
    process.env.NODE_ENV === "development"
      ? path.resolve(import.meta.dirname, "../..", "dist", "public")
      : path.resolve(import.meta.dirname, "public");
  if (!fs.existsSync(distPath)) {
    console.error(
      `Could not find the build directory: ${distPath}, make sure to build the client first`
    );
  }

  // Hashed assets (JS/CSS with content hash in filename) — cache for 1 year
  app.use(
    '/assets',
    express.static(path.resolve(distPath, 'assets'), {
      maxAge: '1y',
      immutable: true,
      setHeaders(res) {
        res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      },
    })
  );

  // All other static files (favicon, robots.txt, sitemap, etc.) — cache for 1 hour
  app.use(
    express.static(distPath, {
      maxAge: '1h',
      setHeaders(res, filePath) {
        if (filePath.endsWith('.html')) {
          // HTML must always be revalidated
          res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
        }
      },
    })
  );

  // fall through to index.html with dynamic OG tags
  app.use("*", async (req, res) => {
    const indexPath = path.resolve(distPath, "index.html");
    try {
      let html = fs.readFileSync(indexPath, "utf-8");
      const ogPath = new URL(req.originalUrl, 'http://localhost').pathname;
      const og = await getOGDataForUrlCached(ogPath);
      html = injectOGTags(html, og);
      res.set("Content-Type", "text/html").send(html);
    } catch (e) {
      console.error('[OGTags] serveStatic injection failed for', req.originalUrl, ':', e);
      res.sendFile(indexPath);
    }
  });
}
