import { afterEach, expect, it, vi } from 'vitest'
import { inspect } from './session-inspection'

const record = {
  id: 's',
  ticketId: 't',
  run: { claimNumber: 1, step: 'Fix' },
  kind: 'repo' as const,
  workspacePath: '/nowhere',
  worktreeId: 'w',
  branch: 'b',
  terminalHandle: 'h',
  paneKey: 'tab:leaf',
  startedAt: 0
}

afterEach(() => {
  vi.useRealTimers()
})

it('dates a silent agent from when it was first seen silent, and forgets that once it speaks', async () => {
  vi.useFakeTimers({ now: 1_000 })
  let lastOutputAt: number | null = null
  const cli = {
    terminals: async () => ({
      terminals: [
        {
          handle: 'h',
          worktreeId: 'w',
          tabId: 'tab',
          leafId: 'leaf',
          connected: true,
          lastOutputAt
        }
      ],
      truncated: false
    }),
    agents: async () => ({ worktrees: [] })
  }
  const silentSince = new Map<string, number>()
  const progress = async () => (await inspect(cli, record, silentSince)).lastProgressAt

  expect(await progress()).toBe(new Date(1_000).toISOString())
  vi.setSystemTime(9_000)
  expect(await progress()).toBe(new Date(1_000).toISOString())
  lastOutputAt = 5_000
  expect(await progress()).toBe(new Date(5_000).toISOString())
  lastOutputAt = null
  expect(await progress()).toBe(new Date(9_000).toISOString())
})
