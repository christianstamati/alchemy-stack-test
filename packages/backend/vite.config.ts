import { defineConfig } from "vite-plus"

export default defineConfig({
  test: {
    name: "backend",
    include: ["convex/**/*.test.ts"],
    // Closer to the Convex runtime than Node.
    environment: "edge-runtime",
    server: { deps: { inline: ["convex-test"] } },
  },
})
