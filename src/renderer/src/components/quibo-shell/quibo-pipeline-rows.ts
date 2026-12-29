import { engineTicketSlug } from '../../../../packages/quibo/src/workers/worker-list'
import type { QuiboCloudSession } from '../../../../shared/quibo/cloud-session'
import type {
  QuiboEngineTicket,
  QuiboOrgSnapshot
} from '../../../../shared/quibo/control-room-types'
import { claimWaits } from '../../../../shared/quibo/waiting-agents'
import type { Worktree } from '../../../../shared/worktree/types'
import { checkedHttpsUrl } from './quibo-https-url'
import { withLinkedRows } from './quibo-pipeline-linked'
import {
  claimPlace,
  CLOUD_PR_STATE,
  cloudFacts,
  engineFacts,
  passedChecks,
  pipelineGaps,
  reviewFacts,
  type QuiboPipelineGaps,
  type QuiboPipelineReview
} from './quibo-pipeline-facts'
import { COLUMNS, pipelineEntry, type PipelineEntry } from './quibo-pipeline-plugin'
import { sessionTicketSlug } from './quibo-session-ticket'
import { pipelineGroup, type PipelineGroup } from './quibo-pipeline-status'
import { pipelineSection, type PipelineSection } from './quibo-pipeline-track'
import { encodedPath, specLink, ticketSourceUrl, ticketSpec } from './quibo-ticket-links'
import { waitReason, waitsForLaunch } from './quibo-held-ticket'
import {
  externalWork,
  ticketName,
  withExternalFacts,
  type QuiboExternalWork
} from './quibo-external-ticket'
import { engineStatusCategory } from './quibo-task-items'
import { holderOf, stateOfCategory, type TicketKind } from './quibo-ticket-visibility'
import type { QuiboMachineOverview } from './quibo-shell-types'
import type {
  QuiboCloudSessionsByComputer,
  QuiboTicketCloudSession
} from './use-quibo-cloud-sessions'
import type { QuiboSourcedTicket } from './quibo-work-items'

export type QuiboPipelineWorkspace = Pick<
  Worktree,
  'id' | 'path' | 'branch' | 'lastActivityAt' | 'linkedWorkItem'
>

export type QuiboPipelineRow = PipelineEntry & {
  key: string
  ticketId: string
  computerName: string | null
  cancelled: boolean
  kind: TicketKind
  /** Nobody has pressed Launch yet. */
  held: boolean
  /** Who works on it instead of Quibo, and how far they are. */
  external: QuiboExternalWork | null
  /** Why a launched ticket has not started. */
  waitReason: string | null
  /** Its agent holds the ticket and waits for a person. */
  waiting: boolean
  group: PipelineGroup | null
  section: PipelineSection
  /** The step of its workflow it is at; null when the engine does not say. */
  place: QuiboEngineTicket['place'] | null
  /** The engine's own scale: 2 is high, 3 is urgent. Null when it does not say. */
  priority: number | null
  /** Made in Quibo for the organisation itself. */
  internal: boolean
  /** The ticket's workflow, such as `feature`; null when it has none. */
  workflowName: string | null
  /** What an empty cell stands for; without it the value is unknown. */
  gaps: QuiboPipelineGaps
  /** When the workspace open here last did something. */
  lastActivityAt: number | null
  /** Where the ticket's known agents ran; empty when none is known. */
  places: readonly ('local' | 'cloud')[]
  prState: 'open' | 'draft' | 'closed' | 'merged' | null
  prUrl: string | null
  checksUrl: string | null
  /** How many of its checks passed; null when nobody counted them. */
  checks: { passed: number; of: number } | null
  /** The rest of a change that spans several apps: its rows with a pull request. */
  linked: readonly QuiboPipelineRow[]
  branch: string | null
  branchUrl: string | null
  sourceUrl: string | null
  specUrl: string | null
  previewUrl: string | null
  workspaceId: string | null
  /** Its newest cloud session. */
  cloudSession: QuiboCloudSession | null
  cloudSessions: readonly QuiboTicketCloudSession[]
  createdAt: string | null
  /** The agent that holds the ticket now. */
  run: QuiboPipelineRun | null
}

export type QuiboPipelineRun = {
  role: string | null
  machineName: string
  place: 'local' | 'cloud' | null
  startedAt: string | null
}

const GITHUB_PR = /^(https:\/\/github\.com\/[\w.-]+\/[\w.-]+)\/pull\/\d+$/
/** The newest open workspace of each engine ticket, by the ticket slug in its folder or branch. */
export function workspacesByTicketSlug<T extends QuiboPipelineWorkspace>(
  workspaces: readonly T[]
): Map<string, T> {
  const bySlug = new Map<string, T>()
  for (const workspace of workspaces) {
    const slug = sessionTicketSlug(workspace)
    const current = slug && bySlug.get(slug)
    if (slug && (!current || workspace.lastActivityAt > current.lastActivityAt)) {
      bySlug.set(slug, workspace)
    }
  }
  return bySlug
}

/**
 * The cloud sessions of each ticket id, newest first. An engine card id (T-5) repeats across organisations,
 * so one that does not say its own counts only from a computer whose one organisation is this one.
 */
export function cloudSessionsByTicketId(
  sessions: QuiboCloudSessionsByComputer,
  fleet: readonly QuiboMachineOverview[],
  orgName: string
): Map<string, QuiboTicketCloudSession[]> {
  const byTicket = new Map<string, QuiboTicketCloudSession[]>()
  for (const { computer, orgs } of fleet) {
    const onlyThisOrg = orgs.length === 1 && orgs[0].name === orgName
    for (const session of sessions[computer.id] ?? []) {
      const id = session.ticket?.trim().toUpperCase()
      const ours = session.org ? session.org === orgName : onlyThisOrg || !/^T-\d+$/.test(id ?? '')
      if (id && ours) {
        byTicket.set(id, [...(byTicket.get(id) ?? []), { computer, session }])
      }
    }
  }
  for (const own of byTicket.values()) {
    own.sort((a, b) => b.session.recordedAt.localeCompare(a.session.recordedAt))
  }
  return byTicket
}

/** The id of the source card, which leads the title when the ticket came from one (`Q-447: …`). */
export function sourceCardId(title: string): string | null {
  const id = /^\s*([A-Za-z][A-Za-z0-9]*-\d+)\b/.exec(title)?.[1].toUpperCase() ?? null
  return id && !/^T-\d+$/.test(id) ? id : null
}

/** The ticket's cloud sessions, newest first. */
export function ticketCloudSessions(
  ticket: Pick<QuiboSourcedTicket, 'title' | 'cardId'>,
  byTicketId: ReadonlyMap<string, readonly QuiboTicketCloudSession[]>
): QuiboTicketCloudSession[] {
  return [...new Set([sourceCardId(ticket.title), ticket.cardId.toUpperCase()])]
    .flatMap((id) => (id && byTicketId.get(id)) || [])
    .sort((a, b) => b.session.recordedAt.localeCompare(a.session.recordedAt))
}

export type QuiboPipelineSources = {
  tickets: readonly QuiboSourcedTicket[]
  /** The snapshot that listed the ticket, which also holds its claim. */
  snapshotOf: (ticket: QuiboSourcedTicket) => QuiboOrgSnapshot | null
  workspaces: ReadonlyMap<string, QuiboPipelineWorkspace>
  reviews: ReadonlyMap<string, QuiboPipelineReview>
  cloudSessions: ReadonlyMap<string, readonly QuiboTicketCloudSession[]>
}

function buildRow(
  listed: QuiboSourcedTicket,
  { snapshotOf, workspaces, reviews, cloudSessions }: QuiboPipelineSources
): QuiboPipelineRow | null {
  const ticket = withExternalFacts(listed)
  const external = externalWork(ticket)
  const workspace = workspaces.get(engineTicketSlug(ticket)) ?? null
  const review = (workspace && reviews.get(workspace.id)) ?? null
  const ownCloud = ticketCloudSessions(ticket, cloudSessions)
  const cloudSession = ownCloud[0]?.session ?? null

  // The workspace's own review is the freshest; the engine's facts outlive the workspace.
  const facts = ticket.facts ?? null
  const engine = facts && engineFacts(facts, ticket.pullRequest?.review)
  const fromEngine = !review ? engine : null
  const fromCloud = !review && !fromEngine && cloudSession ? cloudFacts(cloudSession) : null
  const prState = review
    ? (review.state ?? null)
    : fromEngine && facts
      ? facts.prState
      : fromCloud && cloudSession
        ? CLOUD_PR_STATE[cloudSession.status]
        : null
  // A merged or closed PR's branch is often deleted, so its link may lead nowhere.
  const branchLives = prState !== 'merged' && prState !== 'closed'

  // The app's own read can leave out what the engine knows of the same pull request.
  const same = !review || review.number === facts?.prNumber ? engine : null
  const pullRequest = review ? reviewFacts(review) : (fromEngine ?? fromCloud)
  const decided = pullRequest?.review ?? same?.review ?? null
  const entry = pipelineEntry(
    ticket,
    pullRequest && {
      ...pullRequest,
      ci: pullRequest.ci ?? same?.ci ?? null,
      // GitHub keeps asking for a review after the merge; nobody waits for it.
      review: decided === 'pending' && !branchLives ? null : decided
    },
    prState
  )
  if (!entry) {
    return null
  }

  const snapshot = snapshotOf(ticket)
  const claim = snapshot?.claims.find(({ ticketId }) => ticketId === ticket.id)
  const lastRun = ticket.lastRun ?? null
  const claimed = claimPlace(snapshot, claim)
  const ran = claimed ?? claimPlace(snapshot, lastRun)
  const places = (['local', 'cloud'] as const).filter((place) =>
    place === 'local'
      ? ran === 'local' || workspace !== null
      : ran === 'cloud' || cloudSession !== null
  )

  const prUrl = checkedHttpsUrl(entry.card.pr?.href)
  const prRepoUrl = GITHUB_PR.exec(prUrl ?? '')?.[1] ?? null
  const showsCloudBranch = !review && !workspace && !fromEngine && Boolean(cloudSession?.branch)
  const branch =
    (showsCloudBranch ? cloudSession?.branch : workspace?.branch.replace(/^refs\/heads\//, '')) ||
    facts?.branch ||
    null
  // GitHub confirmed a cloud session's branch; a local one is known to be pushed only once it has a PR.
  const repoUrl =
    prRepoUrl ??
    (showsCloudBranch && cloudSession?.repo ? `https://github.com/${cloudSession.repo}` : null)
  const ciRunUrl = fromEngine ? checkedHttpsUrl(facts?.ciUrl) : null

  const gaps = pipelineGaps(
    ticket,
    { workspace: workspace !== null, cloudSession },
    pullRequest &&
      (same
        ? { ...ticket.pullRequest, rounds: facts?.reviewRounds }
        : { ...(fromCloud && cloudSession?.pullRequest) })
  )
  const run: QuiboPipelineRun | null = claim
    ? {
        role: claim.role,
        machineName: claim.machineName,
        place: claimed,
        // The app fills in its own sync time when the engine sends none.
        startedAt:
          claim.claimedAt !== snapshot?.syncedAt
            ? claim.claimedAt
            : lastRun?.machineId === claim.machineId
              ? lastRun.claimedAt
              : null
      }
    : null

  const kind: TicketKind = {
    state: stateOfCategory(engineStatusCategory(ticket)),
    holder: holderOf(ticket)
  }
  const held = waitsForLaunch(ticket)
  const place = ticket.place ?? null

  return {
    ...entry,
    card: { ...entry.card, id: ticketName(ticket) },
    external,
    // Nobody here can act on it.
    group: external ? null : pipelineGroup(ticket.status, { prState, card: entry.card, run, gaps }),
    section: pipelineSection({
      ...entry,
      kind,
      external,
      held,
      run,
      prState,
      place,
      cloudSession
    }),
    place,
    priority: ticket.priority ?? null,
    internal: ticket.internal === true,
    workflowName: ticket.workflowName,
    gaps,
    lastActivityAt: workspace?.lastActivityAt || null,
    key: ticket.key,
    ticketId: ticket.id,
    computerName: ticket.source?.computerName ?? null,
    cancelled: ticket.status === 'cancelled',
    kind,
    held,
    waitReason: waitReason(ticket),
    waiting: claim !== undefined && claimWaits(ticket.status),
    places,
    prState,
    prUrl,
    checksUrl: entry.card.ci ? (ciRunUrl ?? (prRepoUrl ? `${prUrl}/checks` : null)) : null,
    checks: same ? passedChecks(ticket, entry.card.ci) : null,
    linked: [],
    branch,
    branchUrl:
      branch && repoUrl && branchLives
        ? checkedHttpsUrl(`${repoUrl}/tree/${encodedPath(branch)}`)
        : null,
    sourceUrl:
      (workspace?.linkedWorkItem?.type === 'issue'
        ? checkedHttpsUrl(workspace.linkedWorkItem.url)
        : null) ??
      checkedHttpsUrl(facts?.sourceUrl) ??
      ticketSourceUrl(ticket.body),
    specUrl: specLink(ticketSpec(ticket.body), repoUrl, branchLives ? branch : null),
    // The engine's preview is of its own pull request, which the workspace's may have replaced.
    previewUrl:
      branchLives && (!review || review.number === facts?.prNumber)
        ? checkedHttpsUrl(facts?.previewUrl)
        : null,
    workspaceId: workspace?.id ?? null,
    cloudSession,
    cloudSessions: ownCloud,
    createdAt: ticket.createdAt ?? null,
    run
  }
}

/** One row per ticket, in the plugin's column order. `unknown` counts tickets it has no column for. */
export function buildPipelineRows(sources: QuiboPipelineSources): {
  rows: QuiboPipelineRow[]
  unknown: number
} {
  const { tickets } = sources
  const known = withLinkedRows(
    tickets.map((ticket) => buildRow(ticket, sources)),
    tickets
  )
  return {
    rows: COLUMNS.flatMap((_, phase) => known.filter((row) => row.phase === phase)),
    unknown: tickets.length - known.length
  }
}
