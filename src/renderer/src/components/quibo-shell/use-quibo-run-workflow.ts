import { useState } from 'react'
import { useTranslate, type Translate } from '@/i18n/use-translate'
import type { RuntimeClientTarget } from '../../../../shared/remote-runtime/host-catalog/runtime-client-target'
import { createQuiboTicketRpc } from './quibo-create-ticket-client'
import { launchQuiboTicketRpc } from './quibo-runtime-client'
import type { QuiboRunNow } from './QuiboRunWorkflowDialog'
import type { QuiboSourcedTicket } from './quibo-work-items'

export type QuiboStartedTicket = {
  ticketId: string
  /** What it waits for, in the engine's words; null when nothing holds it. */
  waitsFor: string | null
}

type Launch = { ok: true; waitsFor: string | null } | { ok: false; problem: string }

async function launch(
  target: RuntimeClientTarget,
  orgName: string,
  ticketId: string,
  t: Translate
): Promise<Launch> {
  try {
    const result = await launchQuiboTicketRpc(target, { orgName, ticketId })
    return result.ok
      ? { ok: true, waitsFor: result.waitsFor ?? null }
      : { ok: false, problem: result.error ?? '' }
  } catch {
    return {
      ok: false,
      problem: t('quibo.shell.runNow.launchUnread', 'the computer did not answer')
    }
  }
}

export function useQuiboRunWorkflow({
  workflowName,
  startsAlone,
  runNow: { target, snapshot, onRefresh },
  onStarted
}: {
  workflowName: string
  startsAlone: boolean
  runNow: QuiboRunNow
  onStarted: (started: QuiboStartedTicket) => void
}): {
  busy: boolean
  problem: string | null
  /** The ticket exists, so pressing Run again only starts it. */
  added: boolean
  runNew: (title: string, projectId: string) => Promise<void>
  runTicket: (ticket: QuiboSourcedTicket) => Promise<void>
} {
  const t = useTranslate()
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const [addedId, setAddedId] = useState<string | null>(null)
  const orgName = snapshot.org.name

  const add = async (title: string, projectId: string): Promise<string | null> => {
    const result = await createQuiboTicketRpc(target, {
      orgName,
      projectId,
      title,
      body: '',
      workflowName
    })
    if (result.ok) {
      setAddedId(result.ticketId)
      return result.ticketId
    }
    if ('needsUpdate' in result) {
      setProblem(
        t(
          'quibo.shell.tasks.newNeedsUpdate',
          'The computer that runs this organisation cannot add tickets yet. Update Quibo there.'
        )
      )
    } else if (result.unconfirmed) {
      setProblem(
        t(
          'quibo.shell.tasks.newUnconfirmed',
          'The engine did not confirm the ticket, but it may have added it. Look in the list before you try again.'
        )
      )
      void onRefresh()
    } else {
      setProblem(
        t('quibo.shell.tasks.newRefused', 'Not added: {{reason}}', { reason: result.error ?? '' })
      )
    }
    return null
  }

  const run = async (work: () => Promise<QuiboStartedTicket | null>): Promise<void> => {
    if (busy) {
      return
    }
    setBusy(true)
    setProblem(null)
    const started = await work()
    if (started) {
      await onRefresh()
      onStarted(started)
    } else {
      setBusy(false)
    }
  }

  const start = async (
    from: RuntimeClientTarget,
    ticketId: string
  ): Promise<QuiboStartedTicket | null> => {
    const result = await launch(from, orgName, ticketId, t)
    if (result.ok) {
      return { ticketId, waitsFor: result.waitsFor }
    }
    setProblem(
      t('quibo.shell.runNow.notStarted', 'The ticket is there, but it did not start: {{reason}}', {
        reason: result.problem
      })
    )
    return null
  }

  return {
    busy,
    problem,
    added: addedId !== null,
    runNew: (title, projectId) =>
      run(async () => {
        const ticketId = addedId ?? (await add(title, projectId))
        if (!ticketId) {
          return null
        }
        // Its engine starts it by itself; a launch on top would be refused.
        return startsAlone ? { ticketId, waitsFor: null } : start(target, ticketId)
      }),
    runTicket: (ticket) => run(async () => start(ticket.source?.target ?? target, ticket.id))
  }
}
