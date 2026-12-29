import type { NotionTask, NotionTaskDetails } from '../../../../shared/notion/notion-tasks'
import type {
  QuiboEngineTicket,
  QuiboUsageGroup,
  QuiboUsageReport
} from '../../../../shared/quibo/control-room-types'
import { engineTaskId } from './quibo-task-items'

/** What only the columns that are hidden at first show. */
export type QuiboTaskDetails = NotionTaskDetails & {
  created?: string | null
  workflow?: string | null
  /** Undefined while it is read, null when no session was recorded. */
  cost?: Pick<QuiboUsageGroup, 'cost' | 'unknownSessions'> | null
}

export function collectTaskDetails(
  cards: readonly NotionTask[],
  tickets: readonly QuiboEngineTicket[],
  usage: QuiboUsageReport | null
): ReadonlyMap<string, QuiboTaskDetails> {
  const costs =
    usage?.status === 'ready' ? new Map(usage.ticket.map((group) => [group.key, group])) : null
  return new Map<string, QuiboTaskDetails>([
    ...cards.map(
      ({ id, details, createdTime }) => [id, { ...details, created: createdTime }] as const
    ),
    ...tickets.map(
      ({ id, workflowName, createdAt }) =>
        [
          engineTaskId(id),
          {
            workflow: workflowName,
            created: createdAt,
            cost: costs ? (costs.get(id) ?? null) : undefined
          }
        ] as const
    )
  ])
}
