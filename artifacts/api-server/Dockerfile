# ---- Build stage ----
FROM node:24-alpine AS builder
WORKDIR /app

# Install pnpm
RUN corepack enable && corepack prepare pnpm@latest --activate

# Copy workspace manifests first for better layer caching
COPY pnpm-workspace.yaml pnpm-lock.yaml package.json ./
COPY lib/api-spec/package.json ./lib/api-spec/
COPY lib/api-zod/package.json ./lib/api-zod/
COPY lib/api-client-react/package.json ./lib/api-client-react/
COPY lib/db/package.json ./lib/db/
COPY artifacts/api-server/package.json ./artifacts/api-server/

# Install all deps (workspace-aware)
RUN pnpm install --frozen-lockfile

# Copy source
COPY tsconfig.base.json ./
COPY lib/ ./lib/
COPY artifacts/api-server/ ./artifacts/api-server/

# Build the API server bundle
RUN pnpm --filter @workspace/api-server run build

# ---- Production stage ----
FROM node:24-alpine AS runner
WORKDIR /app

# The esbuild bundle is self-contained — no node_modules needed
COPY --from=builder /app/artifacts/api-server/dist/index.mjs ./

ENV NODE_ENV=production
ENV PORT=3001

EXPOSE 3001

CMD ["node", "index.mjs"]
