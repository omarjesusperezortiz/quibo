import type { QuiboStandingRole } from './quibo-standing-sessions'
import type { QuiboSourcedTicket } from './quibo-work-items'

/** The organisation's own work, never sent to Notion. Older engines and hosts send neither field. */
type InternalFields = { internal?: boolean; assignedTo?: QuiboStandingRole | null }

export const isInternalTicket = (ticket: QuiboSourcedTicket & InternalFields): boolean =>
  ticket.internal === true

/** The standing agent an internal ticket is for. */
export const ticketAssignee = (
  ticket: QuiboSourcedTicket & InternalFields
): QuiboStandingRole | null => (ticket.internal && ticket.assignedTo) || null
