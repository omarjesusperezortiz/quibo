import type { QuiboAgentSession } from '../../../../shared/quibo/agent-sessions'
import { isFinishedCloudSession } from './quibo-agent-owner'
import {
  isAtWork,
  type QuiboComputerCloudSession,
  type QuiboTicketGroup,
  type QuiboTicketWorker
} from './quibo-ticket-workers'

export type QuiboSessionTabId = 'open' | 'needs-you' | 'finished'

/** One agent, with the ticket it works on. */
export type QuiboSessionEntry = {
  key: string
  ticket: {
    id: string
    title: string | null
    /** The engine's own id; null for a ticket it did not list. */
    engineId: string | null
  } | null
  /** The workflow step its ticket is at, when the engine says. */
  step?: string | null
  /** Null when the engine runs the ticket without saying which agent has it. */
  worker: QuiboTicketWorker | null
  /** Set for a finished session the engine recorded. */
  record?: QuiboAgentSession
}

export type QuiboSessionList = {
  open: QuiboSessionEntry[]
  needsYou: QuiboSessionEntry[]
  finished: QuiboSessionEntry[]
  /** Open workspaces where no agent runs. */
  idle: QuiboSessionEntry[]
}

const needsYou = ({ worker }: QuiboSessionEntry): boolean =>
  worker?.waiting === true || worker?.cloud?.session.live?.state === 'waiting'

export const isCloudEntry = ({ worker, record }: QuiboSessionEntry): boolean =>
  record ? record.machineKind === 'cloud' : worker?.place === 'cloud'

/** A cloud session is already listed from claude.ai, with more to tell. */
export function withoutCloudSessions(
  records: readonly QuiboAgentSession[],
  cloudSessions: readonly Pick<QuiboComputerCloudSession, 'session'>[]
): QuiboAgentSession[] {
  const listed = new Set(cloudSessions.map(({ session }) => session.id))
  return records.filter(({ agentSessionId }) => !agentSessionId || !listed.has(agentSessionId))
}

function finishedCloudEntry(cloud: QuiboComputerCloudSession): QuiboSessionEntry {
  const key = `cloud:${cloud.computer.id}:${cloud.session.id}`
  return {
    key,
    ticket: cloud.session.ticket ? { id: cloud.session.ticket, title: null, engineId: null } : null,
    worker: {
      key,
      place: 'cloud',
      computerName: cloud.computer.label,
      waiting: false,
      ownerUnknown: cloud.owner === 'unknown',
      claim: null,
      session: null,
      cloud
    }
  }
}

/** Every session of the organisation; the ones that wait for a person come first. */
export function listSessions(
  groups: readonly QuiboTicketGroup[],
  withoutTicket: readonly QuiboTicketWorker[],
  cloudSessions: readonly QuiboComputerCloudSession[],
  records: readonly QuiboAgentSession[] = []
): QuiboSessionList {
  const all: QuiboSessionEntry[] = [
    ...groups.flatMap(({ key, id, title, ticket: known, workers }): QuiboSessionEntry[] => {
      const ticket = { id, title, engineId: known?.id ?? null }
      const step = known?.place?.steps[known.place.index]?.name ?? null
      return workers.length === 0
        ? [{ key, ticket, step, worker: null }]
        : workers.map((worker) => ({
            key: worker.key,
            ticket,
            // Only the engine's own agent is known to be at the step.
            step: worker.claim ? step : null,
            worker
          }))
    }),
    ...withoutTicket.map((worker) => ({ key: worker.key, ticket: null, worker }))
  ]
  const atWork = all.filter(({ worker }) => !worker || isAtWork(worker))
  const waiting = atWork.filter(needsYou)
  const finishedCloud = cloudSessions
    .filter(({ owner, session }) => owner !== 'other' && isFinishedCloudSession(session.status))
    .map((cloud) => ({ at: cloud.session.recordedAt, entry: finishedCloudEntry(cloud) }))
  const recorded = withoutCloudSessions(records, cloudSessions).map((record) => ({
    at: record.endedAt,
    entry: {
      key: `record:${record.id}`,
      ticket: {
        id: `T-${record.ticketNumber}`,
        title: record.ticketTitle,
        engineId: record.ticketId
      },
      worker: null,
      record
    }
  }))
  return {
    open: [...waiting, ...atWork.filter((entry) => !needsYou(entry))],
    needsYou: waiting,
    finished: [...finishedCloud, ...recorded]
      .sort((a, b) => b.at.localeCompare(a.at))
      .map(({ entry }) => entry),
    idle: all.filter(({ worker }) => worker && !isAtWork(worker))
  }
}
