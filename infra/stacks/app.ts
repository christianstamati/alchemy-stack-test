/**
 * Prod: self-hosted Convex, its functions, the web app and the admin app.
 * Deployed by GitHub Actions on every merge to `main`:
 *
 *   vp run infra#deploy        # alchemy deploy stacks/app.ts --stage prod
 *
 * Order: Platform → Backend → Functions → Website and AdminWebsite. Both
 * sites build against the URL the functions were pushed to, so they wait
 * for that push and never ship if it fails.
 */
import * as Convex from "@alchemy.run/convex/aws"
import * as AWS from "@alchemy.run/aws"
import * as Alchemy from "alchemy"
import * as Effect from "effect/Effect"
import { ADMIN_DOMAIN, DOMAIN } from "../src/config.ts"
import { ConvexApp } from "../src/Convex.ts"
import { requireProdStage } from "../src/stage.ts"
import { Website } from "../src/Website.ts"

export default Alchemy.Stack(
  "App",
  { providers: Convex.providers(), state: AWS.state() },
  Effect.gen(function* () {
    yield* requireProdStage

    const { backend, functions } = yield* ConvexApp

    const website = yield* Website("Website", {
      app: "apps/web",
      domain: DOMAIN,
      redirects: [`www.${DOMAIN}`],
      convexUrl: functions.url,
    })

    // No auth (ADR 0012): anyone who finds it can delete messages.
    const admin = yield* Website("AdminWebsite", {
      app: "apps/admin",
      domain: ADMIN_DOMAIN,
      convexUrl: functions.url,
    })

    return {
      websiteUrl: website.url,
      adminUrl: admin.url,
      convexUrl: backend.url,
      convexSiteUrl: backend.siteUrl,
    }
  })
)
