## Summary

<!-- Describe one focused feature or fix. -->

## Scope

- [ ] One feature or fix only.
- [ ] Short-lived `feature/`, `fix/`, or `ops/` branch from current `main`, targeting `main`.
- [ ] No direct pushes to `main`, force-pushes, or long-lived `develop`/`release`/`staging` branches without a separate decision.
- [ ] UI changes follow `docs/userflow-v2.md`, `docs/state-machine.md`, and `docs/api-reference.md`.
- [ ] No client-side authorization, mock production data, payment-gateway UI, or commission UI.
- [ ] No credentials, real personal data, build output, or dependency folders included.

## Verification

- [ ] Web: `npm ci`, `npx tsc --noEmit`, and `npm run build` in `web/`.
- [ ] Backend/API changes: `python manage.py check`, `python manage.py makemigrations --check --dry-run`, and `python manage.py test` in `backend/`.
- [ ] Mobile: list the exact checks run; the Expo source is not present yet.
- [ ] UI changes include screenshots or a short recording.

## Notes for review

<!-- List API changes, risks, migration impact, and any checks not run. -->
