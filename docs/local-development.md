# Local Development & Testing

Everything needed to run Need It on a laptop (Windows-first; macOS/Linux
trivially adapted). Production deploys are elsewhere — see `runbook.md` — you never need production access to develop.

## Setup

```powershell
git clone https://github.com/SKParthiv/need-it.git; cd need-it

# backend
cd backend
py -3.12 -m venv .venv
.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
Copy-Item .env.example .env       # local defaults work out of the box
python manage.py migrate
python manage.py runserver        # http://127.0.0.1:8000

# web client (second terminal)
cd web
npm ci
Copy-Item .env.example .env
npm run dev                       # http://localhost:3000
```

SQLite is the local default (no Postgres install needed). To test against
real Postgres, install and start Docker Desktop, then run
`.\start-backend.ps1 -UseLocalPostgres`. This starts the isolated Compose
database with local-only credentials and points Django at `127.0.0.1`; it
does not edit `backend/.env`. The container stays running after Django stops.
Stop it with
`docker compose -f backend/docker-compose.postgres.local.yml down`. The startup script
refuses remote database hosts unless you explicitly choose a different
development workflow outside this script.

## Testing this branch without production

The current worktree branch is `skparthiv-dev`. Keep production on `main` and
use separate preview services and credentials:

1. Push `skparthiv-dev` to GitHub. Do not merge it into `main`.
2. In Neon, create a separate development project and database. Do not copy
   production data or reuse production credentials.
3. In Render, create a separate web service named `needit-api-dev` from
   `skparthiv-dev`, with root `backend`, build command
   `pip install -r requirements.txt && python manage.py collectstatic --noinput && python manage.py migrate --no-input`,
   start command `gunicorn config.wsgi:application --bind 0.0.0.0:$PORT`,
   and health check `/api/health/`. Set its database variables only to the
   development Neon database. Use a unique `DJANGO_SECRET_KEY` and the dev
   service hostname in `DJANGO_ALLOWED_HOSTS`, `CSRF_TRUSTED_ORIGINS`, and
   `PUBLIC_API_BASE_URL`. Set `DJANGO_DEBUG=false`.
4. In Cloudflare Pages, keep production branch `main`; enable a preview build
   for `skparthiv-dev`. Set Preview-only `VITE_API_URL` to the dev Render
   service and `VITE_GOOGLE_CLIENT_ID` to a separate test OAuth client.
   Never change Production variables for this test.
5. Add the exact Pages preview origin to the dev Render
   `CORS_ALLOWED_ORIGINS` and the test OAuth client's authorized JavaScript
   origins. Keep the SASTRA Workspace domain restriction.
6. Open the Pages preview URL and test customer sign-in, helper onboarding,
   portal switching, prohibited-item rejection, private availability, and
   the 60-minute waiting badge. Use authorized test accounts.
7. With an approved dev helper and a customer-payment QR, create a low-cost
   request, approve its actual prices, and check that the customer can choose
   only fees that keep the total at or below ₹50. Do not transfer money or
   tap “I've sent payment” during a smoke test. Preparing payment creates a
   pending record in the isolated dev database; leave it there or clean it up
   through the normal dev workflow.
8. Never change Cloudflare Production variables or the production Render
   service for these checks. Check the dev Render logs and `/api/health/` if
   the preview cannot reach the API.

The repository does not create these provider resources or change production
settings. If Pages preview deployments are still disabled, enabling previews
is a Cloudflare dashboard change; leave its production branch and variables
untouched.

### Local SASTRA Google sign-in

1. Create or use a Google OAuth **Web application** client approved for the
   SASTRA Workspace.
2. Add `http://localhost:3000` to its **Authorized JavaScript origins**.
3. Set the same client ID in `backend/.env` as `GOOGLE_CLIENT_ID` and in
   `web/.env` as `VITE_GOOGLE_CLIENT_ID`.
4. Keep `COLLEGE_EMAIL_DOMAINS=sastra.ac.in` in `backend/.env`. The API
   verifies Google's signed `hd` hosted-domain claim; a matching email address
   alone does not grant access.
5. Restart Django and Vite after changing either `.env` file.

The sign-in button reports missing frontend configuration. The API rejects
Google sign-in if its client ID or college-domain allowlist is missing.
There are no seeded or shared demo accounts. Backend tests create their own
throwaway users in the test database.

## Verify before you push

```powershell
cd backend
python manage.py check
python manage.py makemigrations --check --dry-run
python manage.py test
cd ..\web
npm ci
npx tsc --noEmit
npm run build
```

Backend CI runs Django checks, migration drift checks, and tests against an
ephemeral PostgreSQL 16 service. Local tests still use SQLite unless
`POSTGRES_HOST` is set. Web CI runs `npm ci`, `npx tsc --noEmit`, and
`npm run build`.

Both workflows run on every pull request and every push to `main`, without
path filters. This keeps their check results available for branch protection
on unrelated file changes. The protected `main` branch requires `test` and
`web`, one CODEOWNER approval, and resolved conversations; a green run alone
is not merge approval. The manual Render deploy workflow requires the
`production` GitHub environment and its deploy-hook secret. After setup, it
checks both workflows for the exact commit. See
[`deployment-lifecycle.md`](deployment-lifecycle.md) for branch protection,
environment setup, dispatch, and rollback steps. Cloudflare Pages remains a
separate deployment until web/API co-hosting is completed.

## Frontend branch and PR workflow

1. Read `AGENTS.md`, `docs/userflow-v2.md`, `docs/state-machine.md`, and
   `docs/api-reference.md` before changing a client flow.
2. Start from the latest `main` and create a short-lived feature branch:
   `git switch main`, `git pull --ff-only origin main`, then
   `git switch -c feature/<short-topic>`. Use `feature/`, `fix/`, or `ops/`
   according to the work.
3. Keep the PR focused on one frontend feature or fix. Render API state; do
   not create mock production data, client-side authorization, or duplicate
   backend business rules.
4. For web changes, run `npm ci`, `npx tsc --noEmit`, and `npm run build`
   from `web/`. For backend or contract changes, run the backend checks too.
5. Check `git status --short` before pushing. Do not include `.env`,
   `node_modules/`, `dist/`, build output, credentials, or real personal data.
6. Open a PR from the feature branch into `main`. Add screenshots for visible
   UI changes and list the exact checks you ran. Both `test` and `web` checks
   run on every PR. Do not push directly to `main`, force-push, or create
   long-lived `develop`, `release`, or `staging` branches without a separate
   decision.

### Moving an existing PR to the current branch flow

Keep the existing PR branch and focused change when possible. Update it with
GitHub's **Update branch** button, or merge the latest `main` into the feature
branch and push normally. Do not rewrite shared history or force-push. If the
existing branch mixes unrelated work, create a clean branch from current
`main`, cherry-pick only the commits that belong to the PR, verify its diff and
checks, and close the old PR only after the replacement is ready for review.

## Smoke flow

Use two authorized SASTRA test accounts. Do not send real money during a
local or staging smoke test unless the owner has approved a controlled
procedure. For an authorized demo, the helper must upload a customer-payment
QR, submit a collateral deposit and transfer reference, and wait for staff
review. A direct balance edit does not count as verified collateral.

1. Customer creates an order with ≥1 item.
2. Helper accepts it; a second helper gets a 409.
3. Helper proposes actual prices; customer approves every available item.
4. Customer starts the payment record, scans the helper's uploaded QR, sends
   the direct transfer (₹50 total maximum), and records that it was sent.
5. Helper confirms receipt; payment becomes `held`.
6. Helper marks purchased; the OTP is returned only to the customer.
7. Customer shows the OTP; helper enters it; the order completes and payment
   is released.
8. Both sides rate the completed order.

An accepted or purchased order with pending/held payment that passes its
agreed deadline appears in the staff reimbursement queue when staff reads the
queue. Verify and record a full transfer manually; there is no scheduler or
automatic refund.

## Testing on your phone / another laptop (LAN)

Servers already listen on all interfaces (`runserver 0.0.0.0:8000`, Vite
`host:true`). If another device can't connect, walk this list in order:

1. **Use the real LAN IP, not the WSL one.** `start-web.ps1` prints the
   correct `192.168.x.x`/`10.x.x.x` URL; `172.x.x.x` addresses are virtual.
2. **Django DisallowedHost** — DEBUG=true accepts any host; DEBUG off needs
   the IP in `DJANGO_ALLOWED_HOSTS` (intentional).
3. **Windows firewall** — first-run "Allow access" prompt; if dismissed:
   `New-NetFirewallRule -DisplayName "NeedIt Django 8000" -Direction Inbound -Protocol TCP -LocalPort 8000 -Action Allow` (same for 3000).
4. **Same network + no client isolation.** Campus/hostel Wi-Fi often
   isolates clients — use your own hotspot for demos.
5. Direct API from another device: `http://<LAN-IP>:8000/api/...` works
   without the Vite proxy.

## The mobile app

`apps/mobile/` currently contains only the Android native shell. The
Expo/React Native source and package manifest are not present, so the Expo
commands are not runnable yet. Once the source lands, document its package
manager and exact Android/iOS build commands here before asking contributors
to use them.
