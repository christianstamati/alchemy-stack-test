import { convexTest } from "convex-test"
import { describe, expect, test } from "vite-plus/test"
import { api } from "./_generated/api"
import { LIST_LIMIT, MAX_BODY_LENGTH } from "./messages"
import schema from "./schema"
import { modules } from "./test.setup"

describe("messages", () => {
  test("list returns an empty array when there are no messages", async () => {
    const t = convexTest(schema, modules)
    expect(await t.query(api.messages.list, {})).toEqual([])
  })

  test("send stores messages and list returns them oldest first", async () => {
    const t = convexTest(schema, modules)
    await t.mutation(api.messages.send, { author: "Sarah", body: "Hi!" })
    await t.mutation(api.messages.send, { author: "Tom", body: "Hey!" })

    expect(await t.query(api.messages.list, {})).toMatchObject([
      { author: "Sarah", body: "Hi!" },
      { author: "Tom", body: "Hey!" },
    ])
  })

  test("send trims the author and body", async () => {
    const t = convexTest(schema, modules)
    const id = await t.mutation(api.messages.send, {
      author: "  Sarah ",
      body: "\n Hi! \t",
    })

    const stored = await t.run(async (ctx) => await ctx.db.get(id))
    expect(stored).toMatchObject({ author: "Sarah", body: "Hi!" })
  })

  test("send rejects an empty or whitespace-only body", async () => {
    const t = convexTest(schema, modules)
    await expect(
      t.mutation(api.messages.send, { author: "James", body: "   " })
    ).rejects.toThrow("Empty message body is not allowed")
    expect(await t.query(api.messages.list, {})).toEqual([])
  })

  test("send rejects an empty author", async () => {
    const t = convexTest(schema, modules)
    await expect(
      t.mutation(api.messages.send, { author: " ", body: "Hello" })
    ).rejects.toThrow("Author is required")
  })

  test("send accepts a body at the length limit and rejects one over it", async () => {
    const t = convexTest(schema, modules)
    await t.mutation(api.messages.send, {
      author: "Sarah",
      body: "a".repeat(MAX_BODY_LENGTH),
    })
    await expect(
      t.mutation(api.messages.send, {
        author: "Sarah",
        body: "a".repeat(MAX_BODY_LENGTH + 1),
      })
    ).rejects.toThrow(`at most ${MAX_BODY_LENGTH} characters`)
  })

  test("list returns only the most recent messages", async () => {
    const t = convexTest(schema, modules)
    await t.run(async (ctx) => {
      for (let i = 0; i < LIST_LIMIT + 5; i++) {
        await ctx.db.insert("messages", { author: "bot", body: `#${i}` })
      }
    })

    const messages = await t.query(api.messages.list, {})
    expect(messages).toHaveLength(LIST_LIMIT)
    expect(messages[0]?.body).toBe("#5")
    expect(messages.at(-1)?.body).toBe(`#${LIST_LIMIT + 4}`)
  })

  test("remove deletes only the given message", async () => {
    const t = convexTest(schema, modules)
    const first = await t.mutation(api.messages.send, {
      author: "Sarah",
      body: "Hi!",
    })
    await t.mutation(api.messages.send, { author: "Tom", body: "Hey!" })

    await t.mutation(api.messages.remove, { id: first })

    expect(await t.query(api.messages.list, {})).toMatchObject([
      { author: "Tom", body: "Hey!" },
    ])
  })

  test("remove is a no-op for a message that is already gone", async () => {
    const t = convexTest(schema, modules)
    const id = await t.mutation(api.messages.send, {
      author: "Sarah",
      body: "Hi!",
    })
    await t.mutation(api.messages.remove, { id })

    await expect(t.mutation(api.messages.remove, { id })).resolves.toBeNull()
    expect(await t.query(api.messages.list, {})).toEqual([])
  })

  test("removeMatching deletes every message containing the text, from any author, ignoring case", async () => {
    const t = convexTest(schema, modules)
    await t.mutation(api.messages.send, {
      author: "Sarah",
      body: "Buy SPAM now",
    })
    await t.mutation(api.messages.send, {
      author: "Tom",
      body: "more spam here",
    })
    await t.mutation(api.messages.send, { author: "Tom", body: "Hello!" })

    expect(
      await t.mutation(api.messages.removeMatching, { text: "Spam" })
    ).toBe(2)
    expect(await t.query(api.messages.list, {})).toMatchObject([
      { author: "Tom", body: "Hello!" },
    ])
  })

  test("removeMatching returns 0 and deletes nothing when no message matches", async () => {
    const t = convexTest(schema, modules)
    await t.mutation(api.messages.send, { author: "Sarah", body: "Hi!" })

    expect(
      await t.mutation(api.messages.removeMatching, { text: "spam" })
    ).toBe(0)
    expect(await t.query(api.messages.list, {})).toHaveLength(1)
  })

  test("removeMatching rejects empty or whitespace-only text, which would match everything", async () => {
    const t = convexTest(schema, modules)
    await t.mutation(api.messages.send, { author: "Sarah", body: "Hi!" })

    await expect(
      t.mutation(api.messages.removeMatching, { text: "  " })
    ).rejects.toThrow("Text to match is required")
    expect(await t.query(api.messages.list, {})).toHaveLength(1)
  })

  test("send rejects arguments that fail validation", async () => {
    const t = convexTest(schema, modules)
    await expect(
      // @ts-expect-error body must be a string
      t.mutation(api.messages.send, { author: "Sarah", body: 42 })
    ).rejects.toThrow()
  })
})
