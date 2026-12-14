/**
 * Prod: self-hosted Convex, its functions, and the web app. Deployed by
 * GitHub Actions on every merge to `main`:
 *
 *   vp run infra#deploy        # alchemy deploy src/app.ts --stage prod
 *
 * Order: Platform → Backend → Functions → Website. The site builds against
 * the URL the functions were pushed to, so it waits for that push and never
 * ships if it fails.
 */
import * as AWS from "@alchemy.run/aws"
import * as Convex from "@alchemy.run/convex/aws"
import * as Alchemy from "alchemy"
import * as Config from "effect/Config"
import * as Effect from "effect/Effect"
import {
  ADMIN_KEY_PARAMETER,
  CONVEX_BACKEND_IMAGE,
  DOMAIN,
  TAGS,
} from "./config.ts"

export default Alchemy.Stack(
  "App",
  { providers: Convex.providers(), state: AWS.state() },
  Effect.gen(function* () {
    // Off by default. `ALLOW_DESTROY=1` lifts deletion protection on the
    // database and lets non-empty buckets be deleted, so a following
    // `alchemy destroy` can tear the stack down. See infra/README.md.
    const allowDestroy = yield* Config.Boolean("ALLOW_DESTROY").pipe(
      Config.withDefault(false)
    )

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

    const functions = yield* Convex.Functions("Functions", {
      backend,
      rootDir: "../packages/backend",
    })

    const website = yield* AWS.Website.TanStackStart("Website", {
      rootDir: "../apps/web",
      server: "function",
      runtime: "nodejs24.x",
      architecture: "arm64",
      domain: { name: DOMAIN, redirects: [`www.${DOMAIN}`] },
      cloudfrontUrl: false,
      // The web app also depends on packages/ui and the backend's generated
      // API, outside rootDir, so always rebuild rather than trust a hash.
      memo: false,
      // Inlined at build time; the pushed URL makes the site wait for Functions.
      env: { VITE_CONVEX_URL: functions.url },
      forceDestroy: allowDestroy,
      tags: TAGS,
    })

    return {
      websiteUrl: website.url,
      convexUrl: backend.url,
      convexSiteUrl: backend.siteUrl,
    }
  })
)
