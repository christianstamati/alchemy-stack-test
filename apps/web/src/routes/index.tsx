import { useState } from "react"
import type { FormEvent } from "react"
import { convexQuery } from "@convex-dev/react-query"
import { useSuspenseQuery } from "@tanstack/react-query"
import { createFileRoute } from "@tanstack/react-router"
import { useMutation } from "convex/react"
import { ConvexError } from "convex/values"
import type { Id } from "@workspace/backend/dataModel"
import { Trash2 } from "lucide-react"
import { api } from "@workspace/backend/api"
import { Button } from "@workspace/ui/components/button"

const messagesQuery = convexQuery(api.messages.list, {})

export const Route = createFileRoute("/")({
  loader: async ({ context }) => {
    await context.queryClient.ensureQueryData(messagesQuery)
  },
  component: App,
})

const inputClass =
  "h-9 rounded-md border border-input bg-background px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"

function App() {
  const { data: messages } = useSuspenseQuery(messagesQuery)
  const sendMessage = useMutation(api.messages.send)
  const removeMessage = useMutation(api.messages.remove)
  const [author, setAuthor] = useState("")
  const [body, setBody] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [sending, setSending] = useState(false)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSending(true)
    setError(null)
    try {
      await sendMessage({ author, body })
      setBody("")
    } catch (err) {
      setError(
        err instanceof ConvexError ? String(err.data) : "Could not send message"
      )
    } finally {
      setSending(false)
    }
  }

  async function handleRemove(id: Id<"messages">) {
    setError(null)
    try {
      await removeMessage({ id })
    } catch {
      setError("Could not delete message")
    }
  }

  return (
    <main className="mx-auto flex min-h-svh max-w-xl flex-col gap-6 p-6">
      <h1 className="text-lg font-medium">Messages</h1>

      <ul className="flex flex-col gap-2 text-sm">
        {messages.length === 0 ? (
          <li className="text-muted-foreground">No messages yet.</li>
        ) : (
          messages.map((message) => (
            <li key={message._id} className="group flex items-start gap-2">
              <p className="flex-1">
                <span className="font-medium">{message.author}:</span>{" "}
                {message.body}
              </p>
              <Button
                variant="ghost"
                size="icon-xs"
                aria-label={`Delete message from ${message.author}`}
                onClick={() => handleRemove(message._id)}
              >
                <Trash2 />
              </Button>
            </li>
          ))
        )}
      </ul>

      <form className="flex flex-col gap-2" onSubmit={handleSubmit}>
        <input
          className={inputClass}
          placeholder="Your name"
          aria-label="Your name"
          value={author}
          onChange={(event) => setAuthor(event.target.value)}
        />
        <div className="flex gap-2">
          <input
            className={`${inputClass} flex-1`}
            placeholder="Write a message"
            aria-label="Message"
            value={body}
            onChange={(event) => setBody(event.target.value)}
          />
          <Button type="submit" disabled={sending}>
            Send
          </Button>
        </div>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
      </form>
    </main>
  )
}
