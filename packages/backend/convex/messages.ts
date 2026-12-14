import { ConvexError, v } from "convex/values"
import { mutation, query } from "./_generated/server"

export const MAX_BODY_LENGTH = 2000
export const LIST_LIMIT = 100

const messageValidator = v.object({
  _id: v.id("messages"),
  _creationTime: v.number(),
  author: v.string(),
  body: v.string(),
})

/** The most recent messages, oldest first. */
export const list = query({
  args: {},
  returns: v.array(messageValidator),
  handler: async (ctx) => {
    const latest = await ctx.db.query("messages").order("desc").take(LIST_LIMIT)
    return latest.reverse()
  },
})

export const send = mutation({
  args: { author: v.string(), body: v.string() },
  returns: v.id("messages"),
  handler: async (ctx, args) => {
    const author = args.author.trim()
    const body = args.body.trim()
    if (author.length === 0) {
      throw new ConvexError("Author is required")
    }
    if (body.length === 0) {
      throw new ConvexError("Empty message body is not allowed")
    }
    if (body.length > MAX_BODY_LENGTH) {
      throw new ConvexError(
        `Message body must be at most ${MAX_BODY_LENGTH} characters`
      )
    }
    return await ctx.db.insert("messages", { author, body })
  },
})

/** Deletes a message. Deleting one that is already gone is a no-op. */
export const remove = mutation({
  args: { id: v.id("messages") },
  returns: v.null(),
  handler: async (ctx, args) => {
    const message = await ctx.db.get(args.id)
    if (message !== null) {
      await ctx.db.delete(args.id)
    }
    return null
  },
})
