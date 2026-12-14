# 0005. Web app on a classic Lambda behind CloudFront

- Status: Accepted
- Date: 2026-12-14

## Context

`apps/web` is TanStack Start with server rendering (`@tanstack/react-router-ssr-query`). Alchemy's `AWS.Website.TanStackStart` helper deploys it as a server function, a private S3 bucket for assets, and one CloudFront distribution that routes built files to S3 and everything else to the server.

The helper's default server type, a Lambda Web Function, is not available in `eu-central-1`. Lambda can't run Bun.

## Decision

- Use `TanStackStart` with `server: "function"`: a classic Lambda on **Node 24** in **`eu-central-1`**, with a streaming Function URL.
- Assets go in S3 behind the same CloudFront distribution. The distribution serves `fullstackaws.dev`, redirects `www`, and uses `cloudfrontUrl: false` so the `*.cloudfront.net` address redirects to the domain.
- `VITE_CONVEX_URL=https://cloud.fullstackaws.dev` is passed in at build time.
- Bun and Vite+ still install and build; only the deployed server runs on Node.

## Consequences

- The app and Convex are in the same region, so server rendering reaches Convex with low latency.
- No change to the app's architecture; the existing `vite.config.ts` needs no adapter.
- Cold starts after idle periods.
- The Lambda's role can't be given extra permissions through the helper; anything that needs AWS access goes through a separate function.
