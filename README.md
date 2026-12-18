# Next.js + Elysia 2 Boilerplate

A full-stack TypeScript starter that runs an **[Elysia 2](https://elysiajs.com) API inside a [Next.js 16](https://nextjs.org) app**. You deploy one project and get end-to-end type safety from the database to React through [Eden Treaty](https://elysiajs.com/eden/overview).

- **One deployable:** the Elysia app is mounted on a Next.js catch-all route (`/api/*`). You don't run a separate backend server.
- **Typed API client:** Eden Treaty gives the frontend typed calls, so a server change that breaks the client fails at compile time.
- **Built-in API conventions:** a standard response envelope, typed error codes, request IDs, security headers and optional HMAC request signing.
- **Ready for real work:** Drizzle ORM (MySQL), shadcn/ui (Base UI) with Tailwind CSS v4, Bun tests and a production Docker image.

## Tech stack

| Layer      | Tools                                                                  |
| ---------- | ---------------------------------------------------------------------- |
| Framework  | Next.js 16 (App Router, Turbopack, Cache Components), React 19         |
| API        | Elysia 2, TypeBox validation, Eden Treaty client                       |
| Database   | Drizzle ORM 1.x + drizzle-kit, MySQL (`mysql2`)                        |
| UI         | shadcn/ui (`base-nova` style on Base UI), Tailwind CSS v4, Tabler Icons |
| Tooling    | Bun (package manager + test runner), TypeScript 6, ESLint              |
| Deployment | Next.js `standalone` output, multi-stage Dockerfile, Docker Compose    |

## Getting started

### Prerequisites

- [Bun](https://bun.sh) 1.4+
- A MySQL database (only for the database features)

### Install and run

```bash
bun install
cp .env.example .env      # then fill in the values
bun dev
```

- App: <http://localhost:3000>
- API: <http://localhost:3000/api>

```bash
curl http://localhost:3000/api
# {"success":true,"data":"Hello Nextjs","meta":{"requestId":"…","timestamp":"…"}}
```

### Scripts

| Command       | What it does                     |
| ------------- | -------------------------------- |
| `bun dev`     | Start the dev server (Turbopack) |
| `bun run build` | Build for production (standalone) |
| `bun start`   | Run the production build         |
| `bun run lint` | Run ESLint                      |
| `bun test`    | Run the API tests in `tests/`    |

## Environment variables

See [`.env.example`](.env.example).

| Variable                  | Purpose                                                                  |
| ------------------------- | ------------------------------------------------------------------------ |
| `NEXT_PUBLIC_APP_URL`     | Base URL for the Eden client during SSR. It is inlined at build time.    |
| `API_SECRET_KEY`          | HMAC secret for the signature guard. Required only if you enable the guard. |
| `DB_EXAMPLE_HOST` / `_PORT` / `_USERNAME` / `_PASSWORD` / `_DATABASE` | MySQL connection for the `DB_EXAMPLE` database. |
| `DB_TIMEZONE`             | Timezone mysql2 uses for `DATETIME` columns (default `+07:00`).          |

## Project structure

```
app/
  api/[[...slugs]]/route.ts   # Mounts the Elysia app on /api/* for Next.js
  layout.tsx, page.tsx        # Next.js pages
components/ui/                # shadcn/ui components
hooks/                        # React hooks
lib/
  eden.ts                     # Eden client for the browser / client components (HTTP)
  eden.server.ts              # Eden client for server components (in-process, no HTTP)
  utils.ts                    # cn() and other helpers
server/
  app.ts                      # The root Elysia app: plugins + routes
  plugins/
    response.ts               # Response envelope, request IDs, error handling
    security.ts               # Security headers (helmet-style)
    signature.ts              # Optional HMAC request-signing guard
  libs/
    errors.ts                 # Error codes + AppError
    db/index.ts               # Drizzle connection pools
    db/drizzle/<name>/        # Schema + migrations, one folder per database
  routes/<feature>/           # Feature modules (index.ts, service.ts, model.ts)
tests/api/                    # Bun tests calling app.handle() directly
drizzle-db.config.ts          # drizzle-kit config
Dockerfile, compose.yaml      # Production container
```

## How the API works

### Mounting Elysia in Next.js

[`app/api/[[...slugs]]/route.ts`](app/api/[[...slugs]]/route.ts) passes every HTTP method to `app.fetch`. The Elysia app in [`server/app.ts`](server/app.ts) uses `prefix: "/api"`, so its routes line up with the Next.js path.

### Response format

Every response uses the same envelope. Return a success body with the `ok()` helper:

```ts
.get("/", ({ requestId }) => ok({ hello: "world" }, requestId))
```

```jsonc
// success
{ "success": true, "data": { … }, "meta": { "requestId": "…", "timestamp": "…" } }

// error
{ "success": false, "error": { "code": "VALIDATION_ERROR", "message": "…", "details": [ … ] }, "meta": { … } }
```

- **Request ID:** if the client sends a safe `x-request-id`, the API reuses it. Otherwise the API generates one. Every response returns it in a header and in `meta.requestId`.
- **Errors:** throw `new AppError("NOT_FOUND")` (or any code from [`server/libs/errors.ts`](server/libs/errors.ts)) anywhere in a route or service. Elysia validation, parse and not-found errors are converted to the same format automatically. Unknown errors become `INTERNAL_ERROR`, and the server logs the stack.
- Add new error codes in `server/libs/errors.ts`. Clients branch on `code`, so you can change `message` freely.

### Security headers

[`server/plugins/security.ts`](server/plugins/security.ts) adds helmet-style headers (CSP, HSTS, `nosniff`, frame options…) to every response, including error responses.

### Request signing (optional)

[`server/plugins/signature.ts`](server/plugins/signature.ts) provides `signatureGuard()`. It checks every request for an HMAC-SHA256 signature over:

```
`${timestamp}.${nonce}.${METHOD}.${path+query}.${sha256Hex(rawBody)}`
```

The client sends that signature in the `x-signature`, `x-timestamp` and `x-nonce` headers. Timestamps must be within ±5 minutes. Each nonce can be used only once, and bodies are limited to 10 MB. The guard is not enabled by default. To turn it on, register it after `responseHandler` and before any routes:

```ts
export const app = new Elysia({ prefix: "/api" })
  .use(responseHandler)
  .use(securityHeaders)
  .use(signatureGuard({ exclude: ["/api", "/api/public/*"] }))
  // …routes
```

To sign a request from a trusted server-side client, use `generateSignature(method, path, body)`.

> Nonces are stored in memory, so replay protection only works within a single process. If you run more than one instance, use a shared store such as Redis (`SET NX EX`).

### Adding a feature route

1. Copy [`server/routes/hello/`](server/routes/hello/) to `server/routes/<feature>/`:
   - `index.ts`: the Elysia plugin, with its routes and TypeBox validation
   - `service.ts`: business logic (throws `AppError` on failure)
   - `model.ts`: data access and types
2. Register the plugin in [`server/app.ts`](server/app.ts): `.use(myFeature)`.
3. Add tests in `tests/api/`.

## Calling the API from React

**Client components** call the API over HTTP with [`lib/eden.ts`](lib/eden.ts):

```tsx
"use client";
import { api } from "@/lib/eden";

const { data, error } = await api.post({ name: "Ada" });
//      ^ fully typed from server/app.ts
```

**Server components and server actions** use [`lib/eden.server.ts`](lib/eden.server.ts), which calls the Elysia app in-process with no network round trip:

```tsx
import { api } from "@/lib/eden.server";

export default async function Page() {
  const { data } = await api.get();
  return <pre>{JSON.stringify(data, null, 2)}</pre>;
}
```

`lib/eden.ts` uses `import type`, so server-only code (Drizzle, mysql2) never ends up in the browser bundle.

## Database (Drizzle + MySQL)

[`server/libs/db/index.ts`](server/libs/db/index.ts) creates one connection pool per database prefix:

```ts
export const dbTxn = createDb("DB_EXAMPLE"); // reads DB_EXAMPLE_HOST, DB_EXAMPLE_USERNAME, …
```

To add another database, add a `createDb("DB_OTHER")` line and set the matching `DB_OTHER_*` environment variables.

The schema and migrations are in `server/libs/db/drizzle/<name>/` (for `DB_EXAMPLE` that is `example/`). [`drizzle-db.config.ts`](drizzle-db.config.ts) points drizzle-kit at that folder:

```bash
bunx drizzle-kit pull     --config drizzle-db.config.ts  # introspect an existing DB
bunx drizzle-kit generate --config drizzle-db.config.ts  # create a migration from schema.ts
bunx drizzle-kit migrate  --config drizzle-db.config.ts  # apply migrations
bunx drizzle-kit push     --config drizzle-db.config.ts  # sync schema directly (dev)
```

> The pool connects over SSL with `rejectUnauthorized: false` and uses port `25060` by default, which suits managed databases such as DigitalOcean. Change both for a local MySQL, or set `DB_EXAMPLE_PORT=3306`.

## UI (shadcn/ui)

Components live in `components/ui/` and use the `base-nova` style, built on Base UI rather than Radix. To add more:

```bash
bunx shadcn@latest add dialog
```

## Testing

The tests call `app.handle(new Request(…))` directly, so they don't start a server:

```bash
bun test
```

## Deployment (Docker)

```bash
docker compose up --build
```

The [`Dockerfile`](Dockerfile) installs dependencies and builds with Bun. It then runs the Next.js `standalone` output on `node:24-alpine` as a non-root user. Runtime secrets come from `.env` through `compose.yaml` and are never copied into the image. `NEXT_PUBLIC_APP_URL` must be passed as a **build arg** because Next.js inlines it at build time.

The app also works on any platform that supports Next.js standalone output.

## AI agent support

The repo includes [`AGENTS.md`](AGENTS.md) and skill packs in `.agents/skills/` and `.claude/skills/` for Elysia, Drizzle and shadcn. Coding agents such as Claude Code can use them to follow this stack's current APIs. You can delete them if you don't use them.

## License

Add a license file before publishing, for example MIT.
