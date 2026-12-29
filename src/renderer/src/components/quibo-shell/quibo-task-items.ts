import { waitsForPullRequest } from '../../../../packages/quibo/src/bridge/engine-reader'
import type { NotionTask } from '../../../../shared/notion/notion-tasks'
import type { QuiboExternalPhase } from '../../../../shared/quibo/external-ticket-schema'
import type { QuiboEngineTicket } from '../../../../shared/quibo/control-room-types'
import { notionTaskToNormalized } from '../task-page/notion/notion-task-adapter'
import type { NormalizedStatusCategory, NormalizedTaskItem } from '../task-page/split-list/types'
import { matchCards } from './quibo-card-tickets'
import { externalWork, ticketName } from './quibo-external-ticket'
import { waitsForLaunch } from './quibo-held-ticket'
import type { QuiboTaskAttention, QuiboTaskAttentionLookup } from './quibo-task-attention'

const ENGINE_PREFIX = 'engine:'

export const engineTaskId = (ticketId: string): string => `${ENGINE_PREFIX}${ticketId}`
export const isEngineTaskId = (taskId: string): boolean => taskId.startsWith(ENGINE_PREFIX)
export const engineTicketId = (taskId: string): string =>
  taskId.startsWith(ENGINE_PREFIX) ? taskId.slice(ENGINE_PREFIX.length) : taskId

const EXTERNAL_CATEGORIES: Record<QuiboExternalPhase, NormalizedStatusCategory> = {
  queued: 'todo',
  unknown: 'todo',
  spec: 'in_progress',
  implementation: 'in_progress',
  verification: 'in_review',
  review: 'in_review',
  merge: 'in_review',
  deploy: 'in_review',
  done: 'done'
}

export function engineStatusCategory(ticket: QuiboEngineTicket): NormalizedStatusCategory {
  const { status } = ticket
  const external = externalWork(ticket)
  if (external) {
    return EXTERNAL_CATEGORIES[external.phase]
  }
  if (waitsForPullRequest(ticket)) {
    return 'in_review'
  }
  if (status === 'running' || status === 'stopping') {
    return 'in_progress'
  }
  if (status === 'needs-approval' || status === 'needs-owner') {
    return 'in_review'
  }
  if (status === 'done') {
    return 'done'
  }
  if (status === 'cancelled') {
    return 'cancelled'
  }
  return 'todo'
}

function engineStatusLabel(ticket: QuiboEngineTicket): string {
  if (externalWork(ticket)) {
    return ticket.external?.status ?? 'Not known'
  }
  if (waitsForLaunch(ticket)) {
    return 'Waiting for Launch'
  }
  if (waitsForPullRequest(ticket)) {
    return 'In review'
  }
  const map: Record<string, string> = {
    open: 'Not started',
    waiting: 'Not started',
    running: 'In progress',
    stopping: 'In progress',
    'needs-approval': 'Needs approval',
    'needs-owner': 'Needs owner',
    done: 'Done',
    cancelled: 'Cancelled'
  }
  return map[ticket.status] ?? ticket.status
}

// The engine takes any whole number, so anything above urgent is urgent too.
const PRIORITIES: readonly (string | null)[] = [null, 'Medium', 'High', 'Urgent']

function engineTicketToNormalized(ticket: QuiboEngineTicket): NormalizedTaskItem {
  return {
    id: engineTaskId(ticket.id),
    source: 'native',
    title: `${ticketName(ticket)} · ${ticket.title}`,
    url: '',
    status: engineStatusLabel(ticket),
    category: engineStatusCategory(ticket),
    priority: PRIORITIES[Math.min(ticket.priority ?? 0, 3)] ?? null,
    assignees: [],
    editedAt: ticket.updatedAt
  }
}

/** The card's row carries the id Pipeline and the drawer show for its ticket. */
function withTicketName(
  item: NormalizedTaskItem,
  tickets: readonly QuiboEngineTicket[] | undefined
): NormalizedTaskItem {
  const name = tickets?.length === 1 ? ticketName(tickets[0]) : null
  return name && !item.title.includes(name) ? { ...item, title: `${name} · ${item.title}` } : item
}

/** Notion's cards, then the engine tickets that belong to none of them. */
export function buildTaskItems(
  cards: readonly NotionTask[],
  tickets: readonly QuiboEngineTicket[]
): NormalizedTaskItem[] {
  const byCard = matchCards(cards, tickets)
  const matched = new Set([...byCard.values()].flat())
  return [
    ...cards.map((card) => withTicketName(notionTaskToNormalized(card), byCard.get(card.id))),
    ...tickets.filter((ticket) => !matched.has(ticket)).map(engineTicketToNormalized)
  ]
}

export const taskAttention = (
  item: Pick<NormalizedTaskItem, 'id'>,
  { byTaskId }: QuiboTaskAttentionLookup
): QuiboTaskAttention | null => byTaskId.get(item.id) ?? null
