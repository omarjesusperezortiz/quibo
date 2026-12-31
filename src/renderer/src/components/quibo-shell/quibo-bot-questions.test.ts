import { describe, expect, it } from 'vitest'
import { makeTestBotItem } from '../../../../shared/bots/bot-item.test-fixture'
import { fixtureCos as bot } from '../../component-fixtures/fixture-bot-panel'
import type { QuiboAttention } from './quibo-attention-items'
import { botQuestionKey, botQuestionTitle, withBotQuestions } from './quibo-bot-questions'

const item = makeTestBotItem(7, {
  title: 'Mirror the pipelines',
  status: 'needs_you',
  question: { eventId: 'e1', text: 'Shall I start?\nIt only reads.', gist: 'Shall I start?' }
})
const attention: QuiboAttention = {
  items: [
    {
      group: 'failed-ci',
      key: 't1',
      cardId: 'T-1',
      title: 'Fix the cart',
      detail: null,
      prNumber: 9,
      ticketSlug: null,
      source: null
    }
  ],
  unread: [],
  older: [],
  loading: false
}

describe('questions from bots', () => {
  it('names an item by its question, or its title when it has none', () => {
    expect(botQuestionTitle(item)).toBe('Shall I start?')
    expect(botQuestionTitle({ ...item, question: null })).toBe('Mirror the pipelines')
  })

  it('come first in the bell, under the key Needs you opens', () => {
    const key = botQuestionKey(bot, item.uid)
    const { items } = withBotQuestions(attention, [{ key, bot, item }])
    expect(items.map(({ group }) => group)).toEqual(['questions', 'failed-ci'])
    expect(items[0]).toMatchObject({ key, title: 'Shall I start?', detail: bot.name })
  })

  it('leave the bell alone when there are none', () => {
    expect(withBotQuestions(attention, [])).toBe(attention)
  })
})
