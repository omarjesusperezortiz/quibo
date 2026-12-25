// @vitest-environment happy-dom
import { act, cleanup, renderHook } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { useQuiboWorkspaceView } from './use-quibo-workspace-view'

const store = vi.hoisted(() => ({
  state: {
    activeView: 'terminal',
    activeWorktreeId: 'repo::/main' as string | null,
    persistedUIReady: true,
    workspaceSessionReady: true,
    unifiedTabsByWorktree: {} as Record<string, { id: string }[]>
  },
  listeners: new Set<() => void>()
}))

vi.mock('@/store', () => ({ useAppStore: { getState: () => store.state } }))
vi.mock('@/store/actions', () => ({ appStoreActions: { setActiveView: vi.fn() } }))
vi.mock('@/store/use-app-store-keys', () => ({
  subscribeAppStoreKeys: (_keys: unknown, listener: () => void) => {
    store.listeners.add(listener)
    return () => store.listeners.delete(listener)
  },
  useAppStoreKey: (key: keyof typeof store.state) => store.state[key]
}))
vi.mock('@/lib/workspace/activation/worktree-activation', () => ({
  activateAndRevealWorkspaceWithOutcome: vi.fn()
}))
afterEach(cleanup)

const computer = { id: 'local', isAllMachines: false } as never

it('returns to the Agents lists when the last tab of the open session closes', () => {
  const { result } = renderHook(() =>
    useQuiboWorkspaceView(
      {
        section: 'agents',
        setSection: () => {},
        activeComputer: computer,
        computers: [computer],
        selectComputer: () => {}
      },
      [],
      { agentsVisible: true, settingsOpen: false, botChatOpen: false }
    )
  )
  act(() => result.current.showSession())
  expect(result.current.sessionOpen).toBe(true)

  act(() => {
    store.state = { ...store.state, activeWorktreeId: null }
    store.listeners.forEach((listener) => listener())
  })

  expect(result.current.sessionOpen).toBe(false)
})

it('returns to the Agents lists when the open session is left without tabs', () => {
  vi.useFakeTimers()
  store.state = {
    ...store.state,
    activeWorktreeId: 'repo::/main',
    unifiedTabsByWorktree: { 'repo::/main': [{ id: 'tab' }] }
  }
  const { result } = renderHook(() =>
    useQuiboWorkspaceView(
      {
        section: 'agents',
        setSection: () => {},
        activeComputer: computer,
        computers: [computer],
        selectComputer: () => {}
      },
      [],
      { agentsVisible: true, settingsOpen: false, botChatOpen: false }
    )
  )
  act(() => result.current.showSession())

  // `quibo terminal close` removes the tab and leaves the workspace selected.
  act(() => {
    store.state = { ...store.state, unifiedTabsByWorktree: {} }
    store.listeners.forEach((listener) => listener())
    vi.runAllTimers()
  })

  expect(result.current.sessionOpen).toBe(false)
  vi.useRealTimers()
})
