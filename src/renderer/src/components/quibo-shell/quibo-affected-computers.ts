import type { QuiboMachineOverview } from './quibo-shell-types'

export type QuiboActedItem = {
  computerId: string
  ticketId: string
  approvalId?: string
}

/** The computer that ran the action, plus every other one whose snapshot shows the same item. */
export function computersToRefresh(
  { computerId, ticketId, approvalId }: QuiboActedItem,
  fleet: readonly Pick<QuiboMachineOverview, 'computer' | 'snapshot'>[]
): string[] {
  const holders = fleet.filter(
    ({ snapshot }) =>
      snapshot?.tickets.some((ticket) => ticket.id === ticketId) ||
      snapshot?.approvals.some(
        (approval) => approval.id === approvalId || approval.ticketId === ticketId
      )
  )
  return [...new Set([computerId, ...holders.map(({ computer }) => computer.id)])]
}
