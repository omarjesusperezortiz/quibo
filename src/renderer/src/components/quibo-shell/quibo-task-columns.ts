import type { Translate } from '@/i18n/use-translate'
import type { NotionTask, NotionTaskDetailId } from '../../../../shared/notion/notion-tasks'

export type QuiboTaskColumnId =
  | 'stage'
  | 'agents'
  | 'status'
  | 'priority'
  | 'assignee'
  | 'workflow'
  | 'cost'
  | 'created'
  | 'edited'
  | NotionTaskDetailId

const WIDTHS: Record<QuiboTaskColumnId, number> = {
  stage: 136,
  agents: 140,
  status: 128,
  priority: 88,
  assignee: 132,
  workflow: 112,
  cost: 88,
  type: 84,
  epic: 118,
  sprint: 84,
  due: 72,
  points: 56,
  created: 72,
  edited: 56
}

export const SOURCE_COLUMNS: Record<'notion' | 'quibo', readonly QuiboTaskColumnId[]> = {
  notion: [
    'status',
    'priority',
    'assignee',
    'type',
    'epic',
    'sprint',
    'due',
    'points',
    'created',
    'edited'
  ],
  quibo: [
    'stage',
    'agents',
    'status',
    'priority',
    'assignee',
    'workflow',
    'cost',
    'created',
    'edited'
  ]
}
const USUAL: Record<'notion' | 'quibo', readonly QuiboTaskColumnId[]> = {
  notion: ['priority', 'assignee', 'edited'],
  quibo: ['stage', 'agents', 'priority', 'assignee', 'edited']
}
const EVERY_BOARD = new Set<QuiboTaskColumnId>(['status', 'priority', 'assignee', 'edited'])

const GAP = 12
const PADDING = 16
const TITLE_MIN_WIDTH = 330

const TASK_COLUMNS =
  'grid grid-cols-[minmax(0,1fr)_56px] items-center gap-3 px-4 @lg:grid-cols-[minmax(0,1fr)_88px_132px_56px] @4xl:grid-cols-[minmax(0,1fr)_136px_140px_88px_132px_56px]'
/** Without Stage and Agents, for the tickets of another task manager. */
const PLAIN_COLUMNS =
  'grid grid-cols-[minmax(0,1fr)_56px] items-center gap-3 px-4 @lg:grid-cols-[minmax(0,1fr)_88px_132px_56px]'

export type QuiboTaskGrid = {
  columns: readonly QuiboTaskColumnId[]
  /** Leaves out Stage and Agents, and marks what the Pipeline has. */
  plain: boolean
  className: string
  /** Set once the person picks other columns: fixed widths, wider than a narrow list. */
  custom: { template: string; minWidth: number; actionRight: number } | null
}

/** What the Columns menu offers: a board without sprints has no Sprint column. */
export function offeredColumns(
  source: 'notion' | 'quibo',
  cards: readonly NotionTask[]
): readonly QuiboTaskColumnId[] {
  if (source === 'quibo') {
    return SOURCE_COLUMNS.quibo
  }
  const held = new Set<string>(cards.flatMap(({ details }) => Object.keys(details ?? {})))
  if (cards.some(({ createdTime }) => createdTime)) {
    held.add('created')
  }
  return SOURCE_COLUMNS.notion.filter((id) => EVERY_BOARD.has(id) || held.has(id))
}

/** `chosen` is null until the person changes a column. */
export function taskGrid(
  source: 'notion' | 'quibo',
  offered: readonly QuiboTaskColumnId[],
  chosen: readonly QuiboTaskColumnId[] | null
): QuiboTaskGrid {
  const usual = USUAL[source]
  const columns = offered.filter((id) => (chosen ?? usual).includes(id))
  const plain = source === 'notion'
  if (columns.join() === usual.join()) {
    return { columns, plain, className: plain ? PLAIN_COLUMNS : TASK_COLUMNS, custom: null }
  }
  const cells = columns.reduce((sum, id) => sum + WIDTHS[id] + GAP, 0)
  return {
    columns,
    plain,
    className: 'grid items-center gap-3 px-4',
    custom: {
      template: `minmax(0,1fr) ${columns.map((id) => `${WIDTHS[id]}px`).join(' ')}`,
      minWidth: 2 * PADDING + TITLE_MIN_WIDTH + cells,
      actionRight: PADDING + cells
    }
  }
}

/** The columns a narrow list has no room for, Stage and Agents first. */
export function columnClass(id: QuiboTaskColumnId, { custom }: QuiboTaskGrid): string {
  if (custom || id === 'edited') {
    return ''
  }
  return id === 'stage' || id === 'agents' ? 'hidden @4xl:block' : 'hidden @lg:block'
}

export function columnLabel(id: QuiboTaskColumnId, t: Translate): string {
  switch (id) {
    case 'stage':
      return t('quibo.shell.tasks.columnStage', 'Stage')
    case 'agents':
      return t('quibo.shell.tasks.columnAgents', 'Agents')
    case 'status':
      return t('quibo.shell.tasks.columnStatus', 'Status')
    case 'priority':
      return t('auto.components.TaskPage.splitColumnPriority', 'Priority')
    case 'assignee':
      return t('auto.components.TaskPage.splitColumnAssignee', 'Assignee')
    case 'workflow':
      return t('quibo.shell.tasks.columnWorkflow', 'Workflow')
    case 'cost':
      return t('quibo.shell.tasks.columnCost', 'Cost')
    case 'type':
      return t('quibo.shell.tasks.columnType', 'Type')
    case 'epic':
      return t('quibo.shell.tasks.columnEpic', 'Epic')
    case 'sprint':
      return t('quibo.shell.tasks.columnSprint', 'Sprint')
    case 'due':
      return t('quibo.shell.tasks.columnDue', 'Due')
    case 'points':
      return t('quibo.shell.tasks.columnPoints', 'Points')
    case 'created':
      return t('quibo.shell.tasks.columnCreated', 'Created')
    case 'edited':
      return t('auto.components.TaskPage.splitColumnEdited', 'Edited')
  }
}
