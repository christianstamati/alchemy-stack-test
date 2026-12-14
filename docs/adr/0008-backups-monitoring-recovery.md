# 0008. Backups, monitoring, and recovery

- Status: Partly superseded by [0009](0009-defer-backups-and-alarms.md): the AWS Backup plan and the CloudWatch alarms are removed. Log retention is removed by [0010](0010-teardown-switch-and-default-log-retention.md). The budget and the recovery rules still stand.
- Date: 2026-12-14

## Context

`Convex.Platform` doesn't set an RDS backup retention period, so the database gets the RDS default of 1 day. Prod Convex data lives in Postgres (documents) and S3 (file storage and modules). Alchemy has no automatic rollback: a failed deploy leaves what it already applied in place.

## Decision

**Backups (app stack):**

- An AWS Backup vault and plan take a daily snapshot of the RDS instance, kept for 14 days.
- Convex file storage is not backed up. The app stores no files today; revisit with a scheduled `npx convex export --include-file-storage` once it does.

**Monitoring:**

- CloudWatch Logs for the Convex task and the web Lambda are kept for 30 days (app stack).
- CloudWatch alarms (app stack) publish to the SNS topic `prod-alerts` (bootstrap stack). The topic has no subscriber by default; subscribe an address by hand (see `infra/README.md`), so no personal address lives in the repo or in CI:
  - the ECS service is running fewer than 1 task
  - the Convex backend, or the load balancer itself, returns 10+ 5xx responses in 5 minutes
  - RDS CPU above 80%, or free storage below 2 GiB
  - web Lambda errors
- An AWS Budget on `personal-prod` of $150/month, alerting through `prod-alerts` at 80% and 100% actual and 100% forecast (bootstrap stack).
- No synthetic uptime checks.

**Recovery:**

- Always fix forward: a `git revert` or fix PR, merged, redeployed by CI.
- Break-glass: if GitHub Actions is down, a human with `ProdAdmin` may deploy locally, only from a clean checkout of `origin/main`. Procedure in `infra/README.md`.

## Consequences

- Up to 14 days of database history can be restored; restores create a new RDS instance that must be wired back in.
- Deleted Convex files can't be recovered.
- Prod always matches `main`, including after a break-glass deploy.
- Reverting functions works; an already-validated schema change or a backend image upgrade may need its own fix.
