import { uiDateTimeFormat } from '@/i18n/ui-intl-formatters'
import type { QuiboEngineTicket } from '../../../../shared/quibo/control-room-types'

/** The engine starts it only after someone presses Launch. */
export const waitsForLaunch = ({
  awaitingLaunch,
  heldBy,
  status
}: Pick<QuiboEngineTicket, 'awaitingLaunch' | 'heldBy' | 'status'>): boolean =>
  !heldBy && awaitingLaunch === true && (status === 'open' || status === 'waiting')

const WHEN: Intl.DateTimeFormatOptions = { dateStyle: 'medium', timeStyle: 'short' }
const LIMIT = /subscription usage limit until (\S+)(?: \([^()]*\))?$/

/** The engine's words, with the end of a usage limit as a time a person reads. */
export const readableReason = (reason: string): string =>
  reason.replace(LIMIT, (whole, at: string) => {
    const until = Date.parse(at)
    return Number.isNaN(until)
      ? whole
      : `subscription usage limit until ${uiDateTimeFormat(WHEN).format(until)}`
  })

/** Why a launched ticket has not started, in the engine's words. */
export const waitReason = (
  ticket: Pick<QuiboEngineTicket, 'awaitingLaunch' | 'heldBy' | 'status' | 'reason'>
): string | null =>
  ticket.status === 'waiting' && !waitsForLaunch(ticket)
    ? readableReason(ticket.reason ?? '') || null
    : null
