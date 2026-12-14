# 0002. Self-host Convex on AWS with RDS Postgres

- Status: Accepted
- Date: 2026-12-14

## Context

Prod needs its own Convex instance and its own database, isolated inside `personal-prod`. The alternative was Convex Cloud, which keeps data outside our AWS account.

Alchemy's `@alchemy.run/convex` package provides `Convex.Platform` (shared infrastructure) and `Convex.Backend` (one Convex backend) for self-hosting on AWS.

## Decision

Self-host Convex in `personal-prod` using `Convex.Platform` and `Convex.Backend`:

- **Network:** a VPC across 2 availability zones, a single NAT gateway, and an S3 gateway endpoint.
- **Load balancer:** an internet-facing ALB, HTTPS only (`ELBSecurityPolicy-TLS13-1-2-2021-06`), with HTTP redirected.
- **Backend:** one ECS Fargate task, 1 vCPU / 2 GB, ARM64.
- **Database:** one RDS Postgres 17 instance, `db.t4g.micro`, 20 GiB gp3, encrypted, private, deletion protection on. Only Convex uses it; no application code connects to Postgres directly.
- **Storage:** the S3 buckets `Convex.Platform` creates for files, modules, exports, snapshot imports and search.

## Consequences

- All prod data stays in our account.
- We own upgrades, backups and capacity (see [0007](0007-single-deploy-and-convex-image.md), [0008](0008-backups-monitoring-recovery.md) and [0009](0009-defer-backups-and-alarms.md)).
- RDS is single-AZ by design: `Convex.Platform` places it in the backend's availability zone for latency and exposes no Multi-AZ option. An AZ outage takes prod down.
- Fixed cost is roughly $100/month (NAT ~$35, ALB ~$20, Fargate ~$30, RDS ~$15). These are estimates.
- Both sizes can be raised later with a redeploy. Resizing RDS causes a short outage.
