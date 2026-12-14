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
import {
  ACCOUNT_ID,
  ALERTS_TOPIC_NAME,
  DEPLOY_ROLE_NAME,
  DOMAIN,
  GITHUB_ENVIRONMENT,
  GITHUB_OIDC_HOST,
  GITHUB_OIDC_SUBJECT_PREFIX,
  GITHUB_REPO,
  REGION,
  STATE_KEY_ALIAS,
  STATE_OVERFLOW_BUCKET,
  STATE_TABLE,
  TAGS,
} from "./config.ts"

const deployRoleArn = `arn:aws:iam::${ACCOUNT_ID}:role/${DEPLOY_ROLE_NAME}`
const oidcProviderArn = `arn:aws:iam::${ACCOUNT_ID}:oidc-provider/${GITHUB_OIDC_HOST}`
const alertsTopicArn = `arn:aws:sns:${REGION}:${ACCOUNT_ID}:${ALERTS_TOPIC_NAME}`

export default Alchemy.Stack(
  "Bootstrap",
  { providers: AWS.providers(), state: AWS.state() },
  Effect.gen(function* () {
    const zone = yield* AWS.Route53.HostedZone("Zone", {
      name: DOMAIN,
      comment: "prod, managed by infra/src/bootstrap.ts",
      tags: TAGS,
    })

    // Alarms (app stack) and the budget publish here. Subscribe an address
    // by hand: see infra/README.md.
    const alerts = yield* AWS.SNS.Topic("Alerts", {
      topicName: ALERTS_TOPIC_NAME,
      attributes: {
        Policy: JSON.stringify({
          Version: "2012-10-17",
          Statement: [
            {
              Sid: "AccountOwner",
              Effect: "Allow",
              Principal: { AWS: `arn:aws:iam::${ACCOUNT_ID}:root` },
              Action: [
                "sns:Publish",
                "sns:Subscribe",
                "sns:GetTopicAttributes",
              ],
              Resource: alertsTopicArn,
            },
            {
              Sid: "Budgets",
              Effect: "Allow",
              Principal: { Service: "budgets.amazonaws.com" },
              Action: ["sns:Publish"],
              Resource: alertsTopicArn,
              Condition: { StringEquals: { "aws:SourceAccount": ACCOUNT_ID } },
            },
            {
              Sid: "CloudWatchAlarms",
              Effect: "Allow",
              Principal: { Service: "cloudwatch.amazonaws.com" },
              Action: ["sns:Publish"],
              Resource: alertsTopicArn,
              Condition: { StringEquals: { "aws:SourceAccount": ACCOUNT_ID } },
            },
          ],
        }),
      },
      tags: TAGS,
    })

    const oidc = yield* AWS.IAM.OpenIDConnectProvider("GitHubOidc", {
      url: `https://${GITHUB_OIDC_HOST}`,
      clientIDList: ["sts.amazonaws.com"],
      thumbprintList: ["6938fd4d98bab03faadb97b34396831e3780aea1"],
      tags: TAGS,
    })

    const role = yield* AWS.IAM.Role("GitHubDeployRole", {
      roleName: DEPLOY_ROLE_NAME,
      description: `Deploys prod from ${GITHUB_REPO}, environment ${GITHUB_ENVIRONMENT} only`,
      maxSessionDuration: "2 hours",
      assumeRolePolicyDocument: {
        Version: "2012-10-17",
        Statement: [
          {
            Effect: "Allow",
            Principal: { Federated: oidc.openIDConnectProviderArn },
            Action: ["sts:AssumeRoleWithWebIdentity"],
            Condition: {
              StringEquals: {
                [`${GITHUB_OIDC_HOST}:aud`]: "sts.amazonaws.com",
                [`${GITHUB_OIDC_HOST}:sub`]: `${GITHUB_OIDC_SUBJECT_PREFIX}:environment:${GITHUB_ENVIRONMENT}`,
              },
            },
          },
        ],
      },
      managedPolicyArns: ["arn:aws:iam::aws:policy/AdministratorAccess"],
      inlinePolicies: {
        // Guards against accidents, not a hostile workflow: an admin can still
        // create a fresh role. What it stops is a bad deploy deleting the
        // state, the zone, or its own trust.
        ProtectBootstrap: {
          Version: "2012-10-17",
          Statement: [
            {
              Sid: "StateTable",
              Effect: "Deny",
              Action: [
                "dynamodb:DeleteTable",
                "dynamodb:UpdateTable",
                "dynamodb:DeleteResourcePolicy",
                "dynamodb:PutResourcePolicy",
                "dynamodb:UpdateContinuousBackups",
              ],
              Resource: `arn:aws:dynamodb:${REGION}:${ACCOUNT_ID}:table/${STATE_TABLE}`,
            },
            {
              Sid: "StateBucket",
              Effect: "Deny",
              Action: [
                "s3:DeleteBucket",
                "s3:PutBucketPolicy",
                "s3:DeleteBucketPolicy",
                "s3:PutEncryptionConfiguration",
                "s3:PutBucketVersioning",
                "s3:PutLifecycleConfiguration",
              ],
              Resource: `arn:aws:s3:::${STATE_OVERFLOW_BUCKET}`,
            },
            {
              Sid: "StateKey",
              Effect: "Deny",
              Action: [
                "kms:ScheduleKeyDeletion",
                "kms:DisableKey",
                "kms:PutKeyPolicy",
                "kms:DisableKeyRotation",
              ],
              Resource: "*",
              Condition: {
                "ForAnyValue:StringEquals": {
                  "kms:ResourceAliases": STATE_KEY_ALIAS,
                },
              },
            },
            {
              Sid: "StateKeyAlias",
              Effect: "Deny",
              Action: ["kms:DeleteAlias", "kms:UpdateAlias", "kms:CreateAlias"],
              Resource: `arn:aws:kms:${REGION}:${ACCOUNT_ID}:${STATE_KEY_ALIAS}`,
            },
            {
              Sid: "HostedZone",
              Effect: "Deny",
              Action: ["route53:DeleteHostedZone"],
              Resource: "*",
            },
            {
              Sid: "OwnTrust",
              Effect: "Deny",
              Action: [
                "iam:DeleteOpenIDConnectProvider",
                "iam:UpdateOpenIDConnectProviderThumbprint",
                "iam:AddClientIDToOpenIDConnectProvider",
                "iam:RemoveClientIDFromOpenIDConnectProvider",
                "iam:TagOpenIDConnectProvider",
                "iam:UntagOpenIDConnectProvider",
              ],
              Resource: oidcProviderArn,
            },
            {
              Sid: "OwnRole",
              Effect: "Deny",
              Action: [
                "iam:DeleteRole",
                "iam:UpdateRole",
                "iam:UpdateAssumeRolePolicy",
                "iam:PutRolePolicy",
                "iam:DeleteRolePolicy",
                "iam:AttachRolePolicy",
                "iam:DetachRolePolicy",
                "iam:PutRolePermissionsBoundary",
                "iam:DeleteRolePermissionsBoundary",
                "iam:TagRole",
                "iam:UntagRole",
              ],
              Resource: deployRoleArn,
            },
          ],
        },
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
        subscribers: [{ subscriptionType: "SNS", address: alerts.topicArn }],
      })),
    })

    return {
      hostedZoneId: zone.id,
      nameServers: zone.nameServers,
      deployRoleArn: role.roleArn,
      alertsTopicArn: alerts.topicArn,
    }
  })
)
