import type {
  Actor,
  EngineContext,
  Finding,
  Id,
  PullRequestLookup,
  Ticket
} from '../contracts'
import { SETTLED, type ObservedSession } from './check-pull-request'
import { currentPullRequest } from './current-pull-request'
import type { Seen } from './refresh-facts'
import { ticketBranch } from '../runner/orca/session-view'
import { readGithubState } from '../tickets/ticket-facts'

type Deps = {
  context: EngineContext
  pullRequests: PullRequestLookup
  engineActor: () => Actor
  observeSessions: () => Promise<Map<Id, ObservedSession[]> | null>
  checkPullRequest: (
    ticket: Ticket,
    found: NonNullable<Seen['found']>,
    sessions: ObservedSession[] | null
  ) => Promise<Finding | null>
  refreshFacts: (seen: Map<Id, Seen>) => Promise<void>
}

/**
 * Tickets whose stored pull request is still open, with the repository to ask about it.
 * Cancelled tickets are included so their stored state follows GitHub too.
 */
export function createPullRequestWatch({
  context,
  pullRequests,
  engineActor,
  observeSessions,
  checkPullRequest,
  refreshFacts
}: Deps): () => Promise<Finding[]> {
  async function watched(): Promise<{ ticket: Ticket; repo: string; prNumber: number }[]> {
    const projects = await context.members.projects(engineActor())
    const list: { ticket: Ticket; repo: string; prNumber: number }[] = []
    for (const ticket of await context.tickets.list(engineActor())) {
      if (ticket.status === 'done') {
        continue
      }
      const repo = projects.find((project) => project.id === ticket.projectId)?.repo
      const state = repo ? await readGithubState(context.db, ticket.id) : null
      if (repo && state?.prNumber && (state.prState === 'open' || state.prState === 'draft')) {
        list.push({ ticket, repo, prNumber: state.prNumber })
      }
    }
    return list
  }

  /**
   * Looks at GitHub for tickets whose pull request is open, far more often than a full pass, so a
   * pull request closed or merged outside the engine is noticed within seconds, not minutes.
   * Only a pull request that is no longer open leads to the full check and a facts refresh.
   */
  return async function watchPullRequests(): Promise<Finding[]> {
    const findings: Finding[] = []
    const ended = new Map<Id, Seen>()
    let sessions: Map<Id, ObservedSession[]> | null | undefined
    for (const { ticket: listed, repo, prNumber } of await watched()) {
      try {
        const askedAt = context.clock.now()
        const found = await pullRequests.find(repo, ticketBranch(listed))
        if (!found) {
          continue
        }
        const stored = found.find((entry) => entry.number === prNumber)
        const current = currentPullRequest(found)
        const stillOpen = stored
          ? stored.state === 'open'
          : current?.state === 'open' && current.number >= prNumber
        if (stillOpen) {
          continue
        }
        const ticket = await context.tickets.get(engineActor(), listed.id)
        ended.set(ticket.id, { found, askedAt })
        if (SETTLED.has(ticket.status)) {
          continue
        }
        sessions ??= await observeSessions()
        const own = sessions ? (sessions.get(ticket.id) ?? []) : null
        const finding = await checkPullRequest(ticket, found, own)
        if (finding) {
          findings.push(finding)
        }
      } catch (error) {
        console.error(`Reconciler could not watch the pull request of ticket ${listed.id}`, error)
      }
    }
    if (ended.size > 0) {
      // Make the stored facts due now, so the dispatcher sees the closed or merged state at once.
      await context.db.query(
        'UPDATE ticket_facts SET checked_at = NULL WHERE ticket_id = ANY($1::text[])',
        [[...ended.keys()]]
      )
      await refreshFacts(ended)
    }
    return findings
  }
}
