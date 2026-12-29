import { expect, it } from 'vitest'
import { detailPageIds, readTaskDetails } from './notion-task-details'

const SPRINT = '11111111-1111-1111-1111-111111111111'

it('reads the details a board has, whatever kind of property holds them', () => {
  const page = {
    properties: {
      Tipo: { select: { name: 'Bug' } },
      Épica: { multi_select: [{ name: 'Checkout' }, { name: 'Accounts' }] },
      '🏃 Sprint': { relation: [{ id: SPRINT }] },
      'Fecha límite': { date: { start: '2026-01-08' } },
      'Story points': { number: 0 },
      'Type of client': { select: { name: 'School' } }
    }
  }
  expect(detailPageIds(page)).toEqual([SPRINT])
  expect(readTaskDetails(page, new Map([[SPRINT, 'Sprint 10']]))).toEqual({
    type: 'Bug',
    epic: 'Checkout, Accounts',
    sprint: 'Sprint 10',
    due: '2026-01-08',
    points: '0'
  })
})

it('tells an empty property from one the board does not have', () => {
  expect(readTaskDetails({ properties: { Due: { date: null } } }, new Map())).toEqual({ due: null })
})
