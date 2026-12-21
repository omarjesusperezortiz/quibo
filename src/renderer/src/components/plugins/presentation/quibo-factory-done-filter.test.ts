import { describe, expect, it } from 'vitest'
import {
  createMatcher,
  NO_FILTERS
} from '../../../../../../resources/plugins/launch/quibo.quibo-factory/src/filters'
import type { TicketCard } from '../../../../../../resources/plugins/launch/quibo.quibo-factory/src/protocol'

function card(id: string, title = ''): TicketCard {
  return {
    id,
    title,
    phase: '',
    workflow: 'build',
    autoClose: null,
    worker: '',
    pr: null,
    morePrs: 0,
    usage: '',
    needsHuman: false,
    canary: false,
    reason: ''
  }
}

describe('Factory Kanban hide-done filter', () => {
  const queued = card('Q-1', 'queued work')
  const active = card('Q-2', 'in progress work')
  const finished = card('Q-3', 'finished work')
  const done = new Set([finished])

  it('keeps done tickets visible by default', () => {
    const matches = createMatcher(NO_FILTERS, done)
    expect([queued, active, finished].filter(matches).map((c) => c.id)).toEqual([
      'Q-1',
      'Q-2',
      'Q-3'
    ])
  })

  it('hides only done tickets when hideDone is set', () => {
    const matches = createMatcher({ ...NO_FILTERS, hideDone: true }, done)
    expect([queued, active, finished].filter(matches).map((c) => c.id)).toEqual(['Q-1', 'Q-2'])
  })

  it('applies hideDone together with the search text', () => {
    const matches = createMatcher({ ...NO_FILTERS, hideDone: true, search: 'work' }, done)
    expect([queued, active, finished].filter(matches).map((c) => c.id)).toEqual(['Q-1', 'Q-2'])
    const none = createMatcher({ ...NO_FILTERS, hideDone: true, search: 'finished' }, done)
    expect([queued, active, finished].filter(none)).toEqual([])
  })
})
