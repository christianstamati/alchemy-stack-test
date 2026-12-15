# 0004. Alchemy 2.0 beta, pinned, with AWS state in prod

- Status: Partly superseded by [0011](0011-stack-layout-and-prod-stage-guard.md): the stacks now live in `infra/stacks/`, the units in `infra/src/`. Everything else stands.
- Date: 2026-12-14

## Context

We want infrastructure as code with Alchemy 2.0, which is in beta. On npm, the `latest` tag of `alchemy` is `2.0.0-beta.88`; the `next` tag is stale. APIs change between betas.

Alchemy records every resource it creates, including encrypted secrets (the Convex instance secret, admin key and database password), and both CI and humans need that record.

## Decision

- **Code location:** a dedicated `infra/` workspace package containing two stacks:
  - `infra/src/bootstrap.ts`, deployed once by a human. It holds the hosted zone, the GitHub OIDC provider, the CI deploy role and the AWS Budget.
  - `infra/src/app.ts`, deployed by CI. It holds Convex, the web app and the admin key parameter.
- **Versions:** `alchemy`, `@alchemy.run/aws` and `@alchemy.run/convex` are pinned at exactly `2.0.0-beta.88`. Upgrades are deliberate PRs.
- **State:** `AWS.state()` in `personal-prod`: a DynamoDB table `alchemy-state`, an S3 bucket for large records, and the KMS key `alias/alchemy-state`.
- **The state store is not created by a stack.** It is created once with `alchemy state bootstrap --backend aws`; CI won't create it. Both stacks keep their state in it. Likewise `alchemy provider aws bootstrap` creates the assets bucket Lambda deploys upload to.
- Shared constants (account, domain, names, the Convex image) live in `infra/src/config.ts`, so the bootstrap guardrail and the resources it protects can't drift apart.

## Consequences

- Beta dependencies stay out of `apps/web` and `packages/backend`; the web app only gains `@alchemy.run/frontend-frameworks`.
- Everything prod needs, including its state, lives in the prod account.
- Only `ProdAdmin` and the CI role can read state. The CI role is denied changing or deleting the state store (see [0006](0006-github-flow-and-ci-access.md)).
- Beta upgrades may break; pinning makes that a choice rather than a surprise.
