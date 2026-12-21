---
name: 📱 Frontend: push YOUR code safely
about: Steps for the frontend dev to land existing work without breaking the repo
title: ""
labels: guide, frontend
assignees: ""
---

# Landing your app code without breaking anything

The Expo/React Native source is not present yet. Follow this workflow for
changes to the current web client or future mobile source.

## 1. Sync first (always)
```bash
git switch main
git pull --ff-only origin main
git switch -c feature/short-topic
```

Use short-lived `feature/<topic>`, `fix/<topic>`, or `ops/<topic>` branches.
Do not push directly to `main`, force-push, or create long-lived `develop`,
`release`, or `staging` branches without a separate decision.

## 2. Convert existing work safely

For an existing PR, keep its branch and focused scope when possible. Update it
from the latest `main` with GitHub's **Update branch** button or merge the
latest remote into your feature branch (`origin/main` for a direct branch,
`upstream/main` for a fork), then push normally. Do not force-push or rewrite
shared history. If the branch mixes unrelated work, create a clean branch from
current `main`, cherry-pick only the commits for this PR, verify the diff and
checks, and close the old PR only after the replacement is ready for review.

## 3. Put your code in the right place
- App source → `apps/mobile/`
- Website source → `web/`
- Nothing loose at the repo root.

## 4. Clean before commit — this is the big one
Delete these from your working copy **before** `git add`; they must never be committed:
```
node_modules/     dist/     .expo/     .idea/     .env
```
`git status` should show only real source files. If you see thousands of files, stop.

## 5. Tests
- For web changes, run `npm ci`, `npx tsc --noEmit`, and `npm run build` in `web/`.
- The Expo/React Native source is not present yet; do not claim mobile builds passed.
- Add or adjust tests for new behavior. See `docs/local-development.md`.

## 6. Commit & PR
```bash
git add apps/mobile web
git commit -m "Describe one focused change"
git push origin feature/short-topic
```
Open a pull request into `main`. Never push directly to `main`.

## Current pilot contract

D15 records a product target with separate goods payment, helper commission,
platform-held helper collateral, eligible customer-helper chat, and OTP
handover. These requirements are not all implemented or approved for live use.
Do not select a provider, add a new service, or treat a QR or app attestation
as escrow or provider verification. Read `docs/userflow-v2.md` and
`docs/decisions.md` before changing payment, collateral, chat, or trust flows.
