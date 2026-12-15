/**
 * The `prod-alerts` topic and the monthly budget that publishes to it.
 * Subscribe an address by hand: see infra/README.md.
 */
import * as AWS from "@alchemy.run/aws"
import * as Effect from "effect/Effect"
import { ACCOUNT_ID, ALERTS_TOPIC_NAME, REGION, TAGS } from "./config.ts"

const alertsTopicArn = `arn:aws:sns:${REGION}:${ACCOUNT_ID}:${ALERTS_TOPIC_NAME}`

const publishFrom = (sid: string, service: string) => ({
  Sid: sid,
  Effect: "Allow",
  Principal: { Service: service },
  Action: ["sns:Publish"],
  Resource: alertsTopicArn,
  Condition: { StringEquals: { "aws:SourceAccount": ACCOUNT_ID } },
})

export const Alerts = Effect.gen(function* () {
  const topic = yield* AWS.SNS.Topic("Alerts", {
    topicName: ALERTS_TOPIC_NAME,
    attributes: {
      Policy: JSON.stringify({
        Version: "2012-10-17",
        Statement: [
          {
            Sid: "AccountOwner",
            Effect: "Allow",
            Principal: { AWS: `arn:aws:iam::${ACCOUNT_ID}:root` },
            Action: ["sns:Publish", "sns:Subscribe", "sns:GetTopicAttributes"],
            Resource: alertsTopicArn,
          },
          publishFrom("Budgets", "budgets.amazonaws.com"),
          publishFrom("CloudWatchAlarms", "cloudwatch.amazonaws.com"),
        ],
      }),
    },
    tags: TAGS,
  })

  yield* AWS.Budgets.Budget("MonthlyBudget", {
    budgetName: "prod-monthly",
    budgetType: "COST",
    timeUnit: "MONTHLY",
    budgetLimit: { amount: "150", unit: "USD" },
    notifications: [
      { notificationType: "ACTUAL", threshold: 80 },
      { notificationType: "ACTUAL", threshold: 100 },
      { notificationType: "FORECASTED", threshold: 100 },
    ].map((n) => ({
      ...n,
      comparisonOperator: "GREATER_THAN",
      thresholdType: "PERCENTAGE",
      subscribers: [{ subscriptionType: "SNS", address: topic.topicArn }],
    })),
  })

  return topic
})
