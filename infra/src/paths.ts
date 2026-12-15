import * as path from "node:path"

const repoRoot = path.resolve(import.meta.dirname, "../..")

/**
 * A repo path, anchored to this file so the stacks work from any directory.
 * Returned relative to the working directory, so running from `infra/` (as
 * CI and the scripts do) records the same `../apps/web` in state on every
 * machine.
 */
export const fromRepoRoot = (relativePath: string) =>
  path.relative(process.cwd(), path.join(repoRoot, relativePath)) || "."
