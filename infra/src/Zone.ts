import * as AWS from "@alchemy.run/aws"
import { DOMAIN, TAGS } from "./config.ts"

/** The public zone for the domain. Its nameservers go on the registration
 * in personal-management (infra/README.md, one-time bootstrap). */
export const Zone = AWS.Route53.HostedZone("Zone", {
  name: DOMAIN,
  comment: "prod, managed by infra/stacks/bootstrap.ts",
  tags: TAGS,
})
