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
both check results for branch protection. `main` currently requires both
`test` and `web`, strict up-to-date branches, one approving review including a
CODEOWNER, resolved conversations, and blocks force-pushes and deletion.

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

## Repository-owner setup and current blockers

The `main` branch protection is active with required `test` and `web` checks,
one CODEOWNER approval, conversation resolution, strict up-to-date branches,
and no force-push or branch-deletion allowance.

The GitHub `production` environment exists and is restricted to protected
branches. Add `RENDER_DEPLOY_HOOK_URL` as an environment secret from the
Render service's Deploy Hook settings; never put the hook URL in source or
chat. The secret is not currently configured, so the deploy workflow will
stop before triggering Render.

Keep Render `autoDeploy` disabled. Confirm the exact API hostname,
`/api/health/`, and deployed commit in Render after deployment. Cloudflare
Pages deploys separately through its Git integration; verify that integration
uses the `main` branch and `web/` build settings.

## Scope and remaining gate

This pipeline verifies both clients but deploys only the Render API. Cloudflare
Pages remains separate and may deploy from `main` through its own Git
integration. The selected web/API co-hosting change is not part of this
pipeline change. Keep the live pilot paused until hosting, database recovery,
and the manual customer-remedy process are explicitly verified.
