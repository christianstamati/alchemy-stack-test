/**
 * One-time foundations for prod, deployed by a human with ProdAdmin:
 *
 *   vp run infra#deploy:bootstrap
 *
 * Holds what the CI deploy role must never be able to break: the hosted zone,
 * the GitHub OIDC trust, the deploy role itself, and the account budget.
 */
import * as AWS from "@alchemy.run/aws"
import * as Alchemy from "alchemy"
import * as Effect from "effect/Effect"
import { Alerts } from "../src/Alerts.ts"
import { GitHubDeploy } from "../src/GitHubDeploy.ts"
import { requireProdStage } from "../src/stage.ts"
import { Zone } from "../src/Zone.ts"

export default Alchemy.Stack(
  "Bootstrap",
  { providers: AWS.providers(), state: AWS.state() },
  Effect.gen(function* () {
    yield* requireProdStage

    const zone = yield* Zone
    const alerts = yield* Alerts
    const role = yield* GitHubDeploy

    return {
      hostedZoneId: zone.id,
      nameServers: zone.nameServers,
      deployRoleArn: role.roleArn,
      alertsTopicArn: alerts.topicArn,
    }
  })
)
