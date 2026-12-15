# 0012. Admin app, deployed without auth

- Status: Accepted
- Date: 2026-12-15

## Context

We want a second TanStack Start app, `apps/admin`, with one admin feature: delete every message whose body contains a given text, from any author.

The project has no authentication. Every Convex mutation is callable by anyone who has the deployment URL (`https://cloud.fullstackaws.dev`), whichever site the call comes from. Hiding the admin site doesn't protect its mutations.

## Decision

- **Deploy it in the `App` stack**, as a second `Website` unit (`AdminWebsite`) at `admin.fullstackaws.dev`. It ships in the same ordered deploy as the web app ([0007](0007-single-deploy-and-convex-image.md)): it builds against the URL the functions were pushed to. No new stack, no CI change.
- **Backend:** `messages.removeMatching({ text })`, a public mutation. It ignores case, matches from any author, returns how many it deleted, and rejects empty or whitespace-only text, which would match everything.
- **No auth, on purpose, for now.** The admin site only asks search engines not to index it (`robots.txt`, `noindex`).

## Consequences

- Anyone who calls `messages.removeMatching` can delete messages. The same was already true of `messages.remove`.
- Adding auth later means checking the caller inside the Convex functions (e.g. `ctx.auth.getUserIdentity()` against an admin list). Protecting only the admin site at the edge would not be enough.
- `removeMatching` reads the whole table in one transaction. That is fine at this size; past Convex's per-transaction limits, it would have to delete in batches.
- One more CloudFront distribution, Lambda and bucket: a few cents a month at current traffic. Each deploy builds one more site.
