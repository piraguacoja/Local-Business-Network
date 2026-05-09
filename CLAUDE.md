# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
# Install dependencies (pnpm only — npm/yarn are blocked)
pnpm install

# Run the main frontend app (local-nfc)
pnpm --filter @workspace/local-nfc run dev

# Run the API server (port 5000)
pnpm --filter @workspace/api-server run dev

# Run the mockup sandbox
pnpm --filter @workspace/mockup-sandbox run dev

# Full typecheck across all packages
pnpm run typecheck

# Build everything (typecheck + build all packages)
pnpm run build

# Regenerate React Query hooks and Zod schemas from OpenAPI spec
pnpm --filter @workspace/api-spec run codegen

# Push DB schema changes to Postgres (requires DATABASE_URL env var)
pnpm --filter @workspace/db run push
```

## Architecture

This is a pnpm monorepo with two top-level directories:

- **`artifacts/`** — runnable applications
- **`lib/`** — shared libraries consumed by artifacts

### Packages

| Package | Name | Purpose |
|---|---|---|
| `artifacts/local-nfc` | `@workspace/local-nfc` | Main React frontend — NFC local business network app |
| `artifacts/api-server` | `@workspace/api-server` | Express 5 REST API backend, port 5000, built with esbuild |
| `artifacts/mockup-sandbox` | `@workspace/mockup-sandbox` | Isolated Vite sandbox for UI mockup development |
| `lib/db` | `@workspace/db` | Drizzle ORM schema + DB client (PostgreSQL) |
| `lib/api-spec` | `@workspace/api-spec` | OpenAPI spec (`openapi.yaml`) + Orval codegen config |
| `lib/api-client-react` | `@workspace/api-client-react` | Generated React Query hooks (output of Orval) |
| `lib/api-zod` | `@workspace/api-zod` | Generated Zod validators (output of Orval) |

### Frontend (`artifacts/local-nfc`)

React 19, Vite, Tailwind CSS v4, Wouter (routing), shadcn/ui (Radix-based components).

**Data layer**: All app data lives in `localStorage` via `src/lib/store.ts`. There is no API integration in the frontend yet — `firebase.ts` and `firestore.ts` are stubs. The store exports typed CRUD functions for `Company`, `Offer`, `User`, and `BonusCard`.

**Auth**: `src/lib/auth-context.tsx` provides `AuthProvider`/`useAuth`. Auth is local-only: name + email are stored in localStorage, no passwords or tokens.

**Routing** (Wouter):
- `/` — Home
- `/explore` — Browse companies
- `/company/:id` — Company detail
- `/nfc/:slug` — NFC tap landing page
- `/profile` — User profile
- `/admin` — Admin panel

### API Server (`artifacts/api-server`)

Express 5 app with pino logging. All routes are mounted under `/api`. Built to `dist/index.mjs` via esbuild (ESM output). Currently only has a health check at `GET /api/healthz`.

Routes are defined in `src/routes/` and registered in `src/routes/index.ts`.

### API Codegen Flow

`lib/api-spec/openapi.yaml` is the source of truth for API contracts. Orval reads it and generates:
- React Query hooks → `lib/api-client-react/src/generated/`
- Zod schemas → `lib/api-zod/src/generated/`

Run `pnpm --filter @workspace/api-spec run codegen` after editing `openapi.yaml`. The title in `openapi.yaml` must remain `"Api"` — the import paths depend on it.

### DB Schema (`lib/db`)

Schema files go in `lib/db/src/schema/`. Each model should export a Drizzle table, an insert schema (via `drizzle-zod`), and inferred types. The schema index at `src/schema/index.ts` is currently empty (template only). Requires `DATABASE_URL` env var pointing to a Postgres instance.

## Key Conventions

- **Routing**: Use Wouter, not React Router. The router is mounted with `base={import.meta.env.BASE_URL}`.
- **Zod**: Use `zod/v4` import path, not `zod`.
- **UI components**: All shadcn/ui components live in `artifacts/local-nfc/src/components/ui/`. Add new ones there.
- **Shared catalog versions**: Common dependency versions are pinned in `pnpm-workspace.yaml` under `catalog:`. Use `catalog:` protocol instead of version strings for these.
- **Supply-chain security**: `minimumReleaseAge: 1440` is set — pnpm will refuse packages published less than 1 day ago. Do not disable this.
