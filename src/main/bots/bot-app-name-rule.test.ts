import { describe, expect, it } from 'vitest'
import type { Bot } from '../../shared/bot-types'
import { generatedBotHomeFiles } from './bot-home'
import { buildBotPreamble } from './bot-preamble'

const RULE = 'Call the app Quibo when you talk to anyone'

describe('the app name a bot is told', () => {
  it('is Quibo in its prompt', () => {
    const text = buildBotPreamble({ name: 'Ada', agent: 'claude', soul: null, memory: null })
    expect(text.split('\n')[0]).toContain('You are Ada, a bot that runs in Quibo.')
    expect(text.split('\n')[0]).toContain(RULE)
  })

  it('is Quibo in its AGENTS.md', () => {
    const bot = { id: 'b', name: 'Ada', agent: 'claude', members: [] } as unknown as Bot
    const agents = generatedBotHomeFiles(bot).find(({ path }) => path === 'AGENTS.md')?.text
    expect(agents).toContain('You are Ada, a bot that runs in Quibo.')
    expect(agents).toContain(RULE)
    expect(agents).toContain('Quibo writes this file')
  })
})
