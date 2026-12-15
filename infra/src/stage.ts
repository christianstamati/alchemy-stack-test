import * as Alchemy from "alchemy"
import * as Effect from "effect/Effect"

export const PROD_STAGE = "prod"

/**
 * Prod is the only environment (ADR 0001). Without `--stage`, Alchemy picks
 * `live_<user>`, which would start building a second copy of prod. Both
 * stacks run this first, so any other stage fails before a resource is
 * declared.
 */
export const requireProdStage = Effect.gen(function* () {
  const { stage } = yield* Alchemy.Stack
  if (stage !== PROD_STAGE) {
    return yield* Effect.die(
      new Error(
        `Stage "${stage}" is not allowed: this project deploys only to "${PROD_STAGE}" (ADR 0001). Pass --stage ${PROD_STAGE}.`
      )
    )
  }
})
