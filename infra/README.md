# infra — prod runbook

Infrastructure for prod, written with [Alchemy](https://alchemy.run) `2.0.0-beta.88`. The decisions behind it are in [`docs/adr`](../docs/adr/README.md).

> **Status:** this runbook was written before the infrastructure code. The `vp run infra#…` scripts and stack files it names land with the `infra/` package; treat commands as the intended interface and fix this file if the code ends up differing.

## At a glance

| What                | Where                                                              |
| ------------------- | ------------------------------------------------------------------ |
| AWS account         | `personal-prod` (807128272793), region `eu-central-1`              |
| Human access        | SSO session `personal`, profile `personal-prod` (`ProdAdmin`)      |
| CI access           | Role `github-deploy-prod`, GitHub environment `production` only    |
| Alchemy state       | DynamoDB `alchemy-state` + S3 + KMS `alias/alchemy-state`, in prod |
| Web app             | `https://fullstackaws.dev` (CloudFront → Lambda + S3)              |
| Convex API          | `https://cloud.fullstackaws.dev`                                   |
| Convex HTTP actions | `https://site.fullstackaws.dev`                                    |
| Convex admin key    | SSM SecureString `/convex/prod/admin-key`                          |

Stacks:

- `src/bootstrap.ts`: hosted zone, GitHub OIDC provider, `github-deploy-prod` role with its deny guardrail, AWS Budget. Deployed by a human, rarely.
- `src/app.ts`: Convex platform, backend and functions, web app, AWS Backup plan, alarms, admin key parameter. Deployed by CI on every merge to `main`.

## Normal flow

1. Develop locally against local Convex (`vp run dev`).
2. Open a PR. `vp check` and `vp test` must pass.
3. Squash-merge into `main`. The `deploy` workflow runs `alchemy deploy --stage prod` in the `production` environment.

Nobody deploys prod by hand, except under [break-glass](#break-glass-deploy).

## One-time bootstrap

Run once, in order, from a clean checkout of `main`.

```bash
aws sso login --sso-session personal
export AWS_PROFILE=personal-prod AWS_REGION=eu-central-1
```

1. **Create the state store.** Creates the `alchemy-state` table, its S3 bucket and the `alias/alchemy-state` KMS key. CI refuses to create these, so this must run first.

   ```bash
   vp run infra#state:bootstrap   # alchemy state bootstrap --backend aws
   ```

2. **Deploy the bootstrap stack.** Needs the budget alert email in the environment.

   ```bash
   BUDGET_EMAIL=<you@example.com> vp run infra#deploy:bootstrap
   ```

   Note the hosted zone's four nameservers and the `github-deploy-prod` role ARN from the output.

3. **Point the domain at the zone.** The registration lives in `personal-management`.

   ```bash
   aws route53domains update-domain-nameservers \
     --profile personal-management --region us-east-1 \
     --domain-name fullstackaws.dev \
     --nameservers Name=<ns-1> Name=<ns-2> Name=<ns-3> Name=<ns-4>
   ```

   Wait until `dig NS fullstackaws.dev +short` returns the new nameservers before the first app deploy; ACM validation depends on it.

4. **Set up GitHub** with `gh`:
   - create the public repo `christianstamati/alchemy-stack-test` and push `main`
   - create the `production` environment, with deployment branches limited to `main`
   - set environment variables `AWS_ROLE_ARN`, `AWS_REGION=eu-central-1` and `ALERT_EMAIL`
   - create the `main` ruleset: PRs only, required checks (`vp check`, `vp test`), 0 approvals, squash only, no bypass

5. **First deploy.** Merge the first PR into `main`; CI deploys the app stack.

## Accessing prod Convex

Get the admin key (requires `ProdAdmin`):

```bash
aws ssm get-parameter --profile personal-prod \
  --name /convex/prod/admin-key --with-decryption \
  --query Parameter.Value --output text
```

**Dashboard**, run locally, then paste the admin key when asked:

```bash
docker run --rm -p 6791:6791 \
  -e NEXT_PUBLIC_DEPLOYMENT_URL=https://cloud.fullstackaws.dev \
  ghcr.io/convex/convex-dashboard:latest
# open http://localhost:6791
```

**CLI**, from `packages/backend`, for logs, data and environment variables:

```bash
export CONVEX_SELF_HOSTED_URL=https://cloud.fullstackaws.dev
export CONVEX_SELF_HOSTED_ADMIN_KEY=<admin key>
bunx convex logs
bunx convex data
bunx convex env list
```

Don't run `convex deploy` against prod by hand; functions ship through CI.

## Rolling back

There is no automatic rollback. Fix forward:

1. Open a `git revert <sha>` PR, or a fix PR.
2. Merge it. CI redeploys.

Caveats:

- Reverting functions works. A schema change already validated against data may need its own fix.
- A Convex backend image upgrade can't be undone (migrations only go forward).

## Break-glass deploy

Only when GitHub Actions can't deploy and prod needs a change. Prod must still match `main`.

```bash
aws sso login --sso-session personal
git fetch origin
git switch --detach origin/main
git status --porcelain            # must print nothing
vp install
AWS_PROFILE=personal-prod AWS_REGION=eu-central-1 \
  ALERT_EMAIL=<alert email> \
  vp run infra#deploy             # alchemy deploy --stage prod
```

Afterwards, note in the relevant PR or issue that a manual deploy happened and why.

## Upgrading the Convex backend

The image is pinned to `ghcr.io/convex/convex-backend:latest@sha256:<digest>` in `src/app.ts`. There is no scheduled upgrade. If you do upgrade:

1. Read the Convex release notes between the current and new versions.
2. Take a manual RDS snapshot (find the instance id in the RDS console or `aws rds describe-db-instances`):

   ```bash
   aws rds create-db-snapshot --profile personal-prod \
     --db-instance-identifier <instance-id> \
     --db-snapshot-identifier pre-convex-upgrade-$(date +%Y%m%d)
   ```

3. Open a PR that changes only the digest, and merge it.

## Backups and restore

- AWS Backup takes a daily RDS snapshot, kept 14 days.
- Convex file storage is not backed up.
- A restore creates a **new** RDS instance; it doesn't overwrite the current one. The procedure for pointing Convex at a restored instance is still to be written, once the stack exists and has been tested against a real restore.

## Monitoring and cost

- Alarms go by email (SNS topic, address from `ALERT_EMAIL`): ECS running tasks < 1, unhealthy load balancer target or 5xx responses, RDS CPU > 80% or free storage < 2 GiB, web Lambda errors.
- Logs for the Convex task and the web Lambda are kept 30 days.
- AWS Budget on `personal-prod`: $150/month, email at 80% and 100% actual and 100% forecast.

Approximate monthly cost (estimates, before traffic):

| Item                                    | ~USD/month |
| --------------------------------------- | ---------- |
| NAT gateway                             | 35         |
| Convex task (1 vCPU / 2 GB)             | 30         |
| Application Load Balancer               | 20         |
| RDS `db.t4g.micro`, 20 GiB              | 15         |
| Lambda, CloudFront, S3, backups, alarms | a few      |
| **Total**                               | **~100**   |
