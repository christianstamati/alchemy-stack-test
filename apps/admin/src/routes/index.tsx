import { useState } from "react"
import type { FormEvent } from "react"
import { convexQuery } from "@convex-dev/react-query"
import { useSuspenseQuery } from "@tanstack/react-query"
import { createFileRoute } from "@tanstack/react-router"
import { useMutation } from "convex/react"
import { ConvexError } from "convex/values"
import { api } from "@workspace/backend/api"
import { Button } from "@workspace/ui/components/button"

const messagesQuery = convexQuery(api.messages.list, {})

export const Route = createFileRoute("/")({
  loader: async ({ context }) => {
    await context.queryClient.ensureQueryData(messagesQuery)
  },
  component: Admin,
})

const inputClass =
  "h-9 flex-1 rounded-md border border-input bg-background px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"

function Admin() {
  const { data: messages } = useSuspenseQuery(messagesQuery)
  const removeMatching = useMutation(api.messages.removeMatching)
  const [text, setText] = useState("")
  const [result, setResult] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [deleting, setDeleting] = useState(false)

  const needle = text.trim().toLowerCase()
  const isMatch = (body: string) =>
    needle.length > 0 && body.toLowerCase().includes(needle)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setDeleting(true)
    setError(null)
    setResult(null)
    try {
      const deleted = await removeMatching({ text })
      setResult(
        `Deleted ${deleted} ${deleted === 1 ? "message" : "messages"} containing "${text.trim()}".`
      )
      setText("")
    } catch (err) {
      setError(
        err instanceof ConvexError
          ? String(err.data)
          : "Could not delete messages"
      )
    } finally {
      setDeleting(false)
    }
  }

  return (
    <main className="mx-auto flex min-h-svh max-w-xl flex-col gap-6 p-6">
      <h1 className="text-lg font-medium">Admin</h1>

      <form className="flex flex-col gap-2" onSubmit={handleSubmit}>
        <label htmlFor="match" className="text-sm font-medium">
          Delete every message containing
        </label>
        <div className="flex gap-2">
          <input
            id="match"
            className={inputClass}
            placeholder="Text to match (ignores case)"
            value={text}
            onChange={(event) => setText(event.target.value)}
          />
          <Button
            type="submit"
            variant="destructive"
            disabled={deleting || needle.length === 0}
          >
            Delete
          </Button>
        </div>
        <p className="text-xs text-muted-foreground">
          Matches messages from every author, not only the latest{" "}
          {messages.length} shown below.
        </p>
        {result && (
          <p role="status" className="text-sm">
            {result}
          </p>
        )}
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
      </form>

      <section className="flex flex-col gap-2">
        <h2 className="text-sm font-medium">Latest messages</h2>
        <ul className="flex flex-col gap-2 text-sm">
          {messages.length === 0 ? (
            <li className="text-muted-foreground">No messages.</li>
          ) : (
            messages.map((message) => (
              <li
                key={message._id}
                className={
                  isMatch(message.body)
                    ? "text-destructive line-through"
                    : undefined
                }
              >
                <span className="font-medium">{message.author}:</span>{" "}
                {message.body}
              </li>
            ))
          )}
        </ul>
      </section>
    </main>
  )
}
