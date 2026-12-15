/**
 * The TanStack Start app in apps/web: CloudFront in front of a Lambda and S3.
 */
import * as AWS from "@alchemy.run/aws"
import type { Input } from "alchemy"
import * as Effect from "effect/Effect"
import { DOMAIN, TAGS } from "./config.ts"
import { fromRepoRoot } from "./paths.ts"
import { AllowDestroy } from "./teardown.ts"

export const Website = (props: {
  /** Inlined at build time. Pass the URL the functions were pushed to, so
   * the site waits for that push and never builds if it fails. */
  convexUrl: Input<string>
}) =>
  Effect.gen(function* () {
    const allowDestroy = yield* AllowDestroy

    return yield* AWS.Website.TanStackStart("Website", {
      rootDir: fromRepoRoot("apps/web"),
      server: "function",
      runtime: "nodejs24.x",
      architecture: "arm64",
      domain: { name: DOMAIN, redirects: [`www.${DOMAIN}`] },
      cloudfrontUrl: false,
      // The web app also depends on packages/ui and the backend's generated
      // API, outside rootDir, so always rebuild rather than trust a hash.
      memo: false,
      env: { VITE_CONVEX_URL: props.convexUrl },
      forceDestroy: allowDestroy,
      tags: TAGS,
    })
  })
