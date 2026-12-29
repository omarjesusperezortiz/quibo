import type { TicketChangesQuestion } from '../quibo-tickets/use-ticket-changes'
import { shownSpec, type QuiboSpecChoice } from './quibo-shown-spec'
import type { QuiboComputerOption } from './quibo-shell-types'
import type { QuiboDrawerTicket } from './use-quibo-drawer-ticket'
import { useQuiboTicketDocuments } from './use-quibo-ticket-documents'
import { useQuiboTicketSpec } from './use-quibo-ticket-spec'

/** What the Spec tab shows. Null hides the tab. */
export function useQuiboSpecChoice(
  question: TicketChangesQuestion | null,
  { ticket, row }: QuiboDrawerTicket,
  computers: readonly QuiboComputerOption[]
): QuiboSpecChoice | null {
  return shownSpec(
    useQuiboTicketSpec(question, row, ticket?.body ?? ''),
    useQuiboTicketDocuments(ticket, computers)
  )
}
