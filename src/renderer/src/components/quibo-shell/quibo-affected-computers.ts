import type { QuiboOrgSnapshot, QuiboOrgSummary } from '../../../../shared/quibo/control-room-types'
import type { QuiboComputerOption, QuiboMachineOverview } from './quibo-shell-types'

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

export function isComputerConnected(
  computerId: string,
  physicalComputers: readonly QuiboComputerOption[]
): boolean {
  return physicalComputers.some((c) => c.id === computerId && c.connection === 'connected')
}

export function droppedSnapshot(snapshot: QuiboOrgSnapshot): QuiboOrgSnapshot {
  return {
    ...snapshot,
    org: droppedOrg(snapshot.org),
    online: false,
    tickets: [],
    approvals: [],
    claims: []
  }
}

export function droppedOrg(org: QuiboOrgSummary): QuiboOrgSummary {
  return { ...org, online: false, needsYouCount: 0, openTasksCount: 0, runningAgentsCount: 0 }
}
