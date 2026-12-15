import * as Config from "effect/Config"

/**
 * Off by default. `ALLOW_DESTROY=1` lifts deletion protection on the
 * database and lets non-empty buckets be deleted, so a following
 * `alchemy destroy` can tear the app stack down (ADR 0010, infra/README.md).
 */
export const AllowDestroy = Config.Boolean("ALLOW_DESTROY").pipe(
  Config.withDefault(false)
)
