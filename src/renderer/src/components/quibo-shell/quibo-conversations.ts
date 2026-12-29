import type { Translate } from '@/i18n/use-translate'
import { formatAgentTypeLabel } from '../../../../shared/agent-status/presentation/agent-type-label'
import type { QuiboAgentSession } from '../../../../shared/quibo/agent-sessions'
import type { RuntimeClientTarget } from '../../../../shared/remote-runtime/host-catalog/runtime-client-target'
import { cloudSessionName } from './quibo-cloud-session-status'
import type { QuiboPipelineComputer } from './quibo-pipeline-computers'
import { withoutCloudSessions, type QuiboSessionEntry } from './quibo-session-list'
import type { QuiboTicketCloudSession } from './use-quibo-cloud-sessions'
import type { QuiboDrawerTicket } from './use-quibo-drawer-ticket'
import { stepName } from './quibo-step-name'
import { formatComputerName } from './QuiboTopBar'

/** One agent's session, running or finished, wherever it runs. */
export type QuiboConversation = {
  key: string
  ticket: QuiboSessionEntry['ticket']
  agent: string
  /** The workflow step it does; null when nothing says. */
  step: string | null
  /** Null when the engine's computer did not say what it is. */
  place: 'local' | 'cloud' | null
  computerName: string
  waiting: boolean
  /** Nothing tells which organisation it works for. */
  ownerUnknown: boolean
  claimStatus: string | null
  /** The open workspace it runs in. */
  workspaceId: string | null
  /** The computer whose Quibo reads its transcript; null is this one. */
  environmentId: string | null
  cloud: QuiboTicketCloudSession | null
  /** Set once it finished. */
  record: QuiboAgentSession | null
}

export const environmentOf = (target: RuntimeClientTarget | undefined): string | null =>
  target?.kind === 'environment' ? target.environmentId : null

const sameName = (a: string, b: string): boolean =>
  formatComputerName(a).toLowerCase() === formatComputerName(b).toLowerCase()

/** The computer that ran it keeps the transcript; the engine that recorded it may be on another. */
function transcriptComputer(
  machineName: string,
  computers: readonly QuiboPipelineComputer[]
): QuiboPipelineComputer | undefined {
  return (
    computers.find(
      ({ name, computer }) => sameName(name, machineName) || sameName(computer.label, machineName)
    ) ?? computers[0]
  )
}

export function recordedConversation(
  record: QuiboAgentSession,
  computers: readonly QuiboPipelineComputer[],
  ticket: QuiboConversation['ticket'] = null
): QuiboConversation {
  return {
    key: `record:${record.id}`,
    ticket: ticket ?? {
      id: `T-${record.ticketNumber}`,
      title: record.ticketTitle,
      engineId: record.ticketId
    },
    agent: formatAgentTypeLabel(record.agent),
    step: stepName(record.step),
    place: record.machineKind === 'cloud' ? 'cloud' : 'local',
    computerName: record.machineName,
    waiting: false,
    ownerUnknown: false,
    claimStatus: null,
    workspaceId: null,
    environmentId: environmentOf(
      transcriptComputer(record.machineName, computers)?.computer.target
    ),
    cloud: null,
    record
  }
}

function cloudConversation(
  cloud: QuiboTicketCloudSession,
  ticket: QuiboConversation['ticket'],
  t: Translate
): QuiboConversation {
  return {
    key: `cloud:${cloud.computer.id}:${cloud.session.id}`,
    ticket,
    agent: cloudSessionName(cloud.session, t),
    step: null,
    place: 'cloud',
    computerName: cloud.computer.label,
    waiting: cloud.session.live?.state === 'waiting',
    ownerUnknown: false,
    claimStatus: null,
    workspaceId: null,
    environmentId: environmentOf(cloud.computer.target),
    cloud,
    record: null
  }
}

export function entryConversation(
  { key, ticket, step, worker, record }: QuiboSessionEntry,
  computers: readonly QuiboPipelineComputer[],
  t: Translate
): QuiboConversation {
  if (record) {
    return recordedConversation(record, computers, ticket)
  }
  if (worker?.cloud) {
    return {
      ...cloudConversation(worker.cloud, ticket, t),
      key,
      ownerUnknown: worker.ownerUnknown
    }
  }
  const session = worker?.session ?? null
  return {
    key,
    ticket,
    agent:
      worker?.claim?.role ||
      (session && !worker?.claim ? session.label : t('quibo.shell.session.agent', 'Agent')),
    step: step ? stepName(step) : null,
    place: worker?.place ?? null,
    computerName: worker?.computerName ?? '',
    waiting: worker?.waiting ?? false,
    ownerUnknown: worker?.ownerUnknown ?? false,
    claimStatus: worker ? (worker.claim?.status ?? null) : 'running',
    workspaceId: session?.id ?? null,
    environmentId: environmentOf(
      computers.find(({ computer }) => computer.id === session?.computerId)?.computer.target
    ),
    cloud: null,
    record: null
  }
}

/** The ticket's sessions: the ones at work first, then the finished ones, newest first. */
export function ticketConversations(
  { ticket, row, claim, computer }: QuiboDrawerTicket,
  records: readonly QuiboAgentSession[],
  t: Translate
): QuiboConversation[] {
  const about = ticket ? { id: ticket.cardId, title: ticket.title, engineId: ticket.id } : null
  const machine = computer?.snapshot?.machines.find(({ id }) => id === claim?.machineId)
  const workspaceId = row?.workspaceId ?? null
  const place = ticket?.place
  const step = claim && place?.steps[place.index]?.name
  const working: QuiboConversation[] =
    claim || workspaceId
      ? [
          {
            key: 'working',
            ticket: about,
            agent: claim?.role || t('quibo.shell.session.agent', 'Agent'),
            step: step ? stepName(step) : null,
            place: machine?.kind === 'cloud' ? 'cloud' : 'local',
            computerName: claim?.machineName ?? computer?.name ?? '',
            waiting: row?.waiting ?? false,
            ownerUnknown: false,
            claimStatus: claim?.status ?? null,
            workspaceId,
            environmentId: environmentOf(computer?.computer.target),
            cloud: null,
            record: null
          }
        ]
      : []
  const cloud = (row?.cloudSessions ?? []).map((session) => cloudConversation(session, about, t))
  return [
    ...working,
    ...cloud,
    ...withoutCloudSessions(records, row?.cloudSessions ?? []).map((record) =>
      recordedConversation(record, computer ? [computer] : [], about)
    )
  ]
}
