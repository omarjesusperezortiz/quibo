import type React from 'react'
import { useRef, useState } from 'react'
import { Cloud, Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import { remoteKey } from '../../../../packages/quibo/src/workers/worker-org'
import type { Repo } from '../../../../shared/repository/repo-types'
import { TimeAgo } from './QuiboHealthTables'
import {
  QuiboCloudSessionActions,
  type QuiboCloudSessionHandlers
} from './QuiboCloudSessionActions'
import { QuiboNewCloudSessionDialog } from './QuiboNewCloudSessionDialog'
import { QuiboStatePill } from './QuiboStatePill'
import { QuiboTicketNote, QuiboTicketSection } from './QuiboTicketSection'
import { cloudSessionName, cloudSessionState } from './quibo-cloud-session-status'
import { matchRepo, reposOnComputer } from './quibo-org-apps'
import type { QuiboSourcedTicket } from './quibo-work-items'
import type { QuiboDrawerTicket } from './use-quibo-drawer-ticket'
import type { QuiboTicketCloudSession } from './use-quibo-cloud-sessions'

function CloudSessionRow({
  cloud,
  ...handlers
}: { cloud: QuiboTicketCloudSession } & QuiboCloudSessionHandlers): React.JSX.Element {
  const t = useTranslate()
  const { session } = cloud
  const { live } = session
  const { label, tone } = cloudSessionState(session, t)
  const waiting = live?.state === 'waiting'
  const at = live ? new Date(live.since).toISOString() : session.recordedAt
  return (
    <li
      data-cloud-session={session.id}
      data-cloud-state={live?.state}
      className="flex flex-col gap-2 px-2.5 py-2 not-first:border-t not-first:border-border data-[cloud-state=waiting]:bg-[#fbbf24]/5"
    >
      <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2">
        <Cloud aria-hidden className="size-3.5 shrink-0 text-muted-foreground" />
        <div className="min-w-36 flex-1">
          <div className="truncate font-medium">{cloudSessionName(session, t)}</div>
          <div className="truncate font-mono text-2xs text-muted-foreground">
            {session.branch ?? session.repo ?? session.id}
          </div>
        </div>
        <QuiboStatePill tone={tone}>{label}</QuiboStatePill>
        <span className="shrink-0 text-2xs text-muted-foreground">
          <TimeAgo at={at} />
        </span>
        <QuiboCloudSessionActions cloud={cloud} {...handlers} />
      </div>
      {waiting ? (
        <div className="flex min-w-0 flex-wrap items-center gap-2 pl-6">
          {live.tool ? (
            <code className="max-w-full truncate rounded border border-border bg-background px-1.5 py-0.5 text-2xs">
              {[live.tool, live.command].filter(Boolean).join(' · ')}
            </code>
          ) : null}
          <span className="text-muted-foreground">
            {t('quibo.shell.cloud.messageNoUnblock', 'A message will not unblock this.')}
          </span>
        </div>
      ) : null}
    </li>
  )
}

/** Projects a cloud session can start from; the one the ticket names comes first. */
function launchableApps(repos: readonly Repo[], detail: QuiboDrawerTicket): Repo[] {
  const { ticket, computer, row } = detail
  if (!computer) {
    return []
  }
  const projects = computer.snapshot?.projects ?? []
  const known = row?.cloudSession?.projectPath
  const rank = (repo: Repo): number =>
    repo.path === known || repo.displayName === ticket?.appName ? 0 : 1
  return reposOnComputer(repos, computer.computer)
    .filter(
      ({ connectionId, gitRemoteIdentity }) =>
        !connectionId && remoteKey(gitRemoteIdentity?.remoteUrl ?? '')?.startsWith('github.com/')
    )
    .filter((repo) => projects.some((project) => matchRepo(project, repo)))
    .sort((a, b) => rank(a) - rank(b) || a.displayName.localeCompare(b.displayName))
}

/** The ticket's Claude cloud sessions, whether a workflow or a person started them. */
export function QuiboTicketCloudSessions({
  detail,
  orgName,
  repos,
  ...handlers
}: {
  detail: QuiboDrawerTicket
  orgName: string
  repos: readonly Repo[]
} & QuiboCloudSessionHandlers): React.JSX.Element | null {
  const t = useTranslate()
  const triggerRef = useRef<HTMLButtonElement>(null)
  const [asked, setAsked] = useState<QuiboSourcedTicket | null>(null)
  const { ticket, row, computer } = detail
  const sessions = row?.cloudSessions ?? []
  const apps = launchableApps(repos, detail)
  const over = ticket?.status === 'done' || ticket?.status === 'cancelled'
  const launches =
    ticket !== null && !over && apps.length > 0 && computer?.snapshot?.actorRole !== 'viewer'
  if (sessions.length === 0 && !launches) {
    return null
  }
  return (
    <QuiboTicketSection
      id="cloud-sessions"
      title={t('quibo.shell.cloud.sessions', 'Cloud sessions')}
      count={sessions.length}
      action={
        launches ? (
          <Button ref={triggerRef} variant="outline" size="xs" onClick={() => setAsked(ticket)}>
            <Plus />
            {t('quibo.shell.cloud.new', 'New cloud session')}
          </Button>
        ) : null
      }
    >
      {sessions.length > 0 ? (
        <ul className="overflow-hidden rounded-md border border-border bg-card">
          {sessions.map((cloud) => (
            <CloudSessionRow
              key={`${cloud.computer.id} ${cloud.session.id}`}
              cloud={cloud}
              {...handlers}
            />
          ))}
        </ul>
      ) : (
        <QuiboTicketNote>
          {t('quibo.shell.cloud.none', 'No cloud session works on this ticket.')}
        </QuiboTicketNote>
      )}
      {asked && computer ? (
        <QuiboNewCloudSessionDialog
          ticket={asked}
          orgName={orgName}
          apps={apps}
          computer={computer.computer}
          onDone={handlers.onCloudSessionsChanged}
          onClose={() => setAsked(null)}
          onReturnFocus={() => triggerRef.current?.focus()}
        />
      ) : null}
    </QuiboTicketSection>
  )
}
