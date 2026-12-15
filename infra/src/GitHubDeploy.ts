/**
 * How CI reaches prod (ADR 0006): GitHub's OIDC provider and the
 * `github-deploy-prod` role, assumable only from the repo's `production`
 * environment, with a guardrail that keeps it off the bootstrap resources.
 */
import * as AWS from "@alchemy.run/aws"
import * as Effect from "effect/Effect"
import {
  ACCOUNT_ID,
  DEPLOY_ROLE_NAME,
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

/**
 * Guards against accidents, not a hostile workflow: an admin can still
 * create a fresh role. What it stops is a bad deploy deleting the state, the
 * zone, or its own trust.
 */
const ProtectBootstrap: AWS.IAM.PolicyDocument = {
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
        "ForAnyValue:StringEquals": { "kms:ResourceAliases": STATE_KEY_ALIAS },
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
}

export const GitHubDeploy = Effect.gen(function* () {
  const oidc = yield* AWS.IAM.OpenIDConnectProvider("GitHubOidc", {
    url: `https://${GITHUB_OIDC_HOST}`,
    clientIDList: ["sts.amazonaws.com"],
    thumbprintList: ["6938fd4d98bab03faadb97b34396831e3780aea1"],
    tags: TAGS,
  })

  return yield* AWS.IAM.Role("GitHubDeployRole", {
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
    inlinePolicies: { ProtectBootstrap },
    tags: TAGS,
  })
})
