import type React from 'react'
import { Bot, Cloud, ExternalLink, SquareTerminal } from 'lucide-react'
import { useWorktreeActivityStatus } from '@/components/sidebar/workspace-card/activity/use-worktree-activity-status'
import { Button } from '@/components/ui/button'
import { useTranslate, type Translate } from '@/i18n/use-translate'
import { getWorktreeStatusLabel } from '@/lib/workspace/activity/worktree-status'
import type { QuiboCloudSession } from '../../../../shared/quibo/cloud-session'
import { getOrcaStatusLabel } from './orca-status-labels'
import {
  cloudSessionActivity,
  cloudSessionName,
  cloudSessionState
} from './quibo-cloud-session-status'
import type { QuiboSessionEntry } from './quibo-session-list'
import type { QuiboComputerOption } from './quibo-shell-types'
import { agentStatusTone } from './quibo-state-tone'
import type { QuiboTicketWorker } from './quibo-ticket-workers'
import { QuiboAgentWaitingBadge } from './QuiboAgentWaitingBadge'
import { QuiboPipelineActivity } from './QuiboPipelineActivity'
import { QuiboStatePill } from './QuiboStatePill'

export type QuiboSessionActions = {
  onOpenSession: (id: string) => void
  onOpenCloudSession: (session: QuiboCloudSession) => void
  onTeleport: (session: QuiboCloudSession, computer: QuiboComputerOption) => void
}

function WorkspaceState({ workspaceId }: { workspaceId: string }): React.JSX.Element {
  const status = useWorktreeActivityStatus(workspaceId)
  return (
    <QuiboStatePill tone={status === 'working' ? 'active' : 'neutral'}>
      {getWorktreeStatusLabel(status)}
    </QuiboStatePill>
  )
}

function SessionState({ worker }: { worker: QuiboTicketWorker | null }): React.JSX.Element {
  const t = useTranslate()
  if (worker?.waiting) {
    return <QuiboAgentWaitingBadge />
  }
  if (worker?.cloud) {
    const { label, tone } = cloudSessionState(worker.cloud.session, t)
    return <QuiboStatePill tone={tone}>{label}</QuiboStatePill>
  }
  if (worker?.session && !worker.claim) {
    return <WorkspaceState workspaceId={worker.session.id} />
  }
  const status = worker?.claim?.status ?? 'running'
  return (
    <QuiboStatePill tone={agentStatusTone(status)}>{getOrcaStatusLabel(status, t)}</QuiboStatePill>
  )
}

function agentName(worker: QuiboTicketWorker | null, t: Translate): string {
  return (
    worker?.claim?.role ||
    (worker?.cloud
      ? cloudSessionName(worker.cloud.session, t)
      : worker?.session && !worker.claim
        ? worker.session.label
        : t('quibo.shell.session.agent', 'Agent'))
  )
}

/** What it did last, as far as anybody told. */
function LastAction({ worker }: { worker: QuiboTicketWorker | null }): React.JSX.Element | null {
  const t = useTranslate()
  if (!worker) {
    return (
      <span>
        {t(
          'quibo.shell.agents.agentNotReported',
          'The engine is running this ticket but does not say which agent has it.'
        )}
      </span>
    )
  }
  if (worker.session) {
    return (
      <QuiboPipelineActivity
        workspaceId={worker.session.id}
        lastActivityAt={null}
        className="mt-0 text-xs"
      />
    )
  }
  if (worker.cloud) {
    const last = worker.cloud.session.live
      ? cloudSessionActivity(worker.cloud.session, t).at(-1)
      : null
    const text = last && [last.text, last.detail].filter(Boolean).join(': ')
    return text ? (
      <span className="truncate" title={text}>
        {text}
      </span>
    ) : null
  }
  return (
    <span>
      {t('quibo.shell.agents.noWorkspace', 'No open workspace of this agent was found here.')}
    </span>
  )
}

export function QuiboSessionRow({
  entry: { ticket, worker },
  onOpenSession,
  onOpenCloudSession,
  onTeleport
}: { entry: QuiboSessionEntry } & QuiboSessionActions): React.JSX.Element {
  const t = useTranslate()
  const session = worker?.session
  const cloud = worker?.cloud
  const facts = [
    session?.subtitle ?? cloud?.session.projectPath.split(/[\\/]/).findLast(Boolean) ?? null,
    worker?.computerName,
    cloud?.session.branch,
    cloud?.session.prNumber ? `#${cloud.session.prNumber}` : null,
    worker?.ownerUnknown
      ? t('quibo.shell.agents.ownerUnknown', 'Not matched to an organisation')
      : null
  ].filter(Boolean)
  const Icon = worker?.place === 'cloud' ? Cloud : Bot
  return (
    <li
      data-testid="quibo-session"
      data-ticket={ticket?.id}
      className="flex flex-wrap items-center gap-x-3 gap-y-2 px-3.5 py-2.5"
    >
      <Icon aria-hidden className="size-4 shrink-0 text-muted-foreground" />
      <div className="min-w-48 flex-1">
        <div className="flex min-w-0 items-baseline gap-2 text-[13px]">
          <span className="max-w-1/2 shrink-0 truncate font-medium">{agentName(worker, t)}</span>
          {ticket ? (
            <span className="truncate text-muted-foreground" title={ticket.title ?? undefined}>
              <span className="font-mono text-xs">{ticket.id}</span>
              {ticket.title ? ` · ${ticket.title}` : null}
            </span>
          ) : null}
        </div>
        <div className="mt-0.5 flex min-w-0 items-center gap-2 text-xs text-muted-foreground">
          <LastAction worker={worker} />
          {facts.length > 0 ? (
            <span className="max-w-full shrink-0 truncate">{facts.join(' · ')}</span>
          ) : null}
        </div>
      </div>
      <SessionState worker={worker} />
      <div className="flex items-center gap-1.5 empty:hidden">
        {session ? (
          <Button
            variant="outline"
            size="xs"
            data-quibo-open-session={session.id}
            onClick={() => onOpenSession(session.id)}
          >
            {session.live ? <SquareTerminal /> : null}
            {session.live
              ? t('quibo.shell.agents.openTerminal', 'Open terminal')
              : t('quibo.shell.cloud.open', 'Open')}
          </Button>
        ) : null}
        {cloud ? (
          <>
            <Button variant="outline" size="xs" onClick={() => onOpenCloudSession(cloud.session)}>
              <ExternalLink />
              {t('quibo.shell.cloud.open', 'Open')}
            </Button>
            <Button
              variant="ghost"
              size="xs"
              onClick={() => onTeleport(cloud.session, cloud.computer)}
            >
              <SquareTerminal />
              {t('quibo.shell.cloud.teleport', 'Teleport')}
            </Button>
          </>
        ) : null}
      </div>
    </li>
  )
}
