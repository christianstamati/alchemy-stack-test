# infra — prod runbook

Infrastructure for prod, written with [Alchemy](https://alchemy.run) `2.0.0-beta.88`. The decisions behind it are in [`docs/adr`](../docs/adr/README.md).

## At a glance

| What                | Where                                                              |
| ------------------- | ------------------------------------------------------------------ |
| AWS account         | `personal-prod` (807128272793), region `eu-central-1`              |
| Human access        | SSO session `personal`, profile `personal-prod` (`ProdAdmin`)      |
| CI access           | Role `github-deploy-prod`, GitHub environment `production` only    |
| Alchemy state       | DynamoDB `alchemy-state` + S3 + KMS `alias/alchemy-state`, in prod |
| Web app             | `https://fullstackaws.dev` (CloudFront → Lambda + S3)              |
| Admin app           | `https://admin.fullstackaws.dev` (same setup, no auth: ADR 0012)   |
| Convex API          | `https://cloud.fullstackaws.dev`                                   |
| Convex HTTP actions | `https://site.fullstackaws.dev`                                    |
| Convex admin key    | SSM SecureString `/convex/prod/admin-key`                          |
| Alerts              | SNS topic `prod-alerts` (budget only, for now)                     |

Files. `stacks/` holds the two composition roots (name, providers, state, outputs); `src/` holds the units they wire together.

- `stacks/bootstrap.ts`: the `Bootstrap` stack. Deployed by a human, rarely.
- `stacks/app.ts`: the `App` stack. Deployed by CI on every merge to `main`.
- `src/config.ts`: account, domain, names and the pinned Convex image, shared by both stacks.
- `src/stage.ts`: the prod-only guard both stacks run first. Any stage other than `prod`, including Alchemy's `live_<user>` default when `--stage` is missing, fails before a resource is planned.
- `src/teardown.ts`: the `ALLOW_DESTROY` switch.
- `src/paths.ts`: repo paths anchored to the file, so the stacks run from any directory.
- Bootstrap units: `src/Zone.ts` (hosted zone), `src/Alerts.ts` (alerts topic, AWS Budget), `src/GitHubDeploy.ts` (GitHub OIDC provider, `github-deploy-prod` role with its deny guardrail).
- App units: `src/Convex.ts` (Convex platform, backend, admin key parameter, functions), `src/Website.ts` (a TanStack Start site; the stack uses it for `apps/web` as `Website` and `apps/admin` as `AdminWebsite`).

## Normal flow

1. Develop locally against local Convex (`vp run dev`).
2. Open a PR. The `check` job (`vp check`, `vp test`) must pass.
3. Squash-merge into `main`. The `Deploy` workflow runs `alchemy deploy stacks/app.ts --stage prod` in the `production` environment.

Nobody deploys the app stack by hand, except under [break-glass](#break-glass-deploy).

## Local setup for humans

Every command below runs from `infra/` with an Alchemy profile that points at the `personal-prod` SSO profile. Create it once:

```bash
aws sso login --sso-session personal
cd infra
./node_modules/.bin/alchemy profile create prod
./node_modules/.bin/alchemy profile edit --profile prod --add AWS --method sso --set ssoProfile=personal-prod
export AWS_REGION=eu-central-1
```

`A=./node_modules/.bin/alchemy` below is shorthand for the local CLI.

## One-time bootstrap

Already done for this account on 2026-12-14. Kept here to rebuild from scratch.

1. **Create the state store and the assets bucket.** CI refuses to create either.

   ```bash
   $A state bootstrap --backend aws --profile prod
   $A provider aws bootstrap --aws-profile personal-prod --region eu-central-1
   ```

2. **Deploy the bootstrap stack.** Note the four nameservers it prints.

   ```bash
   $A deploy stacks/bootstrap.ts --stage prod --profile prod
   ```

3. **Point the domain at the zone.** The registration lives in `personal-management`.

   ```bash
   aws route53domains update-domain-nameservers \
     --profile personal-management --region us-east-1 \
     --domain-name fullstackaws.dev \
     --nameservers Name=<ns-1> Name=<ns-2> Name=<ns-3> Name=<ns-4>
   ```

   Wait until `dig SOA fullstackaws.dev +short @8.8.8.8` shows one of the new nameservers before the first app deploy; certificate validation depends on it.

4. **Set up GitHub** with `gh` (done for `christianstamati/alchemy-stack-test`):
   - public repo; squash merges only; delete branches after merge
   - environment `production`, deployable from `main` only, with variables `AWS_ROLE_ARN` (the bootstrap output) and `AWS_REGION=eu-central-1`
   - ruleset `main`: no deletion or force push, PRs required (0 approvals, squash only), required status check `check`, no bypass

5. **First deploy.** Merge a PR into `main`; CI deploys the app stack.

## Getting alerts

The `prod-alerts` topic has no subscriber until you add one. To get email:

```bash
aws sns subscribe --profile personal-prod --region eu-central-1 \
  --topic-arn arn:aws:sns:eu-central-1:807128272793:prod-alerts \
  --protocol email --notification-endpoint <your address>
```

Then confirm the subscription from the email AWS sends.

## Accessing prod Convex

Get the admin key (requires `ProdAdmin`):

```bash
aws ssm get-parameter --profile personal-prod --region eu-central-1 \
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
cd infra
AWS_REGION=eu-central-1 $A deploy stacks/app.ts --stage prod --profile prod
```

Afterwards, note in the relevant PR or issue that a manual deploy happened and why.

## Tearing down and rebuilding the app stack

Deletes all prod data (database, buckets, the admin key) and everything in the `App` stack. The bootstrap stack (zone, deploy role, budget, alerts topic) and the state store stay. Run from a clean checkout of `origin/main`, as for break-glass.

```bash
cd infra
export AWS_REGION=eu-central-1
# 1. Lift deletion protection on the database and allow non-empty buckets to go.
ALLOW_DESTROY=1 $A deploy stacks/app.ts --stage prod --profile prod --yes
# 2. Delete the stack.
ALLOW_DESTROY=1 $A destroy stacks/app.ts --stage prod --profile prod --yes
```

To rebuild, run the `Deploy` workflow on `main` (`gh workflow run deploy.yml --ref main`) or merge any PR. The new backend starts with an empty database and a new admin key.

## Upgrading the Convex backend

The image is pinned to `ghcr.io/convex/convex-backend:latest@sha256:<digest>` in `src/config.ts`. There is no scheduled upgrade. If you do upgrade:

1. Read the Convex release notes between the current and new versions.
2. Take a manual RDS snapshot (find the instance id with `aws rds describe-db-instances --profile personal-prod`):

   ```bash
   aws rds create-db-snapshot --profile personal-prod --region eu-central-1 \
     --db-instance-identifier <instance-id> \
     --db-snapshot-identifier pre-convex-upgrade-$(date +%Y%m%d)
   ```

3. Open a PR that changes only the digest, and merge it.

## Backups

Deferred (see [ADR 0009](../docs/adr/0009-defer-backups-and-alarms.md)). The only protection today is what RDS does by default: automated backups kept 1 day, and a final snapshot if the database is ever deleted (deletion protection is on). Take a manual snapshot before anything risky, as in [Upgrading the Convex backend](#upgrading-the-convex-backend). Convex file storage is not backed up.

## Monitoring and cost

- No CloudWatch alarms for now (see [ADR 0009](../docs/adr/0009-defer-backups-and-alarms.md)); nothing tells you if prod goes down.
- Logs for the Convex task and the web Lambda are kept forever (CloudWatch default); see [ADR 0010](../docs/adr/0010-teardown-switch-and-default-log-retention.md).
- AWS Budget `prod-monthly`: $150/month, alerting at 80% and 100% actual and 100% forecast.

Approximate monthly cost (estimates, before traffic):

| Item                        | ~USD/month |
| --------------------------- | ---------- |
| NAT gateway                 | 35         |
| Convex task (1 vCPU / 2 GB) | 30         |
| Application Load Balancer   | 20         |
| RDS `db.t4g.micro`, 20 GiB  | 15         |
| Lambda, CloudFront, S3      | a few      |
| **Total**                   | **~100**   |
