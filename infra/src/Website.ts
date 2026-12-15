/**
 * A TanStack Start app from apps/: CloudFront in front of a Lambda and S3.
 * Used for both the public site (apps/web) and the admin (apps/admin).
 */
import * as AWS from "@alchemy.run/aws"
import type { Input } from "alchemy"
import * as Effect from "effect/Effect"
import { TAGS } from "./config.ts"
import { fromRepoRoot } from "./paths.ts"
import { AllowDestroy } from "./teardown.ts"

export const Website = (
  /** The logical ID. Changing it replaces the site. */
  id: string,
  props: {
    /** The app's folder, from the repo root, e.g. `apps/web`. */
    app: string
    domain: string
    redirects?: string[]
    /** Inlined at build time. Pass the URL the functions were pushed to, so
     * the site waits for that push and never builds if it fails. */
    convexUrl: Input<string>
  }
) =>
  Effect.gen(function* () {
    const allowDestroy = yield* AllowDestroy

    return yield* AWS.Website.TanStackStart(id, {
      rootDir: fromRepoRoot(props.app),
      server: "function",
      runtime: "nodejs24.x",
      architecture: "arm64",
      domain: { name: props.domain, redirects: props.redirects },
      cloudfrontUrl: false,
      // The apps also depend on packages/ui and the backend's generated API,
      // outside rootDir, so always rebuild rather than trust a hash.
      memo: false,
      env: { VITE_CONVEX_URL: props.convexUrl },
      forceDestroy: allowDestroy,
      tags: TAGS,
    })
  })
