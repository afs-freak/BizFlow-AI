# Git workflow

This document proposes a workflow for BizFlow AI. It does not assert that branches, pull requests or releases already exist.

## Branches

- `main` holds reviewed release changes.
- `develop` collects work for the next release.
- Create feature branches from `develop` using `feature/<short-description>`.
- Use `fix/<short-description>` for fixes and `docs/<short-description>` for documentation.
- Use `hotfix/<short-description>` from `main` for urgent release fixes. Bring the reviewed fix back to `develop` through a pull request.

## Commit messages

Use Conventional Commits with a concise description, such as `feat: add customer history`, `fix: preserve invoice status`, `test: cover payment totals` or `docs: update setup instructions`.

## Pull requests

1. Branch from the appropriate base and commit a focused change.
2. Run `npm test` and `npm run build`. Run Prisma validation when the schema changes.
3. Push the branch and open a pull request targeting `develop`, or `main` for a release or hotfix.
4. Include the problem, change summary, test results and any migration or deployment notes.
5. Request review, resolve feedback and rerun affected checks before merging.

## Review checklist

- The change matches the described business behavior.
- Tests cover the changed behavior and relevant error cases.
- The frontend and backend contracts agree.
- Schema changes include migration notes and a rollback plan.
- Documentation and setup instructions reflect the change.
- No generated build output or local business data is included.

## Merge strategy

Squash feature and fix pull requests into `develop` to keep the change history readable. Merge release pull requests from `develop` into `main` with a merge commit to retain release ancestry. Review hotfixes into `main` and carry the same changes back to `develop`.

## Example workflow

Assuming the branches exist on the remote,

```sh
git switch develop
git pull --ff-only
git switch -c feature/customer-history
npm test
npm run build
git add backend frontend docs
git commit -m "feat: add customer interaction history"
git push -u origin feature/customer-history
```

Open a pull request from `feature/customer-history` to `develop`. For a release, open a separate pull request from `develop` to `main` after review.
