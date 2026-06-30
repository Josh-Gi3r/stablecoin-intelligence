
FROM node:22-alpine AS base
RUN apk add --no-cache bash tini \
 && corepack enable
WORKDIR /app

# ─── deps-prod ───────────────────────────────────────────────────────────────
FROM base AS deps-prod
COPY package.json pnpm-lock.yaml ./
COPY patches/ ./patches/
COPY scripts/postinstall.sh ./scripts/postinstall.sh
RUN --mount=type=cache,id=pnpm-prod,target=/root/.local/share/pnpm/store \
    pnpm install --prod --frozen-lockfile

# ─── deps-all ────────────────────────────────────────────────────────────────
FROM base AS deps-all
COPY package.json pnpm-lock.yaml ./
COPY patches/ ./patches/
COPY scripts/postinstall.sh ./scripts/postinstall.sh
RUN --mount=type=cache,id=pnpm-all,target=/root/.local/share/pnpm/store \
    pnpm install --frozen-lockfile

# ─── build ───────────────────────────────────────────────────────────────────
FROM deps-all AS build
COPY client/ ./client/
COPY server/ ./server/
COPY shared/ ./shared/
COPY drizzle/ ./drizzle/
COPY vite.config.ts tsconfig.json components.json ./
RUN pnpm build

# ─── runtime ─────────────────────────────────────────────────────────────────
FROM base AS runtime
ENV NODE_ENV=production \
    PORT=3000
WORKDIR /app

# Fonts for sharp's SVG text rendering. The OG share cards (server/_core/ogImage.ts)
# rasterize SVG → PNG via libvips; alpine ships no fonts, so without this the card
# text (ticker, title, "EFFEX") renders blank. font-dejavu is in alpine main and
# satisfies the card's 'DejaVu Sans' fallback; fontconfig + fc-cache let libvips
# discover it. Runs as root, before USER node.
RUN apk add --no-cache fontconfig font-dejavu && fc-cache -f

COPY --from=deps-prod /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY --from=build /app/shared ./shared
COPY package.json ./

USER node
EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||3000)+'/api/admin/sync-status').then(r=>process.exit(r.status<500?0:1)).catch(()=>process.exit(1))"

ENTRYPOINT ["/sbin/tini", "--"]
CMD ["node", "dist/bootstrap.js"]
