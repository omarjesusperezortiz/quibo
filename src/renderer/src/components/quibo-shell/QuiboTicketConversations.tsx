import type React from 'react'
import { Bot, Cloud } from 'lucide-react'
import { useTranslate } from '@/i18n/use-translate'
import { missingSessionsText, type QuiboRecordedSessions } from './use-quibo-agent-sessions'
import type { QuiboConversation } from './quibo-conversations'
import { QuiboConversationLastLine, QuiboConversationState } from './QuiboConversationParts'
import { TimeAgo } from './QuiboHealthTables'
import { formatComputerName } from './QuiboTopBar'

function ConversationCard({
  conversation,
  onOpen
}: {
  conversation: QuiboConversation
  onOpen: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const { agent, step, place, computerName, cloud, record } = conversation
  const at = record?.endedAt ?? cloud?.session.recordedAt
  const Icon = place === 'cloud' ? Cloud : Bot
  return (
    <button
      type="button"
      data-testid="quibo-conversation"
      className="flex w-full flex-col gap-1 rounded-lg border border-border bg-card px-3 py-2.5 text-left outline-none hover:border-foreground/25 focus-visible:ring-2 focus-visible:ring-ring"
      onClick={onOpen}
    >
      <span className="flex w-full min-w-0 items-center gap-2 text-[13px]">
        <span className="min-w-0 truncate font-medium">{agent}</span>
        {step ? <span className="min-w-0 truncate text-muted-foreground">{step}</span> : null}
        <span className="ml-auto shrink-0">
          <QuiboConversationState conversation={conversation} />
        </span>
      </span>
      <QuiboConversationLastLine conversation={conversation} className="line-clamp-2" />
      <span className="flex min-w-0 items-center gap-1 text-2xs text-muted-foreground">
        <Icon aria-hidden className="size-3 shrink-0" />
        <span className="truncate">
          {cloud
            ? t('quibo.shell.sessions.claudeCloud', 'Claude cloud')
            : formatComputerName(computerName)}
        </span>
        {at ? (
          <>
            <span aria-hidden>·</span>
            <TimeAgo at={at} />
          </>
        ) : null}
      </span>
    </button>
  )
}

/** Every agent's session on the ticket, the ones at work first. */
export function QuiboTicketConversations({
  conversations,
  loading,
  missing,
  onOpen
}: {
  conversations: readonly QuiboConversation[]
  loading: boolean
  /** Why the finished sessions are not here. */
  missing: QuiboRecordedSessions['missing']
  onOpen: (key: string) => void
}): React.JSX.Element {
  const t = useTranslate()
  return (
    <div className="flex flex-col gap-2 px-4 py-3">
      {conversations.map((conversation) => (
        <ConversationCard
          key={conversation.key}
          conversation={conversation}
          onOpen={() => onOpen(conversation.key)}
        />
      ))}
      {conversations.length > 0 && !missing ? null : (
        <p className="text-xs text-muted-foreground">
          {missing
            ? missingSessionsText(missing, t)
            : loading
              ? t('quibo.shell.sessions.reading', 'Reading sessions…')
              : t(
                  'quibo.shell.sessions.noneOnTicket',
                  'Quibo has no record of an agent on this ticket.'
                )}
        </p>
      )}
    </div>
  )
}
