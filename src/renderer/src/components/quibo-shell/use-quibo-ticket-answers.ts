import { useEffect, useState } from 'react'
import {
  QuiboTicketAnswersSchema,
  type QuiboTicketAnswer,
  type QuiboTicketAnswers
} from '../../../../shared/quibo/ticket-answers'
import { hasRuntimeRpcErrorCode } from '../../../../shared/remote-runtime/rpc/runtime-rpc-error-code'
import { callRuntimeRpc } from '../../runtime/rpc/calls/runtime-rpc-call'

export type QuiboReadAnswers = {
  answers: readonly QuiboTicketAnswer[]
  /** Why some are missing: an older Quibo or engine, or one that did not answer. */
  missing: 'needs-update' | 'unread' | null
}

async function ask(environmentId: string | null, orgName: string): Promise<QuiboTicketAnswers> {
  try {
    return QuiboTicketAnswersSchema.parse(
      await callRuntimeRpc<unknown>(
        environmentId === null ? { kind: 'local' } : { kind: 'environment', environmentId },
        'quibo.getTicketAnswers',
        { orgName },
        { timeoutMs: 12_000, background: true }
      )
    )
  } catch (error) {
    return {
      status: hasRuntimeRpcErrorCode(error, 'method_not_found') ? 'needs-update' : 'unavailable'
    }
  }
}

/** What people answered the agents of an organisation. Null until it is read. */
export function useQuiboTicketAnswers(
  orgName: string,
  /** The computers to ask; null for this one. */
  environmentIds: readonly (string | null)[],
  /** Another value reads them again. */
  revision: string
): QuiboReadAnswers | null {
  const computers = JSON.stringify([...new Set(environmentIds)])
  const question = JSON.stringify([orgName, computers])
  const [read, setRead] = useState<{ question: string; found: QuiboReadAnswers } | null>(null)
  useEffect(() => {
    let current = true
    const ids: (string | null)[] = JSON.parse(computers)
    void Promise.all(ids.map((id) => ask(id, orgName))).then((replies) => {
      if (!current) {
        return
      }
      const all = replies.flatMap((reply) => (reply.status === 'ready' ? reply.answers : []))
      const missing = replies.some(({ status }) => status === 'unavailable')
        ? 'unread'
        : replies.some(({ status }) => status === 'needs-update')
          ? 'needs-update'
          : null
      // Two computers can report the same engine.
      const answers = [...new Map(all.map((answer) => [answer.id, answer])).values()]
      setRead({ question, found: { answers, missing } })
    })
    return () => {
      current = false
    }
  }, [orgName, computers, question, revision])
  return read?.question === question ? read.found : null
}
