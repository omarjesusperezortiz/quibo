// @vitest-environment happy-dom
import { cleanup, render, screen } from '@testing-library/react'
import type { ComponentProps } from 'react'
import { afterEach, expect, it, vi } from 'vitest'
import { ControlRoomBottomCards } from './ControlRoomBottomCards'

vi.mock('@/i18n/use-translate', () => ({
  useTranslate: () => (_key: string, fallback: string) => fallback
}))
vi.mock('./QuiboHomeAutomations', () => ({ QuiboHomeAutomations: () => null }))
vi.mock('./MachineHealthCard', () => ({
  MachineHealthCard: ({ agents }: { agents?: { state: string } }) => (
    <p>{agents?.state ?? 'missing'}</p>
  )
}))
afterEach(cleanup)

it('counts the agents of the one computer behind All Machines', () => {
  const props = {
    sprintCounts: { total: 0, done: 0, inProgress: 0, review: 0, notStarted: 0, open: 0 },
    automations: [],
    agents: new Map([['local', { state: 'known', running: 0, waiting: 0 }]]),
    activeComputer: { id: 'all', isAllMachines: true },
    fleet: [{ computer: { id: 'local' } }],
    onNavigate: () => {}
  } as unknown as ComponentProps<typeof ControlRoomBottomCards>
  render(<ControlRoomBottomCards {...props} />)
  expect(screen.getByText('known')).toBeTruthy()
})
