import { describe, expect, it } from 'vitest'
import { normalizeQuiboSetupState } from './quibo-setup-state'

describe('normalizeQuiboSetupState', () => {
  it('keeps only known values from a persisted payload', () => {
    expect(
      normalizeQuiboSetupState({
        wizardShown: true,
        dismissed: 'yes',
        skipped: ['ai-accounts', 'removed-step', 4],
        confirmed: ['first-workflow', 'pair-host'],
        ticketSource: 'trello'
      })
    ).toEqual({
      wizardShown: true,
      dismissed: false,
      skipped: ['ai-accounts'],
      confirmed: ['pair-host', 'first-workflow'],
      ticketSource: null
    })
  })
})
