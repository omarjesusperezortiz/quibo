import { expect, it } from 'vitest'
import type { NotionTask } from '../../../../shared/notion/notion-tasks'
import type { QuiboEngineTicket } from '../../../../shared/quibo/control-room-types'
import { buildTaskItems } from './quibo-task-items'

const card: NotionTask = {
  id: 'page-1',
  title: 'Fix the checkbox',
  url: '',
  status: 'Not started',
  bucket: 'todo',
  assignees: [],
  priority: null,
  lastEditedTime: null
}
const ticket: QuiboEngineTicket = {
  id: 'ticket-7',
  number: 7,
  cardId: 'T-7',
  title: 'Fix the checkbox',
  body: '',
  status: 'open',
  reason: null,
  workflowName: null,
  updatedAt: '2026-01-01T00:00:00.000Z'
}

it('names a card row after its ticket, so it can be found by that id', () => {
  expect(buildTaskItems([card], [ticket]).map(({ title }) => title)).toEqual([
    'T-7 · Fix the checkbox'
  ])
  expect(buildTaskItems([card], [])[0]?.title).toBe('Fix the checkbox')
})
