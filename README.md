# Need It

Campus errand app. A student posts what they need from outside campus; a
verified student helper going out anyway picks it up and hands it over at a
campus pickup point. In the capped demo, the customer pays the helper directly using the helper's
uploaded UPI QR; the app records attestations and staff-reviewed collateral
deposits and reimbursements, but it does not hold or move funds. Customer
payments are capped at ₹50. Staff must verify transfers manually; the app's
records are not proof of payment, collateral, or reimbursement.

**One repo, three surfaces. Read this before you push anything.**

> **Building with AI assistance (or contributing at all)? Read
> [`AGENTS.md`](AGENTS.md) first.** Hard rules: this repo is public — no
> credentials, no real personal data, no auth bypasses, one feature per PR.

## Layout

```
need-it/
├── apps/mobile/     # planned Expo + React Native app; only Android shell exists
├── web/             # company website — Vite + React + Tailwind
├── backend/         # the API — Django + DRF + Postgres
└── docs/            # the contract — PRD, design brief, state machine
```

| Surface | Path | Stack | Owner |
|---|---|---|---|
| Mobile app | `apps/mobile/` | Expo / React Native / TS (source not yet present) | **Frontend dev** |
| Website | `web/` | Vite / React / Tailwind | **Frontend dev** |
| API + state machine | `backend/` | Django / DRF / Postgres | **Backend founder** |
| Product contract | `docs/` | Markdown / PDF | everyone, together |

## Roles & ownership

Each person owns a lane. The API contract is the only thing that crosses lanes.

### 🎨 Frontend dev — `apps/mobile/` + `web/`
You own everything the user sees and touches.
- The app and the website are yours: design, components, screens, navigation, theming.
- You **render** state; you never **decide** it. What the app shows comes from the API.
  Need data or an action that doesn't exist? That's a conversation, not a workaround.
- **No business logic in the app.** Money math, status rules, who-can-do-what live in
  the backend. If you catch yourself writing a rule, stop.
- Build against `docs/userflow-v2.md`.

### ⚙️ Backend founder — `backend/`
You own the truth.
- The API, the database, and the **order state machine** are yours.
- Every status and transition is enforced server-side; the app asks, only the backend says.

### 🤝 The contract — `docs/`
- `userflow-v2.md` — the product contract: actors, auth, order spine.
- `state-machine.md` — the status vocabulary the server enforces.
- Status vocabulary: `open → accepted → purchased → handed_over → completed`
  (plus `cancelled`). Exact words, everywhere. They don't change without everyone agreeing.

## Repo rules (keep it healthy)

1. **Never commit `node_modules/`, `dist/`, build output, or `.idea/`.** Gitignored; if one slips through, purge before pushing.
2. **Never commit secrets.** No keys, tokens, or `.env` — use `.env.example`.
3. **Keep it small.** A fresh clone is megabytes. Dependencies are installed, not stored.
4. **Use a short-lived branch from `main`.** Do not push task work directly to `main`.
5. **Change the contract together.** Status names, API shapes, payment flow — discuss before coding.

## Quick start

```bash
# Mobile source is not present yet; see docs/local-development.md before setup.
# Web (in a separate terminal)
cd web
npm ci
npm run dev
```

In another terminal:

```bash
cd backend && pip install -r requirements.txt && python manage.py runserver
```

For the complete step-by-step backend, mobile app, website, and API test
procedure, see [`docs/local-development.md`](docs/local-development.md).

## Contributing

Read [`AGENTS.md`](AGENTS.md) first. Start each task from the latest `main`
on a short-lived branch; use `fix/<topic>` for fixes. Open a PR targeting
`main`, keep it to one feature or fix, and wait for both CI checks before
merge. Use [`docs/userflow-v2.md`](docs/userflow-v2.md) as the current client
contract.

To move existing work onto this flow, keep the old branch intact. Commit the
scoped changes there, then create a fresh branch from `origin/main` and
cherry-pick only the relevant commit or commits:

```bash
git fetch origin
git switch -c fix/<topic> origin/main
git cherry-pick <scoped-commit>
git push -u origin fix/<topic>
```

Review the new branch diff, run the checks in
[`docs/local-development.md`](docs/local-development.md), then open its PR
against `main`. For mixed commits, cherry-pick only the scoped commits; do not
carry unrelated changes into the new branch.
