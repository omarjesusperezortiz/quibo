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
  ticket: Pick<QuiboTicketGroup, 'id' | 'title'> | null
  /** Null when the engine runs the ticket without saying which agent has it. */
  worker: QuiboTicketWorker | null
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

export const isCloudEntry = ({ worker }: QuiboSessionEntry): boolean => worker?.place === 'cloud'

/** Every session of the organisation; the ones that wait for a person come first. */
export function listSessions(
  groups: readonly QuiboTicketGroup[],
  withoutTicket: readonly QuiboTicketWorker[],
  cloudSessions: readonly QuiboComputerCloudSession[]
): QuiboSessionList {
  const all: QuiboSessionEntry[] = [
    ...groups.flatMap(({ key, id, title, workers }): QuiboSessionEntry[] => {
      const ticket = { id, title }
      return workers.length === 0
        ? [{ key, ticket, worker: null }]
        : workers.map((worker) => ({ key: worker.key, ticket, worker }))
    }),
    ...withoutTicket.map((worker) => ({ key: worker.key, ticket: null, worker }))
  ]
  const atWork = all.filter(({ worker }) => !worker || isAtWork(worker))
  const waiting = atWork.filter(needsYou)
  return {
    open: [...waiting, ...atWork.filter((entry) => !needsYou(entry))],
    needsYou: waiting,
    finished: cloudSessions
      .filter(({ owner, session }) => owner !== 'other' && isFinishedCloudSession(session.status))
      .sort((a, b) => b.session.recordedAt.localeCompare(a.session.recordedAt))
      .map((cloud) => {
        const key = `cloud:${cloud.computer.id}:${cloud.session.id}`
        return {
          key,
          ticket: cloud.session.ticket ? { id: cloud.session.ticket, title: null } : null,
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
      }),
    idle: all.filter(({ worker }) => worker && !isAtWork(worker))
  }
}
