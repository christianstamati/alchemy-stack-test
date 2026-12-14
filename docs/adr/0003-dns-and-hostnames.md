# 0003. `fullstackaws.dev` zone in prod, flat hostnames

- Status: Accepted
- Date: 2026-12-14

## Context

`fullstackaws.dev` is registered with Route 53 Domains in `personal-management`. No account had a hosted zone for it. Convex and CloudFront both need DNS records and ACM certificates for the domain.

## Decision

- The **whole `fullstackaws.dev` hosted zone lives in `personal-prod`**. The bootstrap stack creates it, and the registration in `personal-management` is pointed at its nameservers once.
- Hostnames:

| Hostname                 | Serves                                                  |
| ------------------------ | ------------------------------------------------------- |
| `fullstackaws.dev`       | Web app (CloudFront)                                    |
| `www.fullstackaws.dev`   | Redirect to the apex                                    |
| `cloud.fullstackaws.dev` | Convex API and WebSocket (port 3210); `VITE_CONVEX_URL` |
| `site.fullstackaws.dev`  | Convex HTTP actions (port 3211)                         |

`cloud.` and `site.` are the hosts `Convex.Backend` gives the prod stage by default.

## Consequences

- All DNS records and certificates are managed from the prod account; CI never needs access to `personal-management`.
- The zone is in the bootstrap stack, so destroying the app stack can't delete it.
- The apex domain is taken by the app.
