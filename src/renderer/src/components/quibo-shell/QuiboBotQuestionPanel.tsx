import type React from 'react'
import { useRef } from 'react'
import { BotItemAnswerSentContext } from '@/components/bots/items/bot-item-answer-sent'
import { canBotItemPaneTakeFocus } from '@/components/bots/items/bot-item-comment-typing'
import { BotItemOfflineContext } from '@/components/bots/items/bot-item-offline-context'
import { BotItemSnoozeScope } from '@/components/bots/items/BotItemSnooze'
import { BotItemStatusNoteScope } from '@/components/bots/items/BotItemStatusNoteDialog'
import { BotItemView } from '@/components/bots/items/BotItemView'
import type { BotItemCommentBoxHandle } from '@/components/bots/items/use-bot-item-comment-box-handle'
import { ActivityItemLinkBotContext } from '@/components/native-chat/markdown/native-chat-markdown-item-links'
import { useBotHostOffline } from '@/lib/bot-host-views'
import type { Bot } from '../../../../shared/bot-types'
import type { BotItem } from '../../../../shared/bots/bot-items'

/** Orca's own view of the item, where it is answered. Loaded on open: it brings the chat composer. */
export default function QuiboBotQuestionPanel({
  bot,
  uid,
  item,
  onAnswered
}: {
  bot: Bot
  uid: string
  item: BotItem | null
  onAnswered: () => void
}): React.JSX.Element {
  const offline = useBotHostOffline(bot.hostId)
  const commentRef = useRef<BotItemCommentBoxHandle | null>(null)
  return (
    <BotItemOfflineContext value={offline}>
      <BotItemAnswerSentContext value={onAnswered}>
        <ActivityItemLinkBotContext value={bot}>
          <BotItemStatusNoteScope>
            <BotItemSnoozeScope>
              <BotItemView
                key={uid}
                bot={bot}
                uid={uid}
                listed={item ?? undefined}
                takeFocus={canBotItemPaneTakeFocus}
                commentRef={commentRef}
              />
            </BotItemSnoozeScope>
          </BotItemStatusNoteScope>
        </ActivityItemLinkBotContext>
      </BotItemAnswerSentContext>
    </BotItemOfflineContext>
  )
}
