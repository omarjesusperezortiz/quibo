import { z } from 'zod'
import {
  EngineError,
  type Actor,
  type EngineContext,
  type Finding,
  type Id,
  type PullRequestLookup,
  type Reconciler,
  type SessionInspection,
  type SessionState,
  type Ticket,
  type TicketEvent,
  type TicketStatus,
  type UnclearCaseHook
} from '../contracts'
import { SETTLED, createPullRequestCheck, type ObservedSession } from './check-pull-request'
import { currentPullRequest } from './current-pull-request'
import { freeWorktrees } from './free-worktrees'
import { configuredPullRequests } from './github'
import { createFactsRefresh, type Seen } from './refresh-facts'
import { ticketBranch } from '../runner/orca/session-view'
import { readGithubState } from '../tickets/ticket-facts'

const reconcilerSchema = z.strictObject({
  intervalMs: z.number().int().positive().default(300_000),
  stuckMinutes: z.number().positive().default(30),
  offlineMinutes: z.number().positive().default(10),
  pullRequestWatchMs: z.number().int().positive().default(20_000)
})

export type ReconcilerHooks = {
  pullRequests?: PullRequestLookup
  onUnclearCase?: UnclearCaseHook['onUnclearCase']
}

const UNKNOWN: SessionInspection = { workspace: 'unknown', lastProgressAt: null }

/**
 * Never starts or requeues anything: requeueing stays with recovery, so this pass cannot cause a
 * second agent. It stops only the finished sessions of done tickets, to free their worktrees.
 */
export function createReconciler(
  context: EngineContext,
  hooks: ReconcilerHooks = {}
): Reconciler & { start: () => void; stop: () => Promise<void> } {
  const options = reconcilerSchema.parse(context.config.options.reconciler ?? {})
  const pullRequests = hooks.pullRequests ?? configuredPullRequests(context)

  const engineActor = (): Actor => ({
    kind: 'engine',
    memberId: null,
    machineId:
      z.object({ machineId: z.string() }).safeParse(context.config.options.dispatcher).data
        ?.machineId ?? null,
    role: 'owner'
  })

  const olderThan = (timestamp: string | null, minutes: number): boolean =>
    !timestamp || context.clock.now().getTime() - Date.parse(timestamp) >= minutes * 60_000

  /** Null when the runner cannot list its sessions, which proves nothing about any of them. */
  async function observeSessions(): Promise<Map<Id, ObservedSession[]> | null> {
    try {
      const observed = await Promise.all(
        (await context.runner.sessions()).map(async (session) => ({
          session,
          state: await context.runner.state(session).catch((): SessionState => 'cannot-tell'),
          inspection: (await context.runner.inspect?.(session).catch(() => UNKNOWN)) ?? UNKNOWN
        }))
      )
      const byTicket = new Map<Id, ObservedSession[]>()
      for (const entry of observed) {
        const { ticketId } = entry.session
        byTicket.set(ticketId, [...(byTicket.get(ticketId) ?? []), entry])
      }
      return byTicket
    } catch (error) {
      console.error('Reconciler could not list runner sessions', error)
      return null
    }
  }

  /** Acts once per key, so a ticket Omar reopens is not blocked again for the same thing. */
  async function report(
    history: TicketEvent[],
    finding: Finding,
    change?: { ticket: Ticket; status: TicketStatus }
  ): Promise<Finding | null> {
    const handled = history.some(
      (event) => event.type.startsWith('reconciler.') && event.data.key === finding.key
    )
    if (handled) {
      return null
    }
    // A ticket already waiting on Omar keeps the reason it has.
    if (change && change.ticket.status !== change.status) {
      try {
        await context.tickets.update(engineActor(), change.ticket.id, change.ticket.version, {
          status: change.status,
          reason: finding.detail
        })
      } catch (error) {
        if (error instanceof EngineError && error.code === 'stale-version') {
          return null
        }
        throw error
      }
    }
    await context.db.transaction((tx) =>
      context.events.append(tx, {
        ticketId: finding.ticketId,
        author: engineActor(),
        type: `reconciler.${finding.action}`,
        data: { kind: finding.kind, key: finding.key, detail: finding.detail }
      })
    )
    if (finding.action === 'unclear') {
      try {
        await hooks.onUnclearCase?.(finding)
      } catch (error) {
        console.error('Unclear-case hook failed', error)
      }
    }
    return finding
  }

  const unclear = (
    history: TicketEvent[],
    ticket: Ticket,
    finding: Omit<Finding, 'ticketId' | 'action'>
  ) =>
    report(
      history,
      { ...finding, ticketId: ticket.id, action: 'unclear' },
      { ticket, status: 'needs-owner' }
    )

  const checkPullRequest = createPullRequestCheck({
    context,
    engineActor,
    report,
    unclear
  })

  const refreshFacts = createFactsRefresh(context, pullRequests, engineActor, options.intervalMs)

  async function checkSessions(
    ticket: Ticket,
    history: TicketEvent[],
    sessions: ObservedSession[]
  ): Promise<Finding | null> {
    const onDisk = sessions.filter((entry) => entry.inspection.workspace !== 'none')
    if (onDisk.length > 0 && onDisk.every((entry) => entry.inspection.workspace === 'missing')) {
      const { id, workspacePath } = onDisk[0].session
      return unclear(history, ticket, {
        kind: 'worktree-missing',
        key: `worktree-missing:${workspacePath ?? id}`,
        detail: `the ticket worktree is missing${workspacePath ? `: ${workspacePath}` : ''}`,
        sessionId: id
      })
    }
    if (ticket.status !== 'running') {
      return null
    }
    // The newest progress wins: an idle earlier step must not read as a stuck ticket.
    const [latest] = sessions
      .filter((entry) => entry.state === 'live' && entry.inspection.lastProgressAt)
      .sort(
        (a, b) =>
          Date.parse(b.inspection.lastProgressAt!) - Date.parse(a.inspection.lastProgressAt!)
      )
    const since = latest?.inspection.lastProgressAt
    if (!since || !olderThan(since, options.stuckMinutes)) {
      return null
    }
    return unclear(history, ticket, {
      kind: 'agent-stuck',
      key: `stuck:${latest.session.id}:${since}`,
      detail: `the agent is running but has made no progress since ${since}`,
      sessionId: latest.session.id
    })
  }

  /** A live lease proves its holder is renewing it, so only an expired one can be orphaned. */
  async function releaseOfflineLeases(): Promise<Finding[]> {
    const expired = await context.claims.expired()
    if (expired.length === 0) {
      return []
    }
    const machines = await context.machines.list(engineActor())
    const findings: Finding[] = []
    for (const claim of expired) {
      const machine = machines.find((entry) => entry.id === claim.machineId)
      if (!machine || !olderThan(machine.lastSeenAt, options.offlineMinutes)) {
        continue
      }
      try {
        await context.claims.release(engineActor(), claim)
      } catch (error) {
        // Recovery sweeps far more often and may have released it first.
        if (error instanceof EngineError && error.code === 'claim-lost') {
          continue
        }
        throw error
      }
      const finding = await report(await context.tickets.history(engineActor(), claim.ticketId), {
        ticketId: claim.ticketId,
        kind: 'lease-offline',
        action: 'fixed',
        key: `lease-offline:${claim.leaseId}`,
        detail: `released the expired lease of offline machine ${machine.name}`,
        sessionId: null
      })
      if (finding) {
        findings.push(finding)
      }
    }
    return findings
  }

  async function pass(): Promise<Finding[]> {
    const findings = await releaseOfflineLeases()
    const all = await context.tickets.list(engineActor())
    const tickets = all.filter((ticket) => !SETTLED.has(ticket.status))
    const projects = await context.members.projects(engineActor())
    const sessions = await observeSessions()
    const seen = new Map<Id, Seen>()
    for (const listed of tickets) {
      try {
        // Re-read: an earlier ticket's lookup may have taken a while.
        const ticket = await context.tickets.get(engineActor(), listed.id)
        if (SETTLED.has(ticket.status)) {
          continue
        }
        const history = await context.tickets.history(engineActor(), ticket.id)
        const own = sessions ? (sessions.get(ticket.id) ?? []) : null
        const repo = projects.find((project) => project.id === ticket.projectId)?.repo
        // A ticket that never ran has no branch of its own to ask GitHub about.
        const ran = history.some((event) => event.type === 'claim.claimed')
        const askedAt = context.clock.now()
        const found = repo && ran ? await pullRequests.find(repo, ticketBranch(ticket)) : null
        if (repo && ran) {
          seen.set(ticket.id, { found, askedAt })
        }
        const finding =
          (found ? await checkPullRequest(ticket, found, own) : null) ??
          (own?.length ? await checkSessions(ticket, history, own) : null)
        if (finding) {
          findings.push(finding)
        }
      } catch (error) {
        console.error(`Reconciler could not check ticket ${listed.id}`, error)
      }
    }
    const done = all.filter((ticket) => ticket.status === 'done')
    findings.push(...(await freeWorktrees(context, engineActor(), report, done, sessions)))
    try {
      await refreshFacts(seen)
    } catch (error) {
      console.error('Reconciler could not refresh pull request facts', error)
    }
    return findings
  }

  /**
   * Tickets whose stored pull request is still open, with the repository to ask about it.
   * Cancelled tickets are included so their stored state follows GitHub too.
   */
  async function watchedPullRequests(): Promise<{ ticket: Ticket; repo: string; prNumber: number }[]> {
    const projects = await context.members.projects(engineActor())
    const watched: { ticket: Ticket; repo: string; prNumber: number }[] = []
    for (const ticket of await context.tickets.list(engineActor())) {
      if (ticket.status === 'done') {
        continue
      }
      const repo = projects.find((project) => project.id === ticket.projectId)?.repo
      const state = repo ? await readGithubState(context.db, ticket.id) : null
      if (repo && state?.prNumber && (state.prState === 'open' || state.prState === 'draft')) {
        watched.push({ ticket, repo, prNumber: state.prNumber })
      }
    }
    return watched
  }

  /**
   * Looks at GitHub for tickets whose pull request is open, far more often than a full pass, so a
   * pull request closed or merged outside the engine is noticed within seconds, not minutes.
   * Only a pull request that is no longer open leads to the full check and a facts refresh.
   */
  async function watchPullRequests(): Promise<Finding[]> {
    const findings: Finding[] = []
    const ended = new Map<Id, Seen>()
    let sessions: Map<Id, ObservedSession[]> | null | undefined
    for (const { ticket: listed, repo, prNumber } of await watchedPullRequests()) {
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
        const finding = await checkPullRequest(ticket, found, sessions ? (sessions.get(ticket.id) ?? []) : null)
        if (finding) {
          findings.push(finding)
        }
      } catch (error) {
        console.error('Reconciler could not watch the pull request of ticket ' + listed.id, error)
      }
    }
    if (ended.size > 0) {
      // Make the stored facts due now, so the dispatcher sees the closed or merged state at once.
      await context.db.query('UPDATE ticket_facts SET checked_at = NULL WHERE ticket_id = ANY($1::text[])', [
        [...ended.keys()]
      ])
      await refreshFacts(ended)
    }
    return findings
  }

  // One pass at a time: two would act twice on the same finding.
  let queue: Promise<unknown> = Promise.resolve()
  let timer: NodeJS.Timeout | undefined
  let watchTimer: NodeJS.Timeout | undefined
  let stopped = false

  function enqueue(): Promise<Finding[]> {
    const next = queue.then(() => (stopped ? [] : pass()))
    queue = next.catch(() => {})
    return next
  }

  function enqueueWatch(): Promise<Finding[]> {
    const next = queue.then(() => (stopped ? [] : watchPullRequests()))
    queue = next.catch(() => {})
    return next
  }

  return {
    async run(actor) {
      if (actor.kind !== 'engine' && actor.role !== 'owner' && actor.role !== 'admin') {
        throw new EngineError('forbidden', 'only an owner or admin can run the reconciler')
      }
      return enqueue()
    },
    start() {
      stopped = false
      timer = setInterval(
        () => void enqueue().catch((error) => console.error('Reconciler pass failed', error)),
        options.intervalMs
      )
      timer.unref()
      watchTimer = setInterval(
        () =>
          void enqueueWatch().catch((error) =>
            console.error('Reconciler pull request watch failed', error)
          ),
        options.pullRequestWatchMs
      )
      watchTimer.unref()
    },
    async stop() {
      stopped = true
      clearInterval(timer)
      clearInterval(watchTimer)
      await queue
    }
  }
}
