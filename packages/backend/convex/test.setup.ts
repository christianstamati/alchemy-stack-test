/// <reference types="vite/client" />

// Every Convex function module, for convex-test. Multi-dot files such as
// *.test.ts, *.d.ts and this file are excluded, matching what Convex deploys.
// (The `!(*.*.*)` extglob from the Convex docs matches nothing under Vite 8.)
export const modules = import.meta.glob(["./**/*.*s", "!./**/*.*.*s"])
