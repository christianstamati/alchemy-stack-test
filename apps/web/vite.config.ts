import { readFileSync } from "node:fs"
import { parseEnv } from "node:util"
import { defineConfig, lazyPlugins } from "vite-plus"
import { devtools } from "@tanstack/devtools-vite"
import { tanstackStart } from "@tanstack/react-start/plugin/vite"
import viteReact from "@vitejs/plugin-react"
import tailwindcss from "@tailwindcss/vite"

/**
 * `bun run setup` writes the Convex deployment URL to the backend's
 * `.env.local`. Read it from there so the URL lives in one place.
 */
function readBackendConvexUrl(): string | undefined {
  try {
    const file = new URL("../../packages/backend/.env.local", import.meta.url)
    return parseEnv(readFileSync(file, "utf8")).CONVEX_URL
  } catch {
    return undefined
  }
}

// An explicit VITE_CONVEX_URL in the environment wins.
const backendConvexUrl = readBackendConvexUrl()
if (!process.env.VITE_CONVEX_URL && backendConvexUrl) {
  process.env.VITE_CONVEX_URL = backendConvexUrl
}

const config = defineConfig({
  resolve: { tsconfigPaths: true },
  plugins: lazyPlugins(() => [
    devtools(),
    tailwindcss(),
    tanstackStart(),
    viteReact(),
  ]),
})

export default config
