import { parseQuiboPullRequestUrl } from '../../../../shared/quibo/ticket-changes'
import type { TicketChangesQuestion } from '../quibo-tickets/use-ticket-changes'
import type { QuiboRowPullRequest } from './quibo-row-pull-requests'

/** The ticket's own change first, then each of its other pull requests on GitHub. */
export function changesToPick(
  question: TicketChangesQuestion,
  pulls: readonly Pick<QuiboRowPullRequest, 'url'>[]
): TicketChangesQuestion[] {
  if (!parseQuiboPullRequestUrl(question.prUrl)) {
    return [question]
  }
  const others = new Set(
    pulls.flatMap(({ url }) =>
      url && url !== question.prUrl && parseQuiboPullRequestUrl(url) ? [url] : []
    )
  )
  return [
    question,
    ...[...others].map((prUrl) => ({
      ...question,
      // The workspace holds the first one's branch, and each keeps diagrams of its own.
      workspaceId: null,
      ticketId: `${question.ticketId} ${prUrl}`,
      prUrl
    }))
  ]
}
