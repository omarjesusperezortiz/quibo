import { useEffect, useState } from 'react'
import { getNativeChatSessionTransport } from '../native-chat/session/terminal/read/native-chat-session-transport'
import type { QuiboConversation } from './quibo-conversations'

const TAIL = 12

const known = new Map<string, Promise<string | null>>()
let queue: Promise<unknown> = Promise.resolve()

async function lastMessage(
  agent: string,
  sessionId: string,
  environmentId: string | null
): Promise<string | null> {
  try {
    const result = await getNativeChatSessionTransport(environmentId).readSession(
      agent,
      sessionId,
      TAIL
    )
    const messages = 'messages' in result ? result.messages : []
    for (const { role, blocks } of messages.toReversed()) {
      const text = blocks.findLast((block) => block.type === 'text' && block.text.trim())
      if (role === 'assistant' && text?.type === 'text') {
        return text.text
      }
    }
  } catch {
    // The transcript is on another computer, or gone.
  }
  return null
}

/** What a finished session said last. Read one after another: a list may hold many. */
export function useRecordedLastMessage({
  record,
  environmentId
}: Pick<QuiboConversation, 'record' | 'environmentId'>): string | null {
  const agent = record?.agent
  const sessionId = record?.agentSessionId
  const [found, setFound] = useState<string | null>(null)
  useEffect(() => {
    if (!agent || !sessionId) {
      return
    }
    let current = true
    const key = `${environmentId ?? ''}:${sessionId}`
    const reading = known.get(key) ?? queue.then(() => lastMessage(agent, sessionId, environmentId))
    known.set(key, reading)
    queue = reading
    void reading.then((text) => current && setFound(text))
    return () => {
      current = false
    }
  }, [agent, sessionId, environmentId])
  return found
}
