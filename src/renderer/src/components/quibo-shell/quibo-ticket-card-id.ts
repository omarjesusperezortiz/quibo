import type { QuiboSourcedTicket } from './quibo-work-items'
import type { QuiboTicketCloudSession } from './use-quibo-cloud-sessions'

/** The id of the source card, which leads the title when the ticket came from one (`Q-447: …`). */
export function sourceCardId(title: string): string | null {
  const id = /^\s*([A-Za-z][A-Za-z0-9]*-\d+)\b/.exec(title)?.[1].toUpperCase() ?? null
  return id && !/^T-\d+$/.test(id) ? id : null
}

/** The ticket's cloud sessions, newest first. */
export function ticketCloudSessions(
  ticket: Pick<QuiboSourcedTicket, 'title' | 'cardId'>,
  byTicketId: ReadonlyMap<string, readonly QuiboTicketCloudSession[]>
): QuiboTicketCloudSession[] {
  return [...new Set([sourceCardId(ticket.title), ticket.cardId.toUpperCase()])]
    .flatMap((id) => (id && byTicketId.get(id)) || [])
    .sort((a, b) => b.session.recordedAt.localeCompare(a.session.recordedAt))
}
