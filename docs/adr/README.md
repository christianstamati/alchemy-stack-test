# Architecture Decision Records

Each record captures one decision: the context, what we chose, and what it costs us. Records are immutable once accepted; to change a decision, add a new record that supersedes the old one and update the old one's status.

| #                                                         | Decision                                         | Status                          |
| --------------------------------------------------------- | ------------------------------------------------ | ------------------------------- |
| [0001](0001-prod-only-no-shared-dev.md)                   | Prod is the only deployed environment            | Accepted                        |
| [0002](0002-self-hosted-convex-on-aws.md)                 | Self-host Convex on AWS with RDS Postgres        | Accepted                        |
| [0003](0003-dns-and-hostnames.md)                         | `fullstackaws.dev` zone in prod, flat hostnames  | Accepted                        |
| [0004](0004-alchemy-beta-and-state.md)                    | Alchemy 2.0 beta, pinned, with AWS state in prod | Partly superseded by 0011       |
| [0005](0005-web-app-on-lambda.md)                         | Web app on a classic Lambda behind CloudFront    | Accepted                        |
| [0006](0006-github-flow-and-ci-access.md)                 | GitHub flow and how CI reaches prod              | Accepted                        |
| [0007](0007-single-deploy-and-convex-image.md)            | One ordered deploy, Convex image pinned once     | Accepted                        |
| [0008](0008-backups-monitoring-recovery.md)               | Backups, monitoring, and recovery                | Partly superseded by 0009, 0010 |
| [0009](0009-defer-backups-and-alarms.md)                  | Defer backups and alarms                         | Accepted                        |
| [0010](0010-teardown-switch-and-default-log-retention.md) | Teardown switch, default log retention           | Accepted                        |
| [0011](0011-stack-layout-and-prod-stage-guard.md)         | Stack layout, prod-only stage guard              | Accepted                        |
| [0012](0012-admin-app-without-auth.md)                    | Admin app, deployed without auth                 | Accepted                        |

The operational procedures that follow from these decisions are in [`infra/README.md`](../../infra/README.md).
