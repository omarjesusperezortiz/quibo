import { openBotItem } from '@/components/bots/items/bot-item-open'
import type { ComponentFixture } from '../../component-fixtures/component-fixture'
import { fixtureCos } from '../../component-fixtures/fixture-bot-panel'
import { makeTestBotItem } from '../../../../shared/bots/bot-item.test-fixture'
import type { BotItem, BotItemEvent } from '../../../../shared/bots/bot-items'
import { publishBots } from '@/lib/bot-catalog-snapshot'
import { getDefaultSettings } from '../../../../shared/orca-profiles/constants'
import {
  HEALTH,
  ORG,
  agentSnapshot,
  settled,
  shell,
  stubShell,
  waitFor
} from './quibo-shell.test-fixture'

const NOW = Date.now()
const QUESTION = 'Shall I build a first version that reads the terminal folder?'
const bot = { ...fixtureCos, name: 'Leads' }
const waiting = makeTestBotItem(12, {
  title: 'Mirror the pipelines in Quibo',
  status: 'needs_you',
  owner: { botId: bot.id, name: bot.name },
  lastActivityAt: NOW - 60_000,
  waitingAsk: 'e2',
  question: { eventId: 'e2', text: QUESTION, gist: QUESTION }
})
const planned = makeTestBotItem(13, {
  title: 'Tidy the old branches',
  status: 'planned',
  owner: { botId: bot.id, name: bot.name }
})
const events: BotItemEvent[] = [
  {
    id: 'e2',
    kind: 'commented',
    actor: { kind: 'bot', botId: bot.id, chatId: 'chat-1' },
    data: {
      text: QUESTION,
      ask: {
        context: 'It only reads. Nothing has started.',
        questions: [
          { prompt: QUESTION, options: [{ label: 'Yes, build it' }, { label: 'Not now' }] }
        ]
      }
    },
    at: NOW - 60_000
  }
]

function questionsShell(interact: ComponentFixture['interact'], width = 1100): ComponentFixture {
  return {
    ...shell(async () => [ORG], interact, width, { settings: getDefaultSettings('/home/fixture') }),
    setup: () => {
      const shown = (item: BotItem) => ({ item, events: item === waiting ? events : [] })
      stubShell(async () => [ORG], { ...agentSnapshot(ORG, []), unread: [] }, HEALTH, {
        'bots.list': { bots: [bot] },
        'bots.items.owner.list': { items: [waiting, planned], counts: {}, seenEventId: 'e0' },
        'bots.items.owner.show': ({ item }: { item: string }) =>
          shown(item === planned.uid ? planned : waiting)
      })()
      publishBots([bot])
    }
  }
}

const ready = async (): Promise<void> => {
  await settled()
  await waitFor('[data-testid="quibo-sidebar-needs-you"]')
}

export const questionOnHome = questionsShell(ready)
export const questionListed = questionsShell(async () => {
  await ready()
  ;(await waitFor('[data-testid="quibo-nav-needs-you"]')).click()
  await waitFor('[data-testid="quibo-bot-question"]')
})
/** What a click on the item in the bot's chat does. */
export const questionOpenedFromChat = questionsShell(async () => {
  await ready()
  openBotItem(bot, waiting.uid)
  await waitFor(
    '[data-testid="quibo-bot-question"] textarea, [data-testid="quibo-bot-question"] [contenteditable]'
  )
})
export const plannedOpenedFromChat = questionsShell(async () => {
  await ready()
  openBotItem(bot, planned.uid)
  await waitFor('[data-testid="quibo-bot-question"] [aria-expanded="true"]')
}, 760)
