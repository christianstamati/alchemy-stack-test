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
import * as Output from "alchemy/Output"
import * as Effect from "effect/Effect"
import {
  ACCOUNT_ID,
  ADMIN_KEY_PARAMETER,
  ALERTS_TOPIC_NAME,
  CONVEX_BACKEND_IMAGE,
  DOMAIN,
  REGION,
  TAGS,
} from "./config.ts"

const alertsTopicArn = `arn:aws:sns:${REGION}:${ACCOUNT_ID}:${ALERTS_TOPIC_NAME}`

/** `abc.xyz.eu-central-1.rds.amazonaws.com` → `abc`, the DB instance identifier. */
const instanceIdOf = (host: string) => host.split(".")[0]

/** A listener ARN `…:listener/app/<name>/<lb-id>/<listener-id>` → `app/<name>/<lb-id>`. */
const loadBalancerDimensionOf = (listenerArn: string) =>
  listenerArn.split(":listener/")[1].split("/").slice(0, 3).join("/")

export default Alchemy.Stack(
  "App",
  { providers: Convex.providers(), state: AWS.state() },
  Effect.gen(function* () {
    // Network, load balancer, wildcard certificate, buckets and Postgres.
    // Typed as Inputs because it is usually read from another stack; in the
    // same stack its fields are Outputs, which Backend accepts as they are.
    const platform = (yield* Convex.Platform("Convex", {
      domain: DOMAIN,
      db: { engine: "postgres", instanceClass: "db.t4g.micro", storage: 20 },
      deletionProtection: true,
      tags: TAGS,
    })) as Convex.PlatformHandle

    // The prod backend takes the bare cloud.<domain> and site.<domain>.
    const backend = yield* Convex.Backend("Backend", {
      platform,
      image: CONVEX_BACKEND_IMAGE,
      production: true,
      logRetention: "30 days",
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
      tags: TAGS,
    })

    yield* AWS.Logs.LogGroup("WebsiteServerLogs", {
      logGroupName: Output.interpolate`/aws/lambda/${website.server!.functionName}`,
      retention: "30 days",
      tags: TAGS,
    })

    // Daily RDS snapshots, kept 14 days.
    const vault = yield* AWS.Backup.BackupVault("BackupVault", { tags: TAGS })
    const plan = yield* AWS.Backup.BackupPlan("BackupPlan", {
      rules: [
        {
          ruleName: "daily",
          targetBackupVaultName: vault.backupVaultName,
          scheduleExpression: "cron(0 3 * * ? *)",
          lifecycle: { deleteAfter: "14 days" },
        },
      ],
      tags: TAGS,
    })
    const backupRole = yield* AWS.IAM.Role("BackupRole", {
      assumeRolePolicyDocument: {
        Version: "2012-10-17",
        Statement: [
          {
            Effect: "Allow",
            Principal: { Service: "backup.amazonaws.com" },
            Action: ["sts:AssumeRole"],
          },
        ],
      },
      managedPolicyArns: [
        "arn:aws:iam::aws:policy/service-role/AWSBackupServiceRolePolicyForBackup",
        "arn:aws:iam::aws:policy/service-role/AWSBackupServiceRolePolicyForRestores",
      ],
      tags: TAGS,
    })

    const dbHost = Output.asOutput(platform.database!.host)
    const dbInstanceId = Output.map(dbHost, instanceIdOf)
    yield* AWS.Backup.BackupSelection("BackupSelection", {
      backupPlanId: plan.backupPlanId,
      selectionName: "convex-database",
      iamRoleArn: backupRole.roleArn,
      resources: [
        Output.interpolate`arn:aws:rds:${REGION}:${ACCOUNT_ID}:db:${dbInstanceId}`,
      ],
    })

    // Alarms → the alerts topic from the bootstrap stack.
    const alarm = {
      AlarmActions: [alertsTopicArn],
      OKActions: [alertsTopicArn],
      tags: TAGS,
    }
    const clusterName = Output.map(backend.service.clusterArn, (arn) =>
      arn.split("/").pop()!
    )

    // No running task means no CPU datapoints at all, so missing data breaches.
    yield* AWS.CloudWatch.Alarm("ConvexNotRunning", {
      ...alarm,
      AlarmDescription: "Convex backend has no running task",
      Namespace: "AWS/ECS",
      MetricName: "CPUUtilization",
      Dimensions: [
        { Name: "ClusterName", Value: clusterName },
        { Name: "ServiceName", Value: backend.service.serviceName },
      ],
      Statistic: "SampleCount",
      Period: 60,
      EvaluationPeriods: 5,
      Threshold: 1,
      ComparisonOperator: "LessThanThreshold",
      TreatMissingData: "breaching",
    })

    const loadBalancer = Output.map(
      Output.asOutput(platform.listenerArn as string),
      loadBalancerDimensionOf
    )
    yield* AWS.CloudWatch.Alarm("ConvexTarget5xx", {
      ...alarm,
      AlarmDescription: "Convex backend returned 5xx responses",
      Namespace: "AWS/ApplicationELB",
      MetricName: "HTTPCode_Target_5XX_Count",
      Dimensions: [{ Name: "LoadBalancer", Value: loadBalancer }],
      Statistic: "Sum",
      Period: 300,
      EvaluationPeriods: 1,
      Threshold: 10,
      ComparisonOperator: "GreaterThanOrEqualToThreshold",
      TreatMissingData: "notBreaching",
    })
    yield* AWS.CloudWatch.Alarm("LoadBalancer5xx", {
      ...alarm,
      AlarmDescription: "Convex load balancer returned 5xx responses itself",
      Namespace: "AWS/ApplicationELB",
      MetricName: "HTTPCode_ELB_5XX_Count",
      Dimensions: [{ Name: "LoadBalancer", Value: loadBalancer }],
      Statistic: "Sum",
      Period: 300,
      EvaluationPeriods: 1,
      Threshold: 10,
      ComparisonOperator: "GreaterThanOrEqualToThreshold",
      TreatMissingData: "notBreaching",
    })

    const dbDimension = [{ Name: "DBInstanceIdentifier", Value: dbInstanceId }]
    yield* AWS.CloudWatch.Alarm("DatabaseCpu", {
      ...alarm,
      AlarmDescription: "Convex database CPU above 80%",
      Namespace: "AWS/RDS",
      MetricName: "CPUUtilization",
      Dimensions: dbDimension,
      Statistic: "Average",
      Period: 300,
      EvaluationPeriods: 3,
      Threshold: 80,
      ComparisonOperator: "GreaterThanThreshold",
      TreatMissingData: "missing",
    })
    yield* AWS.CloudWatch.Alarm("DatabaseStorage", {
      ...alarm,
      AlarmDescription: "Convex database free storage below 2 GiB",
      Namespace: "AWS/RDS",
      MetricName: "FreeStorageSpace",
      Dimensions: dbDimension,
      Statistic: "Minimum",
      Period: 300,
      EvaluationPeriods: 1,
      Threshold: 2 * 1024 ** 3,
      ComparisonOperator: "LessThanThreshold",
      TreatMissingData: "missing",
    })

    yield* AWS.CloudWatch.Alarm("WebsiteErrors", {
      ...alarm,
      AlarmDescription: "Web app server Lambda errors",
      Namespace: "AWS/Lambda",
      MetricName: "Errors",
      Dimensions: [
        { Name: "FunctionName", Value: website.server!.functionName },
      ],
      Statistic: "Sum",
      Period: 300,
      EvaluationPeriods: 1,
      Threshold: 5,
      ComparisonOperator: "GreaterThanOrEqualToThreshold",
      TreatMissingData: "notBreaching",
    })

    return {
      websiteUrl: website.url,
      convexUrl: backend.url,
      convexSiteUrl: backend.siteUrl,
    }
  })
)
