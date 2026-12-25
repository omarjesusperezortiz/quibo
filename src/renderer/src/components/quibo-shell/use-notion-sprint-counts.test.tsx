// @vitest-environment happy-dom
import { cleanup, renderHook, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { useNotionSprintCounts } from './use-notion-sprint-counts'

const pages = vi.hoisted(() => ({ read: 0 }))
vi.mock('@/runtime/notion/runtime-notion-client', () => ({
  subscribeNotionConnectionChanged: () => () => {},
  notionGetTask: vi.fn(),
  notionListTasks: async (_target: unknown, { cursor }: { cursor?: string }) => {
    pages.read += 1
    const page = Number(cursor ?? 0)
    return {
      ok: true,
      dataSourceName: 'Tasks',
      nextCursor: page < 3 ? String(page + 1) : null,
      tasks: Array.from({ length: 50 }, (_, index) => ({
        id: `${page}-${index}`,
        title: `Card ${page}-${index}`,
        url: '',
        status: 'In progress',
        bucket: 'in_progress',
        assignees: [],
        priority: null,
        lastEditedTime: null
      }))
    }
  }
}))
afterEach(cleanup)

const target = { kind: 'local' } as const
const notion = {
  organisationId: 'org',
  showsTasks: true,
  needsConnection: false,
  status: null,
  unknown: false,
  checking: false
}

it('reads every card, not only the first hundred, and keeps them on a reload', async () => {
  const { result } = renderHook(() => useNotionSprintCounts(target, notion, null, [], null))
  await waitFor(() => expect(result.current.sprintCounts.inProgress).toBe(200))
  const seen: number[] = []
  result.current.notionCards.reload()
  await waitFor(() => {
    seen.push(result.current.sprintCounts.inProgress)
    expect(pages.read).toBe(8)
  })
  expect(seen.every((count) => count === 200)).toBe(true)
})
