import type React from 'react'
import { useRef } from 'react'
import { BotAvatar } from '@/components/bots/BotAvatar'
import { BotItemAnswerSentContext } from '@/components/bots/items/bot-item-answer-sent'
import { canBotItemPaneTakeFocus } from '@/components/bots/items/bot-item-comment-typing'
import { BotItemOfflineContext } from '@/components/bots/items/bot-item-offline-context'
import { BotItemSnoozeScope } from '@/components/bots/items/BotItemSnooze'
import { BotItemStatusNoteScope } from '@/components/bots/items/BotItemStatusNoteDialog'
import { BotItemView } from '@/components/bots/items/BotItemView'
import type { BotItemCommentBoxHandle } from '@/components/bots/items/use-bot-item-comment-box-handle'
import { ActivityItemLinkBotContext } from '@/components/native-chat/markdown/native-chat-markdown-item-links'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import { useBotHostOffline } from '@/lib/bot-host-views'
import type { Bot } from '../../../../shared/bot-types'
import type { BotItem } from '../../../../shared/bots/bot-items'
import { botQuestionTitle } from './quibo-bot-questions'

/** A bot's item in Needs you; open, it is Orca's own view of it, where it is answered. */
export function QuiboBotQuestionRow({
  bot,
  uid,
  item,
  open,
  onToggle,
  rowProps
}: {
  bot: Bot
  uid: string
  /** Null when it was opened from a chat and no longer waits. */
  item: BotItem | null
  open: boolean
  onToggle: () => void
  rowProps: React.ComponentProps<'div'>
}): React.JSX.Element {
  const t = useTranslate()
  const offline = useBotHostOffline(bot.hostId)
  const commentRef = useRef<BotItemCommentBoxHandle | null>(null)
  return (
    <div data-testid="quibo-bot-question" {...rowProps}>
      <div className={`flex justify-between gap-3 ${open ? 'items-center' : 'items-start'}`}>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 text-sm font-semibold">
            <BotAvatar bot={bot} className="size-4 shrink-0 rounded-full" />
            {/* Open, the item below names itself and its question. */}
            <span className="truncate">{item && !open ? botQuestionTitle(item) : bot.name}</span>
          </div>
          {item && !open ? (
            <p className="mt-1 truncate text-xs text-muted-foreground">
              {[bot.name, item.title].join(' · ')}
            </p>
          ) : null}
        </div>
        <Button
          variant={open ? 'ghost' : 'default'}
          size="sm"
          aria-expanded={open}
          onClick={onToggle}
        >
          {open
            ? t('quibo.shell.needsYou.closeQuestion', 'Close')
            : t('quibo.shell.answer.open', 'Answer')}
        </Button>
      </div>
      {open ? (
        <div className="flex h-[min(34rem,65vh)] min-w-0 flex-col overflow-hidden [--bot-item-gutter:0px]">
          <BotItemOfflineContext value={offline}>
            <BotItemAnswerSentContext value={onToggle}>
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
        </div>
      ) : null}
    </div>
  )
}
