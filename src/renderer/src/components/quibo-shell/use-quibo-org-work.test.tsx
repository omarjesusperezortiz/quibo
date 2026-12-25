// @vitest-environment happy-dom
import { cleanup, renderHook } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { useQuiboOrgWork } from './use-quibo-org-work'

vi.mock('./use-quibo-agent-scope', () => ({
  useQuiboAgentScope: (_state: unknown, tabs: unknown) => ({ sessionTabs: tabs, ownerOf: null })
}))
vi.mock('./use-quibo-org-automations', () => ({
  useQuiboAutomationsReading: () => ({ key: '' }),
  useQuiboOrgAutomations: () => []
}))
vi.mock('./quibo-computer-agents', () => ({ agentsByComputer: () => new Map() }))
afterEach(cleanup)

const state = {
  activeOrg: null,
  fleet: [
    {
      computer: { id: 'studio', label: '100.64.0.2' },
      health: { hostname: 'Omars-Mac-mini.local' }
    }
  ]
} as never

it('names a paired computer by its machine, as the computer list does', () => {
  const tabs = [
    { id: 'a', computerId: 'studio', computerName: '100.64.0.2' },
    { id: 'b', computerId: 'studio', computerName: 'build-server' }
  ] as never
  const { result } = renderHook(() => useQuiboOrgWork(state, [], tabs, [] as never, [] as never))

  expect(result.current.sessionTabs.map((tab) => tab.computerName)).toEqual([
    'Mac mini',
    'build-server'
  ])
})
