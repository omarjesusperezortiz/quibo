// @vitest-environment happy-dom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { QuiboTicketStage, ticketStatusLabel } from './QuiboTicketStage'
import type { QuiboDrawerTicket } from './use-quibo-drawer-ticket'

vi.mock('@/i18n/use-translate', () => ({
  useTranslate: () => (_key: string, fallback: string) => fallback
}))

afterEach(cleanup)

it('shows the workflow steps of a queued ticket that never ran, with none current', () => {
  const detail = {
    ticket: {
      id: '16',
      status: 'waiting',
      reason: 'Run agents is off on Studio',
      workflowName: 'dev-flow',
      lastRun: null
    },
    row: null
  } as unknown as QuiboDrawerTicket
  render(
    <QuiboTicketStage
      detail={detail}
      steps={
        { status: 'ready', place: null, steps: [{ name: 'spec' }, { name: 'merge' }] } as never
      }
      onOpenWorkflow={() => {}}
      notionTask={null}
    />
  )

  expect(screen.getAllByRole('listitem')).toHaveLength(2)
  expect(screen.queryByText(/does not say which one/)).toBeNull()
  expect(screen.getByText('Run agents is off on Studio')).toBeTruthy()
})

it('names a cancelled ticket the way the Pipeline does, not by the engine status', () => {
  const row = { cancelled: true } as QuiboDrawerTicket['row']

  expect(ticketStatusLabel(row, 'cancelled', (_key, fallback) => fallback)).toBe('Cancelled')
})
