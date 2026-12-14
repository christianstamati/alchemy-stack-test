# 0006. GitHub flow and how CI reaches prod

- Status: Accepted
- Date: 2026-12-14

## Context

Only a reviewed merge into `main` may change prod, and only GitHub may deploy it. Today there is one engineer, who owns the repo; GitHub doesn't let you approve your own PR.

The OIDC trust in Alchemy's CI guide (`repo:<owner>/<repo>:*`) would let any workflow run in the repo, including PR branches, get prod credentials.

## Decision

**Repository:** public, at `christianstamati/alchemy-stack-test`. Branch rulesets and protected environments are free and enforced on public repos. No secrets live in the repo.

**`main` ruleset:**

- Changes only through PRs; no direct pushes, force pushes or deletion.
- Required checks: `vp install`, `vp check` and `vp test`.
- Required approvals: 0 for now. Raise to 1 and add `CODEOWNERS` when a second engineer joins.
- Squash merges only. No bypass list.

**Deploys:**

- A GitHub Environment `production`, deployable only from `main`.
- The deploy workflow runs on push to `main` with `environment: production` and a `concurrency` group. It runs `alchemy deploy --stage prod`. There is no manual approval; the merge is the gate.
- `AWS_ROLE_ARN` and `AWS_REGION` are variables on the `production` environment.

**CI role:** `github-deploy-prod` in `personal-prod`, created by the bootstrap stack.

- Trust: GitHub's OIDC provider, only for `sub = repo:christianstamati@48362853/alchemy-stack-test@1496489611:environment:production` and `aud = sts.amazonaws.com`. GitHub issues immutable subjects for this repo, which include the owner and repo IDs, so a renamed or re-created repo with the same name gets no access.
- Permissions: `AdministratorAccess`, plus an inline **deny** on changing or deleting the bootstrap resources:
  - the `alchemy-state` table, its S3 bucket, and the `alias/alchemy-state` KMS key (including key deletion and policy changes)
  - the `fullstackaws.dev` hosted zone itself (record changes stay allowed)
  - the OIDC provider, and the role itself and its policies

GitHub-side setup (repo, environment, ruleset, variables) is done with the `gh` CLI, not Alchemy, so no GitHub token is stored in prod state.

## Consequences

- A PR workflow, a fork, or any job without the `production` environment can't assume the prod role.
- CI can manage the app but not its own foundations or its own permissions.
- A bad merge can still do anything else in the account; the account holds only prod, which limits the damage.
- The guardrail stops accidents, not a hostile workflow: with `AdministratorAccess`, CI could create a different role and use that.
- The code is public.
- Moving to an organization is needed before access can be limited to a subset of collaborators.
