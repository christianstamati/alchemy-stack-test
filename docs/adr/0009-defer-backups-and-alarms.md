# 0009. Defer backups and alarms

- Status: Accepted
- Date: 2026-12-14
- Supersedes: the backup and alarm parts of [0008](0008-backups-monitoring-recovery.md)

## Context

[0008](0008-backups-monitoring-recovery.md) added an AWS Backup vault, plan, selection and IAM role (daily RDS snapshots kept 14 days) and six CloudWatch alarms publishing to `prod-alerts`. We want the configuration slimmer for now and will design backups and monitoring properly in a later step.

## Decision

Remove from the app stack:

- the AWS Backup vault, plan, selection and its IAM role
- all CloudWatch alarms (Convex not running, Convex and load balancer 5xx, RDS CPU and free storage, web Lambda errors)

Alchemy deletes them on the next deploy because they are no longer declared.

Kept:

- 30-day log retention for the Convex task and the web Lambda (removed later by [0010](0010-teardown-switch-and-default-log-retention.md))
- the `prod-alerts` SNS topic and the $150 budget (bootstrap stack)
- RDS deletion protection, and the recovery rules from 0008 (fix forward, break-glass)

## Consequences

- Database history is only what RDS keeps by default: automated backups for 1 day, plus a final snapshot if the instance is deleted. A bad day noticed late can't be undone. Take a manual snapshot before risky changes.
- Nothing alerts on an outage or on errors; only the budget still notifies `prod-alerts`.
- Revisit both before the app holds data that matters.
