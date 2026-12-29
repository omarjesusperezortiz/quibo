import { useEffect, useState } from 'react'
import type { Translate } from '@/i18n/use-translate'
import {
  QuiboAgentSessionsSchema,
  type QuiboAgentSession,
  type QuiboAgentSessions
} from '../../../../shared/quibo/agent-sessions'
import type { RuntimeClientTarget } from '../../../../shared/remote-runtime/host-catalog/runtime-client-target'
import { hasRuntimeRpcErrorCode } from '../../../../shared/remote-runtime/rpc/runtime-rpc-error-code'
import type { QuiboGetAgentSessionsArgs } from '../../../../shared/rpc-contract/quibo/control-room-params'
import { callRuntimeRpc } from '../../runtime/rpc/calls/runtime-rpc-call'

export type QuiboRecordedSessions = {
  /** Newest first. */
  sessions: readonly QuiboAgentSession[]
  /** Why some are missing: an older Quibo or engine, or one that did not answer. */
  missing: 'needs-update' | 'unread' | null
}

export const missingSessionsText = (
  missing: NonNullable<QuiboRecordedSessions['missing']>,
  t: Translate
): string =>
  missing === 'needs-update'
    ? t(
        'quibo.shell.sessions.finishedNeedsUpdate',
        'Update Quibo’s engine to also see the finished sessions of your computers.'
      )
    : t(
        'quibo.shell.sessions.finishedUnread',
        'The finished sessions of your computers could not be read.'
      )

const NOTHING: QuiboRecordedSessions = { sessions: [], missing: null }

async function ask(
  target: RuntimeClientTarget,
  args: QuiboGetAgentSessionsArgs
): Promise<QuiboAgentSessions> {
  try {
    return QuiboAgentSessionsSchema.parse(
      await callRuntimeRpc<unknown>(target, 'quibo.getAgentSessions', args, {
        timeoutMs: 12_000,
        background: true
      })
    )
  } catch (error) {
    return {
      status: hasRuntimeRpcErrorCode(error, 'method_not_found') ? 'needs-update' : 'unavailable'
    }
  }
}

/** The finished agent sessions the engines recorded. Null until they are read. */
export function useQuiboAgentSessions(
  orgName: string | null,
  /** The computers to ask; null for this one. */
  environmentIds: readonly (string | null)[],
  ticketId: string | null,
  /** Another value reads them again. */
  revision: string
): QuiboRecordedSessions | null {
  const computers = JSON.stringify([...new Set(environmentIds)])
  const question = JSON.stringify([orgName, ticketId, computers])
  const [read, setRead] = useState<{ question: string; found: QuiboRecordedSessions } | null>(null)
  useEffect(() => {
    if (!orgName) {
      return
    }
    let current = true
    const ids: (string | null)[] = JSON.parse(computers)
    void Promise.all(
      ids.map((id) =>
        ask(id === null ? { kind: 'local' } : { kind: 'environment', environmentId: id }, {
          orgName,
          ...(ticketId ? { ticketId } : {})
        })
      )
    ).then((answers) => {
      if (!current) {
        return
      }
      const all = answers.flatMap((answer) => (answer.status === 'ready' ? answer.sessions : []))
      // Two computers can report the same engine.
      const sessions = [...new Map(all.map((session) => [session.id, session])).values()].sort(
        (a, b) => b.endedAt.localeCompare(a.endedAt)
      )
      const missing = answers.some(({ status }) => status === 'unavailable')
        ? 'unread'
        : answers.some(({ status }) => status === 'needs-update')
          ? 'needs-update'
          : null
      setRead({ question, found: { sessions, missing } })
    })
    return () => {
      current = false
    }
  }, [orgName, ticketId, computers, question, revision])
  if (!orgName) {
    return NOTHING
  }
  return read?.question === question ? read.found : null
}
