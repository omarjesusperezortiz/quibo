import { useCallback, useMemo, useState } from 'react'
import type { BotItemsNeedingYou } from '@/components/activity/inbox/ActivityInboxBotRows'
import { botRefKey } from '@/lib/bot-hosts'
import type { Bot } from '../../../../shared/bot-types'
import { botQuestionKey, type QuiboBotQuestions } from './quibo-bot-questions'
import { useQuiboStandingBots, type QuiboBotScope } from './use-quibo-standing-bots'

type OnItems = (key: string, value: BotItemsNeedingYou | undefined) => void

const nothingOpened = (): void => {}

/** What the selected organisation's bots ask; `QuiboBotQuestionReaders` fills it. */
export function useQuiboBotQuestions(scope: QuiboBotScope): QuiboBotQuestions & {
  bots: readonly Bot[]
  allBots: readonly Bot[]
  onItems: OnItems
} {
  const { bots: standing, all, pending, unreadNames } = useQuiboStandingBots(scope, nothingOpened)
  const [lists, setLists] = useState<ReadonlyMap<string, BotItemsNeedingYou['items']>>(new Map())
  const onItems = useCallback<OnItems>((key, value) => {
    setLists((previous) => {
      if (value ? previous.get(key) === value.items && previous.has(key) : !previous.has(key)) {
        return previous
      }
      const next = new Map(previous)
      if (value) {
        next.set(key, value.items)
      } else {
        next.delete(key)
      }
      return next
    })
  }, [])
  const bots = useMemo(() => standing.map(({ bot }) => bot), [standing])
  const allBots = useMemo(() => all.map(({ bot }) => bot), [all])
  const questions = useMemo(
    () =>
      bots
        .flatMap((bot) =>
          (lists.get(botRefKey(bot)) ?? []).map((item) => ({
            key: botQuestionKey(bot, item.uid),
            bot,
            item
          }))
        )
        .sort((a, b) => b.item.lastActivityAt - a.item.lastActivityAt),
    [bots, lists]
  )
  return {
    questions,
    loading: pending || bots.some((bot) => !lists.get(botRefKey(bot))),
    unread: unreadNames.length > 0,
    bots,
    allBots,
    onItems
  }
}
