// @vitest-environment happy-dom
import { act, cleanup, renderHook } from '@testing-library/react'
import { afterEach, expect, it } from 'vitest'
import type { NormalizedTaskItem } from '../task-page/split-list/types'
import { useQuiboTaskFilters } from './use-quibo-task-filters'

afterEach(cleanup)

const item = (id: string, status: string, category: NormalizedTaskItem['category']) =>
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the filters read only these fields
  ({
    id,
    title: id,
    status,
    category,
    assignees: [],
    isAssignedToMe: false,
    inCurrentSprint: false,
    priority: null,
    editedAt: '2026-12-25T00:00:00Z'
  }) as unknown as NormalizedTaskItem

const open = [item('a', 'In progress', 'in_progress')]
const aside = [item('b', 'Cancelled', 'cancelled'), item('c', 'Done', 'done')]

it('keeps a chip for the finished tickets it leaves out, and shows them on a press', () => {
  const { result } = renderHook(() => useQuiboTaskFilters(open, '', 'list', () => false, aside))
  const chips = () => result.current.statusChips.map(({ label, count }) => [label, count])

  expect(chips()).toEqual([
    ['All', 1],
    ['In progress', 1],
    ['Done', 1],
    ['Cancelled', 1]
  ])
  expect(result.current.visible.map(({ id }) => id)).toEqual(['a'])

  act(() => result.current.setStatus('Cancelled'))
  expect(result.current.visible.map(({ id }) => id)).toEqual(['b'])
})
