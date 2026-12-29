import type React from 'react'
import { useState } from 'react'
import { useTranslate } from '@/i18n/use-translate'
import type { QuiboTicketComments } from '../../../../shared/quibo/ticket-comments'
import { environmentOf, ticketConversations } from './quibo-conversations'
import { QuiboConversationPage } from './QuiboConversationPage'
import type { QuiboSessionActions } from './QuiboSessions'
import { QuiboTicketConversations } from './QuiboTicketConversations'
import { QuiboTicketMessages } from './QuiboTicketMessages'
import { useQuiboAgentSessions } from './use-quibo-agent-sessions'
import type { QuiboDrawerTicket } from './use-quibo-drawer-ticket'

/** Every agent's session on the open ticket, or the one that was opened. */
export function useQuiboTicketConversations(
  detail: QuiboDrawerTicket,
  messages: QuiboTicketComments | null,
  actions: QuiboSessionActions
): { count: number; content: React.ReactNode } {
  const t = useTranslate()
  const [openedKey, setOpenedKey] = useState<string | null>(null)
  const { ticket, claim } = detail
  const recorded = useQuiboAgentSessions(
    ticket?.source?.orgName ?? null,
    [environmentOf(ticket?.source?.target)],
    ticket?.id ?? null,
    `${claim?.claimedAt ?? ''} ${ticket?.status ?? ''}`
  )
  const conversations = ticketConversations(detail, recorded?.sessions ?? [], t)
  const opened = conversations.find(({ key }) => key === openedKey)
  return {
    count: conversations.length,
    content: opened ? (
      <div className="px-4 py-3">
        <QuiboConversationPage
          key={opened.key}
          conversation={opened}
          backLabel={t('quibo.shell.sessions.allOfTicket', 'All conversations of this ticket')}
          onBack={() => setOpenedKey(null)}
          {...actions}
        />
      </div>
    ) : (
      <>
        <QuiboTicketConversations
          conversations={conversations}
          loading={recorded === null}
          needsUpdate={recorded?.needsUpdate === true}
          onOpen={setOpenedKey}
        />
        <QuiboTicketMessages messages={messages} all />
      </>
    )
  }
}
