export type QuiboActedItem = {
  computerId: string
  ticketId: string
  approvalId?: string
}

type ItemHolder = {
  computer: { id: string }
  snapshot: {
    tickets: readonly { id: string }[]
    approvals: readonly { id: string; ticketId: string }[]
  } | null
}

/** The computer that ran the action, plus every other one whose snapshot shows the same item. */
export function computersToRefresh(
  { computerId, ticketId, approvalId }: QuiboActedItem,
  fleet: readonly ItemHolder[]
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
