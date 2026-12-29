import type { QuiboPipelineRow } from './quibo-pipeline-rows'
import type { QuiboSourcedTicket } from './quibo-work-items'

function groupOf({ groupId, source }: QuiboSourcedTicket): string | null {
  return groupId ? JSON.stringify([source?.computerId, source?.orgName, groupId]) : null
}

/** The known rows, each with the pull requests of the rest of its change. `rows` follow `tickets`. */
export function withLinkedRows(
  rows: readonly (QuiboPipelineRow | null)[],
  tickets: readonly QuiboSourcedTicket[]
): QuiboPipelineRow[] {
  const groups = new Map<string, QuiboPipelineRow[]>()
  rows.forEach((row, i) => {
    const group = groupOf(tickets[i])
    if (group && row?.card.pr) {
      groups.set(group, [...(groups.get(group) ?? []), row])
    }
  })
  return rows.flatMap((row, i) => {
    const group = groupOf(tickets[i])
    const linked = (group && groups.get(group)?.filter((other) => other !== row)) || []
    return row ? [linked.length > 0 ? { ...row, linked } : row] : []
  })
}
