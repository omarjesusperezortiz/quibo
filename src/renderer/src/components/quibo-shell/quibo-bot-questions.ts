import type { Bot } from '../../../../shared/bot-types'
import { botItemQuestionLine } from '../../../../shared/bots/bot-item-ask'
import { formatBotItemNumber, type BotItem } from '../../../../shared/bots/bot-items'
import type { QuiboAttention, QuiboAttentionItem } from './quibo-attention-items'
import { botKey, type QuiboBotRef } from './quibo-bot-organisations'

/** An item a bot left for a person to answer. */
export type QuiboBotQuestion = { key: string; bot: Bot; item: BotItem }

export type QuiboBotQuestions = {
  questions: readonly QuiboBotQuestion[]
  /** Some bot has not answered yet, or its computer could not be read. */
  loading: boolean
  unread: boolean
}

export const NO_BOT_QUESTIONS: QuiboBotQuestions = { questions: [], loading: false, unread: false }

export const botQuestionKey = (bot: QuiboBotRef, uid: string): string =>
  `bot-question:${botKey(bot)}:${uid}`

/** The question's first line; an item can wait without one. */
export function botQuestionTitle({ question, title }: BotItem): string {
  return botItemQuestionLine(question?.gist ?? '') || title
}

const attentionItem = ({ key, bot, item }: QuiboBotQuestion): QuiboAttentionItem => ({
  group: 'questions',
  key,
  cardId: formatBotItemNumber(item.number),
  title: botQuestionTitle(item),
  detail: bot.name,
  prNumber: null,
  ticketSlug: null,
  source: null
})

/** The bell's list with the bots' questions first. */
export function withBotQuestions(
  attention: QuiboAttention,
  questions: readonly QuiboBotQuestion[]
): QuiboAttention {
  return questions.length === 0
    ? attention
    : { ...attention, items: [...questions.map(attentionItem), ...attention.items] }
}
