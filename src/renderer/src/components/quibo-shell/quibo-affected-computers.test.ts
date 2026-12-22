import { describe, expect, it } from 'vitest'
import type { QuiboOrgSnapshot } from '../../../../shared/quibo/control-room-types'
import { computersToRefresh } from './quibo-affected-computers'
import type { QuiboComputerOption } from './quibo-shell-types'

function holder(id: string, ticketIds: string[], approvals: { id: string; ticketId: string }[]) {
  return {
    computer: { id } as QuiboComputerOption,
    snapshot: {
      tickets: ticketIds.map((ticketId) => ({ id: ticketId })),
      approvals
    } as QuiboOrgSnapshot
  }
}

describe('computersToRefresh', () => {
  const fleet = [
    holder('local', ['t1', 't2'], [{ id: 'a1', ticketId: 't1' }]),
    holder('mini', ['t1'], []),
    holder('studio', [], [{ id: 'a1', ticketId: 't1' }]),
    holder('other', ['t9'], [{ id: 'a9', ticketId: 't9' }]),
    { computer: { id: 'empty' } as QuiboComputerOption, snapshot: null }
  ]

  it('picks the source once and every other computer showing the ticket or its approval', () => {
    const item = { computerId: 'mini', ticketId: 't1', approvalId: 'a1' }
    expect(computersToRefresh(item, fleet)).toEqual(['mini', 'local', 'studio'])
  })

  it('still finds copies of a launched ticket, which has no approval id', () => {
    expect(computersToRefresh({ computerId: 'local', ticketId: 't1' }, fleet)).toEqual([
      'local',
      'mini',
      'studio'
    ])
    expect(computersToRefresh({ computerId: 'local', ticketId: 't2' }, fleet)).toEqual(['local'])
  })

  it('refreshes the source even when its snapshot no longer holds the item', () => {
    expect(computersToRefresh({ computerId: 'empty', ticketId: 'gone' }, fleet)).toEqual(['empty'])
  })
})
