import { expect, it } from 'vitest'
import type { NotionTask } from '../../../../shared/notion/notion-tasks'
import type { QuiboSourcedTicket } from './quibo-work-items'
import { findDrawerTicket } from './use-quibo-drawer-ticket'

const ticket = (computerId: string, id: string, orgName: string): QuiboSourcedTicket => ({
  key: `${computerId}:${id}`,
  id,
  number: 1,
  cardId: id,
  title: 'Export invoices',
  body: '',
  status: 'open',
  reason: null,
  workflowName: null,
  updatedAt: '',
  source: { computerId, computerName: computerId, target: { kind: 'local' }, orgName }
})
const items = (...tickets: QuiboSourcedTicket[]) => ({
  tickets,
  needsHumanTickets: [],
  approvals: [],
  gateTickets: []
})
const task: NotionTask = {
  id: 'card',
  title: 'export invoices ',
  url: '',
  status: null,
  bucket: 'todo',
  assignees: [],
  priority: null,
  lastEditedTime: ''
}
const card = { kind: 'notion' as const, task, boardName: 'Board' }

it('acts only on the one ticket a row can mean', () => {
  const studio = ticket('studio', 't1', 'Acme')
  const other = ticket('builder', 't1', 'Umbrella')
  const opened = { kind: 'engine' as const, key: 'studio:t1', id: 't1' }
  expect(findDrawerTicket(items(other, studio), opened, 'Acme')).toBe(studio)
  // Another computer's t1 is another ticket.
  expect(findDrawerTicket(items(other), opened, 'Acme')).toBeNull()

  expect(findDrawerTicket(items(studio), card, 'Acme')).toBe(studio)
  expect(findDrawerTicket(items(studio), card, 'Umbrella')).toBeNull()
  const twin = ticket('studio', 't2', 'Acme')
  expect(findDrawerTicket(items(studio, twin), card, 'Acme')).toMatchObject({ source: null })
})
