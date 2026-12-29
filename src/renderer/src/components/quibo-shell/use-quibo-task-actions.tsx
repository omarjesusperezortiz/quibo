import type React from 'react'
import { useMemo, useState } from 'react'
import { useTranslate } from '@/i18n/use-translate'
import type { NotionTask } from '../../../../shared/notion/notion-tasks'
import type { QuiboOrgSnapshot } from '../../../../shared/quibo/control-room-types'
import type { RuntimeClientTarget } from '../../../../shared/remote-runtime/host-catalog/runtime-client-target'
import type { NormalizedTaskItem } from '../task-page/split-list/types'
import type { QuiboTaskFacts, QuiboTaskFactsLookup } from './quibo-task-facts'
import type { QuiboSourcedTicket, QuiboWorkItems } from './quibo-work-items'
import { newTicketBlocker } from './QuiboNewTicketDialog'
import { QuiboInPipelineButton, QuiboSendToPipelineButton } from './QuiboSendToPipeline'
import { QuiboStartButton } from './QuiboTicketActions'
import { useQuiboOrgWorkflows } from './QuiboWorkflowField'
import { findDrawerTicket } from './use-quibo-drawer-ticket'
import { useQuiboHeldTasks } from './use-quibo-held-tasks'
import { useQuiboSendToPipeline } from './use-quibo-send-to-pipeline'
import type { QuiboShellState } from './use-quibo-shell-state'

/** Quibo has started this ticket and it is not over. */
function inPipeline(facts: QuiboTaskFacts | null | undefined): boolean {
  const stage = facts?.stage
  return stage?.kind === 'phase' && stage.id !== 'done' && !facts?.external
}

/** The one button of a task in the list: Launch, Send to Pipeline, or the way to it there. */
export function useQuiboTaskActions({
  target,
  orgName,
  snapshot,
  workItems,
  cards,
  facts,
  actions,
  onRefreshEngine,
  onOpenInPipeline,
  onOpenWorkflows
}: {
  target: RuntimeClientTarget
  orgName: string
  snapshot: QuiboOrgSnapshot | null
  workItems: QuiboWorkItems
  /** Notion's cards; empty in Quibo's own list. */
  cards: readonly NotionTask[]
  facts: QuiboTaskFactsLookup
  actions: Pick<QuiboShellState, 'busyActionId' | 'actionNotice' | 'launchTicket'>
  onRefreshEngine: () => Promise<void>
  onOpenInPipeline: (ticket: QuiboSourcedTicket) => void
  onOpenWorkflows: () => void
}) {
  const t = useTranslate()
  const held = useQuiboHeldTasks(snapshot?.tickets, cards, workItems, orgName)
  const cardsById = useMemo(() => new Map(cards.map((card) => [card.id, card])), [cards])
  const workflows = useQuiboOrgWorkflows(target, orgName, cards.length > 0)
  const sender = useQuiboSendToPipeline(target, orgName, onRefreshEngine)
  // The shell keeps the last answer, and only a launch from this list belongs here.
  const [launched, setLaunched] = useState(false)
  const blocked = newTicketBlocker(snapshot, t)

  const rowAction = (
    { id, category }: NormalizedTaskItem,
    tabbable: boolean
  ): { held: boolean; action: React.ReactNode } => {
    const tabIndex = tabbable ? 0 : -1
    const ticket = held.get(id)
    if (ticket) {
      return {
        held: true,
        action: (
          <QuiboStartButton
            ticket={ticket}
            actorRole={snapshot?.actorRole ?? null}
            state={{
              busyActionId: actions.busyActionId,
              launchTicket: (item) => {
                setLaunched(true)
                return actions.launchTicket(item)
              }
            }}
            tabIndex={tabIndex}
          />
        )
      }
    }
    const card = cardsById.get(id)
    const known = facts.byTaskId.get(id)
    if (card && inPipeline(known)) {
      const open = (): void => {
        const found = findDrawerTicket(
          workItems,
          { kind: 'notion', task: card, boardName: '' },
          orgName
        )
        if (found) {
          onOpenInPipeline(found)
        }
      }
      return {
        held: false,
        action: <QuiboInPipelineButton tabIndex={tabIndex} onOpen={open} />
      }
    }
    const over = category === 'done' || category === 'cancelled'
    if (card && !known && facts.complete && !over) {
      return {
        held: false,
        action: (
          <QuiboSendToPipelineButton
            organisationName={orgName}
            projects={snapshot?.projects ?? []}
            workflows={workflows}
            sending={sender.sendingId === id}
            blocked={blocked}
            tabIndex={tabIndex}
            onSend={(choice) => sender.send(card, choice)}
            onOpenWorkflows={onOpenWorkflows}
          />
        )
      }
    }
    return { held: false, action: null }
  }

  return { rowAction, notice: sender.notice ?? (launched ? actions.actionNotice : null) }
}
