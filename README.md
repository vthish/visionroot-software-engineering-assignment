# VisionRoot Service Desk

A service request manager for customers and support staff. Customers can file, update and cancel requests. Administrators can triage the queue, resolve issues and control account access.

## Run locally

Use Node.js 24 LTS (24.11 or newer in the 24.x line), pnpm 11.0.9 and PostgreSQL 17. Commands below run from the repository root in PowerShell. Docker is optional. Use a fresh checkout of the release branch.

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

Open [the service desk](http://127.0.0.1:5173). Use this exact host for cookie and origin checks. Create a customer account and sign in. Use a separate browser profile to sign in as the administrator. Vite forwards /api to Express on 127.0.0.1:3000. Check [API health](http://127.0.0.1:3000/api/health) for a JSON status of ok.

## Verification

Use only disposable test data. Tests append randomized records to the isolated database.

```powershell
pnpm verify
pnpm --filter web exec node smoke.mjs
```

The first command runs Biome lint, strict TypeScript checks, Vitest with Supertest, and both builds. Individual scripts are `pnpm lint`, `pnpm typecheck`, `pnpm test` and `pnpm build`. Tests cover the transition matrix, concurrent edits, visibility, query boundaries, role injection, cookies, deactivation and replay. The second command uses the built API and Playwright with Microsoft Edge. For installed Google Chrome set `$env:BROWSER_CHANNEL='chrome'`. Screenshots remain under the ignored .local directory. The browser test starts its own servers on ports 53000 and 55173. It checks password visibility, customer and administrator workflows, and responsive layouts from 360 to 1920 pixels wide.

## Design

React and Tailwind provide responsive forms and queue views. Vite serves the client in development. Express modules separate authentication, request policy and user administration. Zod rejects unexpected input. The API derives identity and role from the server session on every protected call. Prisma migrations reproduce the PostgreSQL schema.

| Table | Relationships and integrity |
| --- | --- |
| User | UUID, unique normalized email, name, password hash, role, active flag and timestamps |
| ServiceRequest | UUID, required owner FK with restricted deletion, title, description, category, priority, status, version and timestamps |
| Session | SHA-256 digest of a random opaque cookie, user FK with cascade deletion and expiry |

Each user can own many requests and sessions. List indexes cover (ownerId, createdAt, id), (createdAt, id) and (status, createdAt, id). Sessions are indexed by user and expiry. All dates use UTC in storage and ISO strings in JSON. The client displays local dates.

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

### Example session in PowerShell

Use a fictional account. Keep the generated password and session private.

```powershell
$api = 'http://127.0.0.1:3000/api'
$headers = @{Origin='http://127.0.0.1:5173'; 'X-VisionRoot'='web'}
$auth = @{email='customer@example.org'; password=[guid]::NewGuid().ToString()}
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

Lists return `items`, `page`, `limit`, `total` and `totalPages`. Defaults are page 1 and limit 10, maximum limit 100. Empty results have zero pages. Request search matches title or description without case sensitivity. Combine filters with createdAt or updatedAt sorting, asc or desc. Default ordering is newest created first with an ID tie-breaker. Counts use the same scoped filters as the results.

Errors include numeric code, message and optional fieldErrors. Common codes are 400 invalid input, 401 invalid session or login, 403 forbidden, 404 missing or hidden record, 409 duplicate or conflicting write, 429 rate limited and 500 unexpected failure.

## Scope and limitations

Account management covers activation and deactivation. Customers can cancel during either active state. Categories and priorities are fixed. The local development configuration assumes a single API process. For deployment serve the web build and API under one HTTPS origin, set NODE_ENV to production for Secure cookies, set APP_ORIGIN and configure proxy handling and shared rate limits. Future improvements include a scheduled session cleanup job, audit history and search indexes for larger datasets.
