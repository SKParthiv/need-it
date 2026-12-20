---
name: 🤝 How to contribute (start here)
about: The safe, exact steps for pushing code — for GitHub newcomers
title: ""
labels: guide
assignees: ""
---

# How to contribute to Need It (safe steps)

Welcome! Follow these exactly and you can't break anything. When in doubt, stop and ask.

## One-time setup

If you have write access, clone this repository:
   ```bash
   git clone https://github.com/SKParthiv/need-it.git
   cd need-it
   ```

If you do not have write access, fork this repo, clone your fork, and add
the main repo as `upstream`:
   ```bash
   git clone https://github.com/<you>/need-it.git
   cd need-it
   git remote add upstream https://github.com/SKParthiv/need-it.git
   ```

## Every time you start work

For a direct branch in this repository:
```bash
git switch main
git pull --ff-only origin main
git switch -c feature/short-topic
```

Use a short-lived `feature/<topic>`, `fix/<topic>`, or `ops/<topic>` branch.
For a fork, sync from `upstream/main` before creating your branch. Never work
directly on `main`, and do not create long-lived `develop`, `release`, or
`staging` branches without a separate decision.

## Converting existing work

Keep an existing PR's branch and scope when possible. Update it from the latest
`main` using GitHub's **Update branch** button or merge the right remote:
`origin/main` for a direct branch, `upstream/main` for a fork. Push normally.
Do not force-push or rewrite shared history. If the branch contains unrelated
work, create a clean short-lived branch from the latest `main`, cherry-pick
only the commits for this PR, verify the new diff and checks, and close the old
PR only after the replacement is ready for review.

## Before you push
- [ ] Read `AGENTS.md` and the current product/API contract in `docs/`.
- [ ] `node_modules/`, `dist/`, `.expo/`, `.idea/`, and `.env` are NOT in your changes.
- [ ] No secrets anywhere.
- [ ] Run the checks for changed areas from `docs/local-development.md`.
- [ ] Keep the PR to one feature or fix; include screenshots for visible UI changes.

## Push & PR
```bash
git push origin feature/short-topic
```
Open one focused pull request into `main`. Backend CI (`test`) and Web CI
(`web`) run for every pull request; wait for both checks. `main` was
unprotected at the last repository check, so do not push directly to it; the
owner merges PRs.

## The golden rule
**If `git` shows you something you didn't expect — stop, don't force anything, ask.**
Conflicts are normal; we'll resolve them together.
