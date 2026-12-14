# 0001. Prod is the only deployed environment

- Status: Accepted
- Date: 2026-12-14

## Context

The AWS organization already separates accounts: `personal-management` (706655923704), `personal-dev` (840448280878) and `personal-prod` (807128272793), all in `eu-central-1`. We considered a shared dev platform in `personal-dev`: one Postgres server, a Convex backend on ECS per stage, and one CloudFront distribution routing to each stage.

Convex runs fully on a developer's machine (`convex dev` with a local backend), so a shared dev environment buys little for its cost and upkeep.

## Decision

Deploy only **prod**, into `personal-prod`. There is no shared dev platform and no per-developer or per-PR stages in AWS.

The workflow is: develop locally against local Convex → open a PR → checks pass and the owner merges into `main` → GitHub Actions deploys prod.

`personal-dev` is not used by this project.

## Consequences

- One environment to pay for, secure and operate.
- A change is first exercised on AWS when it reaches prod. Local Convex and the PR checks are the only gate before that.
- Infrastructure code is still stage-aware (`--stage prod`), so adding a stage later doesn't need a rewrite, but nothing is designed for it now.
