/**
 * Self-hosted Convex: platform, backend, the admin key for humans, and the
 * functions from packages/backend.
 */
import * as AWS from "@alchemy.run/aws"
import * as Convex from "@alchemy.run/convex/aws"
import * as Effect from "effect/Effect"
import {
  ADMIN_KEY_PARAMETER,
  CONVEX_BACKEND_IMAGE,
  DOMAIN,
  TAGS,
} from "./config.ts"
import { fromRepoRoot } from "./paths.ts"
import { AllowDestroy } from "./teardown.ts"

export const ConvexApp = Effect.gen(function* () {
  const allowDestroy = yield* AllowDestroy

  // Network, load balancer, wildcard certificate, buckets and Postgres.
  // Typed as Inputs because it is usually read from another stack; in the
  // same stack its fields are Outputs, which Backend accepts as they are.
  const platform = (yield* Convex.Platform("Convex", {
    domain: DOMAIN,
    db: { engine: "postgres", instanceClass: "db.t4g.micro", storage: 20 },
    deletionProtection: !allowDestroy,
    tags: TAGS,
  })) as Convex.PlatformHandle

  // The prod backend takes the bare cloud.<domain> and site.<domain>.
  const backend = yield* Convex.Backend("Backend", {
    platform,
    image: CONVEX_BACKEND_IMAGE,
    production: true,
    deletionProtection: !allowDestroy,
    tags: TAGS,
  })

  // For humans (ProdAdmin) running the dashboard or CLI locally.
  yield* AWS.SSM.Parameter("AdminKeyParameter", {
    name: ADMIN_KEY_PARAMETER,
    type: "SecureString",
    value: backend.adminKey,
    description: "Convex prod admin key",
    tags: TAGS,
  })

  // Schema validation failures stop the deploy here, before the website.
  const functions = yield* Convex.Functions("Functions", {
    backend,
    rootDir: fromRepoRoot("packages/backend"),
  })

  return { backend, functions }
})
