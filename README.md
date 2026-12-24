# VisionRoot Service Desk

A service request manager for customers and support staff. Customers can file, update and cancel requests. Administrators can triage the queue, resolve issues and control account access.

## Run locally

Use Node.js 24 LTS (24.11 or newer in the 24.x line), pnpm 11.0.9 and PostgreSQL 17. Commands below run from the repository root in PowerShell. Docker is optional. Start with a fresh checkout. Stop on the first command error.

```powershell
git clone https://github.com/vthish/visionroot-software-engineering-assignment.git
Set-Location visionroot-software-engineering-assignment
```

```powershell
node -v
pnpm -v
pnpm install --frozen-lockfile
Copy-Item .env.example .env
```

### Set up PostgreSQL

Use two empty databases named `visionroot_dev` and `visionroot_test`. For a local Docker setup run the following once. Keep this shell open while configuring the environment. The password is generated locally.

```powershell
$env:POSTGRES_PASSWORD = node -p "require('crypto').randomBytes(24).toString('hex')"
docker run -d --name visionroot-db -p 127.0.0.1:55437:5432 -e POSTGRES_PASSWORD -e POSTGRES_DB=visionroot_dev postgres:17-alpine
docker exec visionroot-db pg_isready -U postgres -h 127.0.0.1
```

Once PostgreSQL reports accepting connections, run

```powershell
docker exec visionroot-db createdb -U postgres visionroot_test
(Get-Content .env).Replace('REPLACE_ME', $env:POSTGRES_PASSWORD) | Set-Content -Encoding ascii .env
Remove-Item Env:POSTGRES_PASSWORD
```

Restart an existing container with `docker start visionroot-db`. With your own PostgreSQL server, edit the connection URLs in the root `.env` directly. Use URL-encoded credentials.

| Variable | Purpose |
| --- | --- |
| DATABASE_URL | Development PostgreSQL connection |
| TEST_DATABASE_URL | Separate test connection ending in /visionroot_test without query parameters |
| APP_ORIGIN | Exact browser origin, default http://127.0.0.1:5173 without a trailing slash |
| ADMIN_EMAIL | Operator-provided administrator email |
| ADMIN_PASSWORD | Initial administrator password, 15–128 characters |

### Generate, migrate and provision

```powershell
pnpm --filter api exec prisma generate
pnpm --filter api exec prisma migrate deploy
pnpm --filter api exec prisma migrate deploy --config prisma.test.ts
```

Set ADMIN_EMAIL and ADMIN_PASSWORD in your local .env, then run the following command. The seed is repeatable. It leaves an existing administrator unchanged and refuses to promote an existing customer. Clear the two admin values after provisioning.

```powershell
pnpm --filter api exec tsx src/admin.ts
pnpm dev
```

Alternatively, run `pnpm --filter api dev` and `pnpm --filter web dev` in two terminals. To use other ports, set the process variables `API_PORT` (default 3000), `WEB_PORT` (5173) and `APP_ORIGIN` in the same PowerShell session before `pnpm dev`. Adjust the example URLs accordingly. Vite reads port overrides from the process, not the root .env file. Leave NODE_ENV unset locally.

Open [the service desk](http://127.0.0.1:5173). Use this exact host for cookie and origin checks. Create a customer account and sign in. Use a separate browser profile to sign in as the administrator. Vite forwards /api to Express on 127.0.0.1:3000. Check [API health](http://127.0.0.1:3000/api/health) for a JSON status of ok.

## Verification

Use only disposable test data. Tests append randomized records to the isolated database.

```powershell
pnpm verify
pnpm --filter web exec node smoke.mjs
```

The first command runs Biome lint, strict TypeScript checks, Vitest with Supertest, and both builds. Individual scripts are `pnpm lint`, `pnpm typecheck`, `pnpm test` and `pnpm build`. Tests cover the transition matrix, concurrent edits, visibility, query boundaries, role injection, cookies, deactivation and replay. The second command uses the built API and Playwright with Microsoft Edge. For installed Google Chrome set `$env:BROWSER_CHANNEL='chrome'`. Screenshots remain under the ignored .local directory. The browser test uses an OS-assigned API port and web port 15173. If the web port is busy or reserved, set an available port with `$env:QA_WEB_PORT=15174` before running the test. It checks password visibility, customer and administrator workflows, and responsive layouts from 360 to 1920 pixels wide.

## Architecture

This is a modular monolith. A separately built browser client calls one Express process with one PostgreSQL database. Feature modules share a transaction boundary and release cycle. This keeps setup and cross-module consistency simple. Scaling or releasing features separately would require more work.

```mermaid
flowchart LR
    Browser["React + Tailwind"] -->|"/api in development"| Vite["Vite proxy"]
    Vite --> HTTP
    subgraph Server["One Express API"]
        HTTP["Origin, session and route checks"] --> Modules["Auth, requests and users"]
        Modules --> Repo["Repositories and Prisma"]
    end
    Repo --> DB[("PostgreSQL")]
```

| Location | Responsibility |
| --- | --- |
| apps/web/src/main.tsx, app, pages | React bootstrap, session-based view selection and page composition |
| apps/web/src/components, features, hooks, styles | Shared branding, feature UI, query state, session restoration and responsive CSS |
| apps/web/src/api, types.ts | Typed calls, fetch wrapper, error handling and response contracts |
| apps/api/src/server.ts, app.ts | Loopback listener, shutdown and middleware order |
| apps/api/src/config, db, middleware, shared | Environment validation, Prisma client, authorization, errors and paging |
| apps/api/src/modules | Feature routes, controllers, input validators, services, request policy and repositories |
| apps/api/prisma, tests | Schema, migration history, unit and integration tests |
| apps/web/smoke.mjs | Browser checks against a separate test database |

For example, saving an edit in Desk calls writeRequest. The browser sends a PATCH with the previously read version. Express verifies the session and loads the scoped record. The controller uses the service to check ownership and pending state, validates content and version, then calls the service to save. The repository conditionally updates PostgreSQL and returns the new row. Success closes the form and reloads the filtered list. A conflict keeps the form open with feedback.

TypeScript checks internal contracts across both builds. Express keeps the HTTP layer explicit. PostgreSQL provides relational constraints and atomic updates. Prisma keeps typed queries and schema migrations together. Server-side sessions make immediate revocation possible. Argon2id handles password hashing. Vitest and Supertest test the same Express app without binding a fixed port.

### Persistence and identity

```mermaid
erDiagram
    User ||--o{ ServiceRequest : owns
    User ||--o{ Session : authenticates
    User {
        uuid id PK
        string email UK
        string role
        boolean active
    }
    ServiceRequest {
        uuid id PK
        uuid ownerId FK
        string status
        int version
        timestamp createdAt
        timestamp updatedAt
    }
    Session {
        string digest PK
        uuid userId FK
        timestamp expiresAt
    }
```

React and Tailwind provide responsive forms and queue views. Vite serves the client in development. Express modules separate authentication, request policy and user administration. Zod rejects unexpected input. The API derives identity and role from the server session on every protected call. Prisma migrations reproduce the PostgreSQL schema.

| Table | Relationships and integrity |
| --- | --- |
| User | UUID, unique normalized email, name, password hash, role, active flag and timestamps |
| ServiceRequest | UUID, required owner FK with restricted deletion, title, description, category, priority, status, version and timestamps |
| Session | SHA-256 digest of a random opaque cookie, user FK with cascade deletion and expiry |

Each user can own many requests and sessions. List indexes cover (ownerId, createdAt, id), (createdAt, id) and (status, createdAt, id). Sessions are indexed by user and expiry. Prisma maintains updatedAt on writes. All dates use UTC in storage and ISO strings in JSON. The client displays local dates.

Passwords use Argon2id. Login rotates the current session and sets an eight-hour HttpOnly SameSite=Lax cookie. Logout revokes the session. Deactivating a user revokes all their sessions in the same transaction and preserves their requests. Reactivation requires a fresh login. Administrator accounts are protected. Registration always creates a USER.

## Request rules

| Current status | Administrator targets | Owner targets | Owner may edit content |
| --- | --- | --- | --- |
| PENDING | IN_PROGRESS, CANCELLED | CANCELLED | Yes |
| IN_PROGRESS | RESOLVED, CANCELLED | CANCELLED | No |
| RESOLVED | None | None | No |
| CANCELLED | None | None | No |

New requests start PENDING at version 1. Cancellation keeps the record. Repeated transitions are rejected. A conditional database write checks the expected version, state and applicable ownership scope, then increments the version. On conflict, reopen the latest record before retrying.

## HTTP API

All routes start with `/api`. Send JSON, the configured Origin and `X-VisionRoot: web` on writes. The custom header and strict origin check protect against cross-site writes. Retain the session cookie after login. Send the current positive integer version as `If-Match: 1` on both request PATCH routes. This API uses a numeric version convention.

| Method and path | Access and result |
| --- | --- |
| GET /health | Public liveness check |
| POST /auth/register | Public, name (1–80), email and password. Returns 201 and safe identity |
| POST /auth/login | Public, email and password. Returns identity and cookie |
| GET /auth/me | Active account identity |
| POST /auth/logout | Revoke cookie, 204 |
| GET /requests | Own records for USER, all records for ADMIN |
| POST /requests | USER, four content fields, 201 |
| GET /requests/:id | Owner or ADMIN, details with version |
| PATCH /requests/:id | Owner, nonempty subset of content fields |
| PATCH /requests/:id/status | Owner or ADMIN, status only |
| GET /users | ADMIN, paginated safe identities |
| PATCH /users/:id/active | ADMIN, Boolean active for a USER |

Content requires a trimmed title (1–150), trimmed description (1–5000), category (Technical, Billing, Account, Other) and priority (LOW, MEDIUM, HIGH). IDs are UUIDs. Unknown body fields are rejected.

### Response and update examples

Successful reads, login and updates return 200. Registration and creation return 201. Logout returns 204 without a body. Safe account objects include id, name, email, role and active. A login also sets the vr cookie. Send it on subsequent protected requests. Registration requires a separate login. Login and registration share a limit of 30 attempts per minute per client IP.

Request objects contain the four content fields plus id, ownerId, status, version, createdAt, updatedAt and an owner object with name and email. An example list response follows.

```json
{
  "items": [{
    "id": "72650d5e-9370-4ec7-b207-603dd2af9231",
    "ownerId": "082a28f7-5b3a-4506-81ab-e9e6782a6250",
    "owner": {"name": "Sam Rivera", "email": "customer@example.org"},
    "title": "Invoice missing",
    "description": "April invoice unavailable",
    "category": "Billing",
    "priority": "HIGH",
    "status": "PENDING",
    "version": 1,
    "createdAt": "2026-05-01T10:00:00.000Z",
    "updatedAt": "2026-05-01T10:00:00.000Z"
  }],
  "page": 1, "limit": 10, "total": 1, "totalPages": 1
}
```

| Operation | JSON body | Result |
| --- | --- | --- |
| Edit pending content | `{"priority":"LOW"}` | Updated request with incremented version |
| Start work as ADMIN | `{"status":"IN_PROGRESS"}` | In-progress request |
| Cancel through the status route | `{"status":"CANCELLED"}` | Retained terminal record. There is no DELETE endpoint |
| Deactivate a customer | `{"active":false}` | Updated safe identity |

For example, a duplicate email returns HTTP 409 with `{"code":409,"message":"Email already registered"}`. A hidden request returns HTTP 404 with `{"code":404,"message":"Request not found"}`. A malformed UUID returns 400. Do not send owner, timestamp, role or version fields in a request body.

### Example session in PowerShell

Use a fictional account. Keep the generated password and session private.

```powershell
$api = 'http://127.0.0.1:3000/api'
$headers = @{Origin='http://127.0.0.1:5173'; 'X-VisionRoot'='web'}
$auth = @{email=([guid]::NewGuid().ToString() + '@example.org'); password=[guid]::NewGuid().ToString()}
$profile = $auth + @{name='Sam Rivera'}
Invoke-RestMethod "$api/auth/register" -Method Post -Headers $headers -ContentType application/json -Body ($profile | ConvertTo-Json)
Invoke-RestMethod "$api/auth/login" -Method Post -Headers $headers -ContentType application/json -Body ($auth | ConvertTo-Json) -SessionVariable session
$params = @{WebSession=$session; Headers=$headers; ContentType='application/json'}
$item = Invoke-RestMethod "$api/requests" @params -Method Post -Body '{"title":"Invoice missing","description":"April invoice unavailable","category":"Billing","priority":"HIGH"}'
Invoke-RestMethod "$api/requests?search=invoice&category=Billing&priority=HIGH&status=PENDING&sort=createdAt&order=desc&page=1&limit=10" @params
$headers['If-Match'] = [string]$item.version
Invoke-RestMethod "$api/requests/$($item.id)/status" @params -Method Patch -Body '{"status":"CANCELLED"}'
Invoke-RestMethod "$api/auth/logout" @params -Method Post
```

Lists return `items`, `page`, `limit`, `total` and `totalPages`. Defaults are page 1 and limit 10, maximum limit 100. Empty results have zero pages. Request search matches title or description without case sensitivity. Use status, category and priority individually or together. Combine filters with createdAt or updatedAt sorting, asc or desc. Default ordering is newest created first with an ID tie-breaker. Counts use the same scoped filters as the results.

Errors include numeric code, message and optional fieldErrors. Common codes are 400 invalid input, 401 invalid session or login, 403 forbidden, 404 missing or hidden record, 409 duplicate or conflicting write, 429 rate limited and 500 unexpected failure.

## Scope and limitations

Account management covers activation and deactivation. Customers can cancel during either active state. Categories and priorities are fixed. The local development configuration assumes a single API process. For deployment serve the web build and API under one HTTPS origin, set NODE_ENV to production for Secure cookies, set APP_ORIGIN and configure proxy handling and shared rate limits. Future improvements include a scheduled session cleanup job, audit history and search indexes for larger datasets.
