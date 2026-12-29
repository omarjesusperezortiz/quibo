import type React from 'react'
import { Bot, Cloud } from 'lucide-react'
import { useTranslate } from '@/i18n/use-translate'
import type { QuiboConversation } from './quibo-conversations'
import { QuiboConversationLastLine, QuiboConversationState } from './QuiboConversationParts'

/** One session in a list; a click opens its conversation. */
export function QuiboSessionRow({
  conversation,
  onOpen
}: {
  conversation: QuiboConversation
  onOpen: (key: string) => void
}): React.JSX.Element {
  const t = useTranslate()
  const { key, ticket, agent, step, place, ownerUnknown } = conversation
  const Icon = place === 'cloud' ? Cloud : Bot
  const about = step ?? ticket?.title
  return (
    <li
      data-testid="quibo-session"
      data-ticket={ticket?.id}
      className="border-border not-first:border-t"
    >
      <button
        type="button"
        className="flex w-full items-center gap-3 rounded-md px-1.5 py-2.5 text-left outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring"
        onClick={() => onOpen(key)}
      >
        <Icon aria-hidden className="size-4 shrink-0 text-muted-foreground" />
        <span className="min-w-0 flex-1">
          <span className="flex min-w-0 items-baseline gap-1.5 text-[13px]">
            <span className="max-w-1/2 shrink-0 truncate font-medium">{agent}</span>
            {ticket ? (
              <span className="truncate text-muted-foreground" title={ticket.title ?? undefined}>
                {about ? `${ticket.id} · ${about}` : ticket.id}
              </span>
            ) : null}
            {ownerUnknown ? (
              <span className="shrink-0 text-xs text-muted-foreground">
                {t('quibo.shell.agents.ownerUnknown', 'Not matched to an organisation')}
              </span>
            ) : null}
          </span>
          <QuiboConversationLastLine
            conversation={conversation}
            className="mt-0.5 truncate text-muted-foreground"
          />
        </span>
        <QuiboConversationState conversation={conversation} />
      </button>
    </li>
  )
}
