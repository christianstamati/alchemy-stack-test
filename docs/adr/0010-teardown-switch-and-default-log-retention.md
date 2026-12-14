# 0010. Teardown switch, default log retention

- Status: Accepted
- Date: 2026-12-14

## Context

We want to slim the app stack further and to be able to tear prod down and rebuild it, to test that the stack can be recreated from code.

Teardown is blocked by design: `Convex.Platform` and `Convex.Backend` protect the database from deletion and refuse to delete non-empty buckets, and the website's asset bucket refuses to delete its files. Alchemy's guidance is to turn protection off and deploy before destroying.

## Decision

- **No log retention settings.** Drop `logRetention` on `Convex.Backend` and the `WebsiteServerLogs` log group. Logs keep CloudWatch's default: never expire.
- **An explicit teardown switch.** `infra/src/app.ts` reads `ALLOW_DESTROY` (default off). When set, it turns off deletion protection on the platform and the backend and sets `forceDestroy` on the website. Teardown is: deploy with `ALLOW_DESTROY=1`, then `alchemy destroy`, both by a human with `ProdAdmin` (procedure in `infra/README.md`).
- **Manual redeploy.** The `Deploy` workflow also runs on `workflow_dispatch`, so `main` can be redeployed after a teardown without a new commit. The `production` environment still only accepts runs from `main`.

## Consequences

- Log storage grows without bound; at current volume the cost is negligible.
- CI never sets `ALLOW_DESTROY`, so a merge can't remove protection.
- Teardown deletes all prod data. With no backups ([0009](0009-defer-backups-and-alarms.md)) it can't be undone.
