import { describe, expect, it } from 'vitest'
import { getQuiboSetupProgress, parseQuiboSetupPrefs } from './quibo-setup-model'

describe('quibo setup prefs', () => {
  it('drops unknown or malformed persisted values instead of trusting them', () => {
    expect(parseQuiboSetupPrefs('{not json')).toEqual({ dismissed: false, skipped: [] })
    expect(parseQuiboSetupPrefs('{"dismissed":"yes","skipped":["host","bogus","host",3]}')).toEqual(
      { dismissed: false, skipped: ['host'] }
    )
  })

  it('counts skipped steps toward completion but reports real connections as done', () => {
    const progress = getQuiboSetupProgress(
      {
        pairedHostCount: 1,
        ticketSourceConnected: false,
        aiAccountDetected: false,
        workflowCount: 0
      },
      { dismissed: false, skipped: ['host', 'ai-accounts'] }
    )
    expect(progress.status).toEqual({
      host: 'done',
      'ticket-source': 'todo',
      'ai-accounts': 'skipped',
      workflow: 'todo'
    })
    expect(progress.doneCount).toBe(2)
    expect(progress.firstTodo).toBe('ticket-source')
    expect(progress.complete).toBe(false)
  })
})
