# Release lifecycle

This is the minimum release process for the current stack. It adds no staging
service or long-lived development branch. The API deploys to Render; the web
client remains a separate Cloudflare Pages deployment until the hosting
consolidation is completed.

## Branch and pull request flow

1. Create a short-lived `feature/<topic>`, `fix/<topic>`, or `ops/<topic>`
   branch from the latest `main`.
2. Open a pull request into `main`. Keep each PR to one feature or fix.
3. Wait for both required checks:
   - `test` — Django checks, migration drift check, and backend tests against
     PostgreSQL 16.
   - `web` — `npm ci`, TypeScript check, and production build.
4. Merge only after both checks pass and review comments are resolved. Do not
   push directly to `main` or force-push. Branch protection is not configured
   yet; see repository-owner setup below.
5. Use short-lived branches; do not create `develop`, `release`, or `staging`
   branches without a real staging environment and a separate decision.

Both CI workflows run for every pull request and every push to `main`; neither
uses path filters. A docs-only or mobile-only change therefore still receives
both check results for branch protection.

### Moving existing work to this flow

Keep an existing focused PR branch when possible. Update it from the latest
`main` with GitHub's **Update branch** button or merge the latest `main` into
the feature branch, then push normally. Do not force-push or rewrite shared
history. If the branch contains unrelated work, create a clean short-lived
branch from the latest `main`, cherry-pick only the commits that belong to the
PR, verify its diff and checks, and close the old PR only after the replacement
is ready for review.

## Render API deployment

Render auto-deploy stays disabled. Production deployment is deliberately
manual while hosting and data recovery are not approved for a live pilot.

1. Confirm the latest `main` commit has successful `test` and `web` runs.
2. In GitHub Actions, select **Deploy**, choose `main`, and run the workflow.
3. Approve the `production` environment deployment when GitHub prompts.
4. The workflow rechecks both CI results for the dispatched commit and sends
   Render a deploy hook request pinned to that exact commit SHA.
5. In Render, confirm the deploy used that SHA and passed its
   `/api/health/` health check. Do not treat a successful hook response as
   proof that the service is healthy.
6. If the deploy fails, use Render's dashboard to redeploy the previous
   successful deploy, then verify `/api/health/`.

The workflow requires the `RENDER_DEPLOY_HOOK_URL` secret in the GitHub
`production` environment. Do not put the hook URL in source, a PR, or chat.
The workflow fails explicitly if the secret is missing or either CI run did
not succeed.

## Repository-owner setup

These settings require repository administrator access and are not changed by
this PR:

1. Open **Settings → Branches** and add a protection rule for `main`.
2. Require a pull request before merging. Require the `test` and `web` status
   checks and require the branch to be up to date before merging.
3. Require conversation resolution; block force pushes and branch deletion.
   Require one approval only when another maintainer is available to review.
4. Open **Settings → Environments**, create `production`, and add a trusted
   required reviewer. Then add `RENDER_DEPLOY_HOOK_URL` as an environment
   secret only after hosting and recovery are approved.
5. Keep Render's `autoDeploy` disabled. Confirm the Render health check path
   is `/api/health/`.

The GitHub repository currently has no `main` branch protection rule and no
`production` environment configured. Until the owner completes the setup,
merging is not protected and the manual deploy workflow cannot perform a
production deploy.

## Scope and remaining gate

This pipeline verifies both clients but deploys only the Render API. Cloudflare
Pages remains separate and may deploy from `main` through its own Git
integration. The selected web/API co-hosting change is not part of this
pipeline change. Keep the live pilot paused until hosting, database recovery,
and the manual customer-remedy process are explicitly verified.
