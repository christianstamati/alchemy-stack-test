/**
 * Prod: self-hosted Convex, its functions, and the web app. Deployed by
 * GitHub Actions on every merge to `main`:
 *
 *   vp run infra#deploy        # alchemy deploy stacks/app.ts --stage prod
 *
 * Order: Platform → Backend → Functions → Website. The site builds against
 * the URL the functions were pushed to, so it waits for that push and never
 * ships if it fails.
 */
import * as Convex from "@alchemy.run/convex/aws"
import * as AWS from "@alchemy.run/aws"
import * as Alchemy from "alchemy"
import * as Effect from "effect/Effect"
import { ConvexApp } from "../src/Convex.ts"
import { requireProdStage } from "../src/stage.ts"
import { Website } from "../src/Website.ts"

export default Alchemy.Stack(
  "App",
  { providers: Convex.providers(), state: AWS.state() },
  Effect.gen(function* () {
    yield* requireProdStage

    const { backend, functions } = yield* ConvexApp
    const website = yield* Website({ convexUrl: functions.url })

    return {
      websiteUrl: website.url,
      convexUrl: backend.url,
      convexSiteUrl: backend.siteUrl,
    }
  })
)
