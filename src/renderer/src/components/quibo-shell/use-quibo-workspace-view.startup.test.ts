// @vitest-environment happy-dom
import { act, cleanup, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { QuiboComputerOption } from './quibo-shell-types'
import { useQuiboWorkspaceView } from './use-quibo-workspace-view'

const WORKSPACE = 'repo::/main'

type StoreState = {
  activeView: string
  activeWorktreeId: string | null
  persistedUIReady: boolean
  workspaceSessionReady: boolean
  unifiedTabsByWorktree: Record<string, { id: string }[]>
}

const store = vi.hoisted(() => {
  const state: StoreState = {
    activeView: 'activity',
    activeWorktreeId: null,
    persistedUIReady: true,
    workspaceSessionReady: false,
    unifiedTabsByWorktree: {}
  }
  return { state, listeners: new Set<() => void>() }
})

function change(next: Partial<StoreState>): void {
  store.state = { ...store.state, ...next }
  store.listeners.forEach((listener) => listener())
}

vi.mock('@/store', () => ({ useAppStore: { getState: () => store.state } }))
vi.mock('@/store/actions', () => ({
  appStoreActions: {
    setActiveView: (activeView: string) => change({ activeView }),
    setActiveWorktree: (activeWorktreeId: string) => change({ activeWorktreeId })
  }
}))
vi.mock('@/store/use-app-store-keys', () => ({
  subscribeAppStoreKeys: (_keys: unknown, listener: () => void) => {
    store.listeners.add(listener)
    return () => store.listeners.delete(listener)
  },
  useAppStoreKey: (key: keyof StoreState) => store.state[key]
}))
vi.mock('@/lib/workspace/activation/worktree-activation', () => ({
  activateAndRevealWorkspaceWithOutcome: vi.fn()
}))

const computer: QuiboComputerOption = {
  id: 'local',
  label: 'Computer',
  subtitle: '',
  target: { kind: 'local' },
  online: true,
  connection: 'connected',
  transport: 'local',
  isLocal: true,
  address: null
}
const setSection = vi.fn()

function renderOnHome() {
  return renderHook(() =>
    useQuiboWorkspaceView(
      {
        section: 'home',
        setSection,
        activeComputer: computer,
        computers: [computer],
        selectComputer: () => {}
      },
      [],
      { agentsVisible: false, settingsOpen: false, botChatOpen: false }
    )
  )
}

beforeEach(() => {
  setSection.mockClear()
  store.state = {
    activeView: 'activity',
    activeWorktreeId: null,
    persistedUIReady: true,
    workspaceSessionReady: false,
    unifiedTabsByWorktree: {}
  }
})
afterEach(cleanup)

it('opens a terminal focused before the saved session has loaded', () => {
  const { result } = renderOnHome()
  act(() => {
    change({ activeWorktreeId: WORKSPACE })
    change({ activeView: 'terminal' })
    change({ unifiedTabsByWorktree: { [WORKSPACE]: [{ id: 'tab' }] } })
  })
  expect(setSection).toHaveBeenCalledWith('agents')

  // Loading the saved session deselects the workspace.
  act(() => {
    change({ activeWorktreeId: null })
    change({ workspaceSessionReady: true })
  })
  expect(result.current.sessionOpen).toBe(true)
  expect(store.state.activeWorktreeId).toBe(WORKSPACE)
})

it('stays on Home when only the saved session selects a workspace', () => {
  const { result } = renderOnHome()
  act(() => {
    change({ activeWorktreeId: WORKSPACE })
    change({ workspaceSessionReady: true })
  })
  expect(setSection).not.toHaveBeenCalled()
  expect(result.current.sessionOpen).toBe(false)
})
