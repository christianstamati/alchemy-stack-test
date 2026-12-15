/**
 * Fixed facts about prod. Both stacks import these so the bootstrap guardrail
 * and the resources it protects can't drift apart.
 */

export const ACCOUNT_ID = "807128272793"
export const REGION = "eu-central-1"

export const DOMAIN = "fullstackaws.dev"
export const ADMIN_DOMAIN = `admin.${DOMAIN}`

export const GITHUB_REPO = "christianstamati/alchemy-stack-test"
/**
 * The repo's OIDC `sub` prefix. GitHub uses immutable subjects for this repo,
 * which pin the owner and repo IDs, so a renamed or re-created repo with the
 * same name doesn't inherit the trust. Read it with:
 *   gh api repos/christianstamati/alchemy-stack-test/actions/oidc/customization/sub
 */
export const GITHUB_OIDC_SUBJECT_PREFIX =
  "repo:christianstamati@48362853/alchemy-stack-test@1496489611"
export const GITHUB_ENVIRONMENT = "production"
export const GITHUB_OIDC_HOST = "token.actions.githubusercontent.com"

export const DEPLOY_ROLE_NAME = "github-deploy-prod"
export const ALERTS_TOPIC_NAME = "prod-alerts"
export const ADMIN_KEY_PARAMETER = "/convex/prod/admin-key"

/** Created by `alchemy state bootstrap --backend aws`, not by a stack. */
export const STATE_TABLE = "alchemy-state"
export const STATE_OVERFLOW_BUCKET = `alchemy-state-overflow-${ACCOUNT_ID}-${REGION}-an`
export const STATE_KEY_ALIAS = "alias/alchemy-state"

/**
 * `latest` as of 2026-12-14, pinned by digest because Convex migrations only
 * go forward. Changing it is a one-way upgrade: snapshot RDS first.
 */
export const CONVEX_BACKEND_IMAGE =
  "ghcr.io/convex/convex-backend:latest@sha256:2b4141b902e6557e4f238f0dd40d2cd5ab77f5094995d4d0339570a186549bf4"

export const TAGS = { project: "alchemy-stack-test", environment: "prod" }
