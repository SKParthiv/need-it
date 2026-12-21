# Deployment roadmap

This is a roadmap, not approval to change repository settings, spend money,
change providers, deploy to production, or enable live-money use. No dates or
unapproved capacity thresholds are set here. Keep the public pilot paused until
the hosting, database recovery, and customer-remedy gates below are verified.

## Current baseline

### Completed

- [PR #47](https://github.com/SKParthiv/need-it/pull/47) added the `test` and
  `web` CI checks and a manual, commit-pinned Render deployment workflow.
  `test` runs Django checks, migration drift checks, and backend tests against
  PostgreSQL 16. `web` runs `npm ci`, `npx tsc --noEmit`, and `npm run build`.
  Both workflows run on pull requests and pushes to `main`.
- [PR #49](https://github.com/SKParthiv/need-it/pull/49) corrected pilot
  payment and capacity behavior. [PR #50](https://github.com/SKParthiv/need-it/pull/50)
  added the web lockfile. [PR #51](https://github.com/SKParthiv/need-it/pull/51)
  documented branch and contributor lifecycle. These PRs are merged.
- The deploy workflow can run only by manual dispatch from `main`. It checks
  successful `test` and `web` runs for the exact dispatched commit, then sends
  Render a deploy request pinned to that commit. Render auto-deploy remains
  disabled. A successful hook response is not proof of a healthy deployment.
- The release procedure and current constraints are recorded in
  [`docs/deployment-lifecycle.md`](docs/deployment-lifecycle.md).

### Pending or blocked

- [PR #52](https://github.com/SKParthiv/need-it/pull/52), which records
  confirmed product context, is open. Its `test` and `web` checks pass; review
  and merge are still pending.
- [PR #46](https://github.com/SKParthiv/need-it/pull/46) is an older frontend
  overhaul. It remains open and predates the current two-check lifecycle; only
  its `web` check is reported as passing. Review it against the current product
  contract and decide what to migrate. Do not treat it as integrated work.
- `apps/mobile` contains `android/` only; integrated Android application source
  is not present.
- Same-origin web/API hosting is selected, with Cloudflare Pages retained as
  rollback, but implementation and feasibility validation are pending. The
  current API is on Render and the web client remains on Cloudflare Pages.
- The repository has no `main` branch protection or rulesets. GitHub has an
  environment named `main - needit-api` without protection rules and with admin
  bypass enabled. No `production` environment exists, although the deploy
  workflow references `production`.
- D15 records the confirmed target: platform-held helper collateral at
  registration, tag-ranked recommendations, eligible pre-acceptance chat,
  goods payment after purchase proof, and separate customer-proposed helper
  commission before OTP. These are product requirements, not shipped
  behavior. The current backend uses staff-maintained collateral, assigned-
  helper chat, one combined payment, and OTP at purchase. It does not prove
  custody or provider verification. Do not implement/use live until custody,
  provider eligibility, reconciliation, refund/remedy, and operational gates
  are approved and verified.
- Budget is zero. No paid resources, new services, or provider migration may
  proceed without a founder decision.

## Phases and gates

### 1. Close the product and lifecycle foundation

**Status:** In progress.

**Work**

- Review PR #52 against the deployed backend and current product contract.
  Merge only through the normal review and CI process; otherwise record its
  disposition.
- Review PR #46 against `docs/userflow-v2.md`, `docs/state-machine.md`, and
  `docs/api-reference.md`. Migrate only approved changes through a clean,
  focused PR, or leave the work parked and document its disposition.
- Keep contributor workflow, deployment procedure, and product decisions
  consistent. D15's collateral custody, payment-provider feasibility, and
  customer-remedy gates remain explicit launch blockers.

**Dependencies:** None.

**Exit criteria**

- Product and lifecycle decisions needed for the pilot are reviewed and
  recorded; no open PR is represented as merged or integrated.
- Changes intended for `main` pass both required checks and receive review.

### 2. Build the Android core journey

**Status:** Pending; Android source is not integrated.

**Work**

- Add the native Android app as the primary client. Keep iOS deferred and web
  retained.
- Implement the agreed customer and helper journey: SASTRA sign-in, errands,
  tag-ranked helper recommendations, eligible pre-acceptance chat that
  continues after acceptance, strict-below-collateral acceptance, purchase
  proof, goods payment, separate customer-proposed helper commission, helper
  receipt attestation, and customer-shown OTP handover.
- Keep provider-managed settlement conditional on verified provider/account/
  use-case eligibility. QR/direct helper payment is a non-escrow fallback.
  Keep the platform-held collateral path blocked until its legal and
  operational custody design is approved.
- Keep order and payment state server-owned. Follow the APIs and exact states
  in the product and state-machine contracts; do not add gateway, COD, shops,
  or client-side authorization.
- Add focused coverage for the journey and its failure states. Keep `test` and
  `web` green for every PR.

**Dependencies:** Phase 1 establishes the product contract. Backend endpoints
and response behavior must be confirmed before client integration.

**Exit criteria**

- The integrated Android client completes the agreed journey against the
  backend without inventing state transitions or product behavior.
- Relevant Android checks and end-to-end scenarios are documented and pass.

### 3. Prove backend behavior and PostgreSQL reliability

**Status:** Pending.

**Work**

- Verify API behavior against the target Android journey, including
  authorization, tag ranking, eligible pre-acceptance chat, strict collateral
  comparison, purchase proof, separate goods and commission payments,
  attestation versus provider verification, timeouts, cancellation, and OTP
  availability. Do not treat current combined-payment behavior as satisfying
  these requirements.
- Keep migrations reviewable and run backend checks and tests against
  PostgreSQL. CI uses PostgreSQL 16; production recovery must be verified
  separately.
- Document and rehearse database backup and restore with the selected
  provider. Verify access, health checks, migration behavior, and recovery
  steps; do not claim recovery guarantees that have not been tested.

**Dependencies:** Phase 1 contract review. This work can proceed alongside
Phase 2 once API behavior is stable.

**Exit criteria**

- Automated tests cover the supported flow and important failure cases.
- A restore rehearsal succeeds, and an operator can follow the recovery
  procedure without relying on unverified assumptions.

### 4. Measure scalability before optimizing

**Status:** Pending.

**Work**

- Establish a repeatable baseline for representative customer and helper
  journeys using the PostgreSQL-backed service.
- Measure database queries, connection use, request latency, and resource
  behavior. Identify evidenced bottlenecks before changing architecture.
- Compare observed capacity with a founder-approved pilot usage profile.
  Record any limits and remaining risks; do not invent a launch threshold.

**Dependencies:** Phases 2 and 3 provide a representative working journey and
a reliable test database. Measurement can begin as soon as both exist.

**Exit criteria**

- Baseline and bottlenecks are documented, and any optimization is tied to
  measured evidence.
- The founder accepts the measured capacity and remaining risks for the
  intended closed pilot.

### 5. Validate hosting, recovery, and same-origin feasibility

**Status:** Pending; hosting consolidation is selected but not implemented.

**Work**

- Validate same-origin web/API hosting without adding paid resources or
  services. Check routing, authentication, Google sign-in callbacks, CSRF,
  cookies or tokens, uploads, static assets, health checks, and API behavior.
- Confirm that the selected hosting arrangement supports verified database
  backup and restore, safe deploys, and operational access.
- Keep Cloudflare Pages as the rollback path while the same-origin approach is
  evaluated. Document the cutover and return path before any change.
- Record provider limits and costs. Stop for a founder decision before spend,
  a new service, or provider migration.

**Dependencies:** Phase 3 recovery evidence is required for exit and cutover.
Feasibility investigation can proceed alongside Phases 2 and 4; do not cut over
until those gates and owner approval are met.

**Exit criteria**

- A same-origin implementation and rollback path pass documented end-to-end
  checks, including sign-in, API calls, uploads, health, and database recovery.
- The founder approves the operating model and any required cost or provider
  change before it is applied.

### 6. Configure release controls with owner approval

**Status:** Pending; requires repository administrator access.

**Work**

- Protect `main` with pull-request review and the required `test` and `web`
  checks. Resolve the current lack of branch protection and rulesets.
- Reconcile the existing `main - needit-api` environment with the deploy
  workflow's `production` environment. Configure deployment protection and
  trusted approval as the owner decides; do not assume the names are
  interchangeable.
- Keep `RENDER_DEPLOY_HOOK_URL` only in the approved GitHub environment secret
  store. Do not copy it into source, roadmap, PR text, or chat.
- Preserve manual, exact-commit deployment. Do not enable automatic deploys or
  change the workflow without a reviewed decision.

**Dependencies:** Phase 5 confirms hosting and recovery. This configuration is
an owner/admin action, not contributor permission.

**Exit criteria**

- Required review and `test`/`web` checks protect `main`.
- The deploy workflow's environment has the intended protection and approved
  secret, and a permitted operator can run the exact-commit workflow.
- Settings match the approved release process; no unapproved bypass remains.

### 7. Rehearse rollback and operating procedures

**Status:** Pending.

**Work**

- Rehearse a failed application deploy and recovery to the prior healthy
  version; verify `/api/health/` and the deployed commit afterward.
- Rehearse database recovery using the provider-supported backup and restore
  process. Verify the app can operate against the recovered database.
- Define support ownership, incident escalation, request-ID collection,
  account access, customer communications, and a safe way to pause new orders.
- Define and verify the customer remedy and operational ownership for helper
  collateral, disputes, and any off-platform refund. Do not imply that
  collateral automatically reimburses customers or that PA escrow is a
  helper-collateral deposit.

**Dependencies:** Phases 3, 5, and 6.

**Exit criteria**

- Operators complete the application and database recovery rehearsals and can
  follow the support and pause procedures.
- The customer-remedy process is explicit, operationally verified, and
  approved by the founder before live-money activity.

### 8. Consider a small, closed SASTRA pilot

**Status:** Blocked until all prior gates pass and the founder approves.

**Work**

- Keep participation limited to the approved closed-pilot scope. Use the
  customer and helper journeys defined by the product contract.
- Monitor errors, order outcomes, disputes, support burden, and capacity.
  Pause activity if safety, recovery, or operating assumptions fail.
- Do not add iOS, public access, customer-funds custody, platform commission,
  or new services as part of this gate. Platform-held helper collateral and
  any provider-managed goods settlement remain blocked until their separate
  legal, provider, and operational gates pass.

**Dependencies:** Phases 1–7, including verified recovery and customer remedy,
plus explicit founder approval. Passing CI or deploying successfully alone is
not authorization to run a pilot.

**Exit criteria**

- The founder explicitly approves the pilot after reviewing test evidence,
  recovery rehearsals, measured capacity, operating procedures, and remaining
  risks.
- The pilot remains within the approved closed scope and can be paused safely.

## Work that can proceed in parallel

- After Phase 1 confirms the contract, Android journey work in Phase 2 and
  backend/PostgreSQL reliability work in Phase 3 can proceed together, with
  API agreements kept explicit.
- Hosting feasibility in Phase 5 can proceed alongside Phases 2–4 as
  investigation only. Do not cut over or incur costs before its dependencies
  and approvals are satisfied.
- Scalability measurement in Phase 4 can begin when the representative
  journey and reliable test database from Phases 2 and 3 are ready.
- Phase 6 settings and Phase 7 rehearsals remain gated by verified hosting
  and owner/admin approval.

## Founder and repository-admin checklist

These actions require account or administrator permission. Contributors can
prepare evidence and instructions, but must not perform these actions without
the required approval.

- [ ] Review and decide the disposition of open PRs #52 and #46; merge only
  reviewed work with required checks passing.
- [ ] Approve the same-origin hosting design and recovery evidence. Decide
  before any paid resource, new service, or provider migration.
- [ ] Configure `main` branch protection and required `test` and `web` checks.
- [ ] Reconcile the GitHub environment name with the workflow's `production`
  target; configure trusted deployment approval and the protected secret.
- [ ] Approve and observe manual deployment and rollback rehearsals. Do not
  enable Render auto-deploy as part of this roadmap.
- [ ] Define and verify D15 collateral custody, provider eligibility,
  dispute, and customer-remedy procedures.
- [ ] Explicitly approve any closed pilot and live-money use only after all
  gates pass.
