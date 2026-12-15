# 0011. Stack layout, and a guard that only allows the prod stage

- Status: Accepted
- Date: 2026-12-15

## Context

`infra/src/app.ts` and `infra/src/bootstrap.ts` declared every resource inline, and `bootstrap.ts` had grown to about 230 lines, most of it IAM policy. Alchemy 2.0's file layout guidance treats the stack file as a composition root (name the stack, merge providers, pick the state store, wire units into outputs) with one file per resource or group of resources that travel together.

Both stacks passed their repo paths as `../apps/web` and `../packages/backend`, which only resolve when the command runs from `infra/`.

Alchemy takes the stage from `--stage`, then `$ALCHEMY_STAGE`, then a default of `live_<user>`. A deploy that forgets `--stage prod` would start building a second copy of prod. Some names are fixed (the domain, `/convex/prod/admin-key`, `github-deploy-prod`), so that copy would also clash with prod partway through. [0001](0001-prod-only-no-shared-dev.md) already says prod is the only environment.

## Decision

- **Layout.** Supersedes the file locations in [0004](0004-alchemy-beta-and-state.md):
  - `infra/stacks/app.ts` and `infra/stacks/bootstrap.ts` are the composition roots. They keep the stack names `App` and `Bootstrap`.
  - `infra/src/` holds the units, each an Effect in a PascalCase file: `Convex.ts`, `Website.ts`, `Zone.ts`, `Alerts.ts`, `GitHubDeploy.ts`. Helpers sit next to them: `config.ts`, `stage.ts`, `teardown.ts`, `paths.ts`.
  - Logical IDs are unchanged.
- **Paths** are anchored to `infra/src/paths.ts` and passed relative to the working directory. Running from `infra/` still records `../apps/web` in state.
- **Stage guard.** Both stacks first run `requireProdStage` (`infra/src/stage.ts`). Any other stage fails while Alchemy builds the stack, before a resource is planned.

## Consequences

- A forgotten or mistyped `--stage` fails immediately and creates nothing.
- Adding a stage (e.g. PR previews) now means loosening the guard and superseding 0001, on purpose.
- The stack files read as a summary of what each stack contains; changes to a resource land in its unit.
- The prod stack was torn down and rebuilt from this layout on 2026-12-15, so there was no state to migrate.
