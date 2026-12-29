import type React from 'react'
import { TicketChangesView } from '../quibo-tickets/TicketChangesView'
import { useTicketChanges, type TicketChangesQuestion } from '../quibo-tickets/use-ticket-changes'

function Changes({
  question,
  onOpenUrl
}: {
  question: TicketChangesQuestion
  onOpenUrl: (url: string) => void
}): React.JSX.Element {
  return (
    <TicketChangesView
      state={useTicketChanges(question)}
      prUrl={question.prUrl}
      onOpenUrl={onOpenUrl}
    />
  )
}

/** The ticket's diff and diagrams, read while shown. */
export function QuiboTicketChanges({
  question,
  onOpenUrl
}: {
  question: TicketChangesQuestion
  onOpenUrl: (url: string) => void
}): React.JSX.Element {
  return (
    <Changes
      key={JSON.stringify([question.environmentId, question.workspaceId, question.prUrl])}
      question={question}
      onOpenUrl={onOpenUrl}
    />
  )
}
