// @vitest-environment happy-dom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, expect, it } from 'vitest'
import { SOURCE_COLUMNS, taskGrid } from './quibo-task-columns'
import { QuiboTaskRow, type QuiboTaskButtonProps } from './QuiboTaskRow'

afterEach(cleanup)

it('keeps a long pull request line inside the title column when the list is narrow', () => {
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the row reads only these fields
  const item = {
    id: 'a',
    title: 'Ticket',
    category: 'todo',
    priority: null,
    assignees: [],
    editedAt: '2026-12-25T00:00:00Z'
  } as unknown as QuiboTaskButtonProps['item']
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the row reads only these fields
  const facts = {
    externalPullRequests: [
      { repo: 'shop-web', number: 1, url: '', state: 'merged', ci: 'passing', review: 'approved' }
    ]
  } as unknown as QuiboTaskButtonProps['facts']
  render(
    <QuiboTaskRow
      item={item}
      facts={facts}
      attention={null}
      selected={false}
      tabbable
      compact={false}
      grid={taskGrid('quibo', SOURCE_COLUMNS.quibo, null)}
      details={undefined}
      held={false}
      action={null}
      onOpen={() => {}}
    />
  )
  // Stacked under the title, a flex item is as wide as its text unless it is capped.
  expect(screen.getByTitle(/shop-web #1/).className).toContain('max-w-full')
})
