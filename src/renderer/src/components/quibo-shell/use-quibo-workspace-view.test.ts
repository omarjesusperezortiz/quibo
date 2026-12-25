import { beforeEach, describe, expect, it, vi } from 'vitest'
import { showWorkspace } from './use-quibo-workspace-view'

const tabs = { renderableTabCount: 0 }
const setActiveWorktree = vi.hoisted(() => vi.fn())
const activate = vi.hoisted(() => vi.fn())

vi.mock('@/store', () => ({
  useAppStore: { getState: () => ({ reconcileWorktreeTabModel: () => tabs }) }
}))
vi.mock('@/store/actions', () => ({ appStoreActions: { setActiveWorktree } }))
vi.mock('@/lib/workspace/activation/worktree-activation', () => ({
  activateAndRevealWorkspaceWithOutcome: activate
}))

describe('showWorkspace', () => {
  beforeEach(() => {
    tabs.renderableTabCount = 0
    activate.mockClear()
  })

  it('gives a workspace with no tabs a terminal instead of an empty screen', () => {
    showWorkspace('repo::/main', undefined)
    expect(activate).toHaveBeenCalledWith('repo::/main', expect.anything())
  })

  it('leaves a workspace with tabs as it is', () => {
    tabs.renderableTabCount = 1
    showWorkspace('repo::/main', undefined)
    expect(activate).not.toHaveBeenCalled()
  })

  it('adds no terminal for a caller that opens its own', () => {
    showWorkspace('repo::/main', undefined, { seed: false })
    expect(activate).not.toHaveBeenCalled()
  })
})
