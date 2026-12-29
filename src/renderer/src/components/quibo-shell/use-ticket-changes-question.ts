import { useMemo } from 'react'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { engineTicketSlug } from '../../../../packages/quibo/src/workers/worker-list'
import {
  getWorktreeExecutionHostId,
  parseExecutionHostId
} from '../../../../shared/execution-host/execution-host'
import type { TicketChangesQuestion } from '../quibo-tickets/use-ticket-changes'
import { checkedHttpsUrl } from './quibo-https-url'
import { workspacesByTicketSlug } from './quibo-pipeline-rows'
import type { QuiboSourcedTicket } from './quibo-work-items'
import { useQuiboPipelineReviews, type QuiboTicketWorkspace } from './use-quibo-pipeline-reviews'

function useTicketWorkspace(ticket: QuiboSourcedTicket | null): QuiboTicketWorkspace | null {
  const repos = useAppStoreKey('repos')
  const worktreesByRepo = useAppStoreKey('worktreesByRepo')
  const slug = ticket && engineTicketSlug(ticket)
  return useMemo(() => {
    const open = (repos ?? []).flatMap((repo) =>
      (worktreesByRepo?.[repo.id] ?? [])
        .filter((worktree) => !worktree.isArchived)
        .map((worktree) => ({ ...worktree, repo, worktree }))
    )
    return (slug && workspacesByTicketSlug(open).get(slug)) || null
  }, [repos, worktreesByRepo, slug])
}

/** Which computer can compare the ticket's change, and what it compares. */
export function useTicketChangesQuestion(
  ticket: QuiboSourcedTicket | null,
  /** Used when the ticket's open workspace knows no pull request. */
  prUrl: string | null
): TicketChangesQuestion | null {
  const workspace = useTicketWorkspace(ticket)
  const reviews = useQuiboPipelineReviews(
    useMemo(() => (workspace ? [workspace] : []), [workspace])
  )
  const source = ticket?.source
  // The computer with the workspace can compare it; without one, the computer the ticket came from.
  const host =
    workspace &&
    parseExecutionHostId(getWorktreeExecutionHostId(workspace.worktree, workspace.repo))
  const environmentId = workspace
    ? host?.kind === 'runtime'
      ? host.environmentId
      : null
    : source?.target.kind === 'environment'
      ? source.target.environmentId
      : null
  const review = workspace && reviews.get(workspace.worktree.id)
  return ticket && source
    ? {
        environmentId,
        orgName: source.orgName,
        ticketId: ticket.id,
        title: ticket.title,
        workspaceId: workspace?.worktree.id ?? null,
        prUrl: checkedHttpsUrl(review?.url) ?? prUrl
      }
    : null
}
