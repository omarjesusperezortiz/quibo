import type React from 'react'
import { ActivityInboxBotItemsReader } from '@/components/activity/inbox/ActivityInboxBotRows'
import { useBotItemOpenRequest } from '@/components/bots/items/bot-item-open'
import { botRefKey } from '@/lib/bot-hosts'
import { useLatestHandler } from '@/lib/use-latest-handler'
import type { Bot } from '../../../../shared/bot-types'
import type { useQuiboBotQuestions } from './use-quibo-bot-questions'

/** Orca opens an item in its right sidebar, which Quibo does not have: Needs you shows it instead. */
function OpenRequest({ bot, onOpen }: { bot: Bot; onOpen: (bot: Bot, uid: string) => void }): null {
  useBotItemOpenRequest(
    bot,
    useLatestHandler((uid: string) => onOpen(bot, uid))
  )
  return null
}

/** Reads each bot's questions, and takes the clicks on an item in any bot's chat. */
export function QuiboBotQuestionReaders({
  from: { bots, allBots, onItems },
  onOpen
}: {
  from: Pick<ReturnType<typeof useQuiboBotQuestions>, 'bots' | 'allBots' | 'onItems'>
  onOpen: (bot: Bot, uid: string) => void
}): React.JSX.Element {
  return (
    <>
      {bots.map((bot) => (
        <ActivityInboxBotItemsReader
          key={botRefKey(bot)}
          bot={bot}
          onItems={onItems}
          offerRetry={false}
          rereadHeld={false}
        />
      ))}
      {allBots.map((bot) => (
        <OpenRequest key={botRefKey(bot)} bot={bot} onOpen={onOpen} />
      ))}
    </>
  )
}
