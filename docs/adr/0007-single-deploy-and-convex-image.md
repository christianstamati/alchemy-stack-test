# 0007. One ordered deploy, Convex image pinned once

- Status: Accepted
- Date: 2026-12-14

## Context

A merge can change infrastructure, Convex functions (`packages/backend/convex`) and the web app at once. `Convex.Functions` pushes functions to a self-hosted backend during `alchemy deploy`, using the URL and admin key from `Convex.Backend`.

`Convex.Backend` rejects any image not pinned by digest, because Convex migrations only go forward: once a newer backend has touched the database, the older image can't run against it.

## Decision

**One deploy, in order:** `alchemy deploy --stage prod` runs:

1. `Convex.Platform`: network, load balancer, RDS, buckets.
2. `Convex.Backend`: the ECS service.
3. `Convex.Functions`: pushes the schema and functions; schema validation failures stop the deploy here.
4. `TanStackStart`: builds and ships the web app. Its `VITE_CONVEX_URL` is the URL `Convex.Functions` pushed to, so the site waits for the push and never builds if it fails.

**Convex image:** `ghcr.io/convex/convex-backend:latest@sha256:<digest>`, the digest of `latest` when the stack is first written. It is a constant in `infra/src/config.ts`. There is no planned upgrade process. The image is pulled from ghcr.io through the NAT gateway (`mirror` off), so deploys don't need Docker.

**Human access:** no hosted dashboard. The app stack writes the admin key to the SSM SecureString `/convex/prod/admin-key`, readable by `ProdAdmin` and CI. Humans run the dashboard image or the Convex CLI locally (see `infra/README.md`).

## Consequences

- The web app never ships against a backend whose functions failed to deploy.
- New functions must stay compatible with the previous web client, which may still be open in browsers.
- The admin key exists in Alchemy state and in SSM, both in prod, both encrypted.
- The backend version stays fixed until someone edits the digest. An upgrade can't be undone; take an RDS snapshot first.
- Task starts depend on ghcr.io being reachable.
