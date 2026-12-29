import type React from 'react'
import { ArrowRight, Check, ChevronRight, Cloud, ShieldAlert } from 'lucide-react'
import { DelayedLoadingStatus } from '@/components/ui/DelayedLoadingStatus'
import { useTranslate, type Translate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import { Button } from '@/components/ui/button'
import {
  isBlockedStatus,
  normalizeStatusCategory
} from '../task-page/split-list/task-split-list-model'
import type { QuiboCloudSession } from '../../../../shared/quibo/cloud-session'
import type { NotionTask } from '../../../../shared/notion/notion-tasks'
import type { QuiboTicketSteps } from '../../../../shared/quibo/ticket-steps'
import { pipelineGroupLabel } from './QuiboPipelineCells'
import { Phases, phaseStepLabel, pipelinePhaseLabel } from './QuiboPipelineRow'
import {
  externalPhaseLabel,
  QuiboExternalMark,
  QuiboExternalTicketDetails
} from './QuiboExternalTicket'
import { QuiboHeldTicketMark } from './QuiboHeldTicketMark'
import { QuiboStatePill } from './QuiboStatePill'
import { QuiboPriorityPill } from './QuiboTaskCell'
import {
  cardStatusTone,
  pipelineRowTone,
  STATE_TEXT,
  type QuiboStateTone
} from './quibo-state-tone'
import { QuiboTicketNote, QuiboTicketSection } from './QuiboTicketSection'
import { formatComputerName } from './QuiboTopBar'
import { COLUMNS, pipelinePhases } from './quibo-pipeline-plugin'
import { cloudSessionState } from './quibo-cloud-session-status'
import type { QuiboSourcedTicket } from './quibo-work-items'
import { runsInCloud, stepSession } from './quibo-workflow-run'
import type { QuiboDrawerTicket } from './use-quibo-drawer-ticket'

/** The same status as text, for the full view. */
export function ticketStatusLabel(
  row: QuiboDrawerTicket['row'],
  status: string,
  t: Translate
): string {
  if (row?.external) {
    return externalPhaseLabel(row.external.phase, t)
  }
  if (row?.held) {
    return t('quibo.shell.heldTicket', 'Waiting for Launch')
  }
  if (row?.cancelled) {
    return t('quibo.shell.factory.cancelled', 'Cancelled')
  }
  return row ? pipelinePhaseLabel(COLUMNS[row.phase].id, t) : status
}

/** The ticket's status in the Pipeline's own words. */
export function QuiboTicketStatus({
  detail: { row }
}: {
  detail: Pick<QuiboDrawerTicket, 'row'>
}): React.JSX.Element | null {
  const t = useTranslate()
  if (!row) {
    return null
  }
  if (row.external) {
    return <QuiboExternalMark work={row.external} withPhase />
  }
  if (row.held && !row.cancelled) {
    return <QuiboHeldTicketMark />
  }
  return (
    <QuiboStatePill tone={pipelineRowTone(row)}>
      {row.cancelled
        ? t('quibo.shell.factory.cancelled', 'Cancelled')
        : row.group
          ? pipelineGroupLabel(row.group, t)
          : pipelinePhaseLabel(COLUMNS[row.phase].id, t)}
    </QuiboStatePill>
  )
}

type StageStep = { name: string; cloud?: boolean; session?: QuiboCloudSession }

function StepMark({
  step: { cloud, session },
  current,
  passed
}: {
  step: StageStep
  current: boolean
  passed: boolean
}): React.JSX.Element {
  if (passed) {
    return <Check aria-hidden className={cn('size-3 shrink-0', STATE_TEXT.active)} />
  }
  if (cloud) {
    const Icon = current && session?.live?.state === 'waiting' ? ShieldAlert : Cloud
    return <Icon aria-hidden className="size-3 shrink-0" />
  }
  return (
    <span
      aria-hidden
      className={cn(
        'size-1.5 shrink-0 rounded-full',
        current ? 'bg-current' : 'border border-muted-foreground/60'
      )}
    />
  )
}

function StageSteps({
  steps,
  place,
  over,
  tone
}: {
  steps: readonly StageStep[]
  /** Null when no step is known to be the current one. */
  place: number | null
  /** The ticket goes no further, so nothing is current or ahead. */
  over: boolean
  /** Of the current step, unless its cloud session says better. */
  tone: QuiboStateTone
}): React.JSX.Element {
  const t = useTranslate()
  // Two steps may share a name.
  const items = steps.map((step, index) => ({ id: `${index} ${step.name}`, step, index }))
  return (
    <ol data-ticket-steps="" className="flex flex-wrap items-center gap-1">
      {items.map(({ id, step, index }) => {
        const { name, session } = step
        const passed = place !== null && index < place
        const current = !over && index === place
        const shown = session?.live ? cloudSessionState(session, t).tone : tone
        const stuck = current && shown === 'problem'
        return (
          <li
            key={id}
            aria-current={current ? 'step' : undefined}
            data-stuck={stuck || undefined}
            className="flex min-w-0 items-center gap-1"
          >
            {index > 0 ? (
              <ChevronRight aria-hidden className="size-3 shrink-0 text-muted-foreground" />
            ) : null}
            <span
              className={cn(
                'inline-flex min-w-0 items-center gap-1.5 rounded-md border px-1.5 py-0.5',
                current
                  ? ['border-current/40 font-semibold', STATE_TEXT[shown]]
                  : 'border-border/60 text-muted-foreground'
              )}
            >
              {place === null && over ? null : (
                <StepMark step={step} current={current} passed={passed} />
              )}
              <span aria-hidden={passed || !over || undefined} className="wrap-anywhere">
                {name}
              </span>
              {passed || !over ? (
                <span className="sr-only">
                  {phaseStepLabel(name, passed ? -1 : current ? 0 : 1, t)}
                </span>
              ) : null}
            </span>
          </li>
        )
      })}
    </ol>
  )
}

function stepsNote(
  steps: QuiboTicketSteps,
  computerName: string | undefined,
  t: Translate
): string {
  switch (steps.status) {
    case 'ready':
      return t(
        'quibo.shell.drawer.stepUnknown',
        'Its workflow has these steps: {{steps}}. The engine does not say which one it is at.',
        { steps: steps.steps.map(({ name }) => name).join(' › ') }
      )
    case 'needs-update':
      return t('quibo.shell.costs.computerNeedsUpdate', '{{computer}} needs a newer version', {
        computer: formatComputerName(computerName ?? '')
      })
    case 'unavailable':
      return t(
        'quibo.shell.drawer.stepsUnread',
        'Could not read the steps of its workflow, so this shows its phase.'
      )
  }
}

function TicketStage({
  detail: { ticket, row },
  steps
}: {
  detail: QuiboDrawerTicket
  steps: QuiboTicketSteps | null
}): React.JSX.Element | null {
  const t = useTranslate()
  if (!ticket) {
    return null
  }
  if (row?.external) {
    return (
      <>
        <span>{externalPhaseLabel(row.external.phase, t)}</span>
        <QuiboExternalTicketDetails ticket={ticket} />
      </>
    )
  }
  const { status, reason } = ticket
  const over = status === 'done' || status === 'cancelled'
  const stuck = status === 'needs-owner'
  const tone = stuck ? 'problem' : row ? pipelineRowTone(row) : 'active'
  const ready = steps?.status === 'ready' ? steps : null
  // A ticket that never ran, or is over, needs no current step.
  // 'waiting' is the engine's queued: a launched ticket no computer has taken yet.
  const neverRan = (status === 'open' || status === 'waiting') && !ticket.lastRun
  const phases = row ? pipelinePhases(row) : []
  const showsSteps = ready && (ready.place !== null || over || neverRan)
  return (
    <>
      {showsSteps ? (
        <StageSteps
          steps={ready.steps.map((step) => ({
            name: step.name,
            cloud: runsInCloud(step),
            session: stepSession(step, row?.cloudSessions ?? [])?.session
          }))}
          place={ready.place}
          over={over}
          tone={tone}
        />
      ) : !steps && ticket.workflowName && ticket.source ? (
        <DelayedLoadingStatus label={t('quibo.shell.drawer.loading', 'Loading…')} />
      ) : row?.cancelled ? (
        <Phases row={row} />
      ) : row ? (
        <StageSteps
          steps={phases.map(({ id }) => ({ name: pipelinePhaseLabel(id, t) }))}
          place={phases.findIndex(({ index }) => index === row.phase)}
          over={false}
          tone={tone}
        />
      ) : (
        <span>{status}</span>
      )}
      {stuck ? (
        <p
          data-ticket-stuck=""
          className="rounded-md border border-destructive/40 bg-destructive/10 px-2.5 py-2 break-words text-destructive"
        >
          {reason || t('quibo.shell.factory.stuckNoReason', 'The engine gave no reason.')}
        </p>
      ) : reason && status !== 'needs-approval' ? (
        <QuiboTicketNote>{reason}</QuiboTicketNote>
      ) : null}
      <QuiboExternalTicketDetails ticket={ticket} />
      {steps && !showsSteps && !over ? (
        <QuiboTicketNote>{stepsNote(steps, ticket.source?.computerName, t)}</QuiboTicketNote>
      ) : null}
    </>
  )
}

/** The workflow's steps with the current one marked; the Pipeline's phases where they are unknown. */
export function QuiboTicketStage({
  detail,
  steps,
  onOpenWorkflow,
  notionTask
}: {
  detail: QuiboDrawerTicket
  steps: QuiboTicketSteps | null
  onOpenWorkflow: (ticket: QuiboSourcedTicket) => void
  notionTask: NotionTask | null
}): React.JSX.Element {
  const t = useTranslate()
  const { ticket } = detail
  const inWorkflow =
    steps?.status === 'ready' &&
    steps.place !== null &&
    ticket?.status !== 'done' &&
    ticket?.status !== 'cancelled' &&
    !ticket?.heldBy
  return (
    <QuiboTicketSection
      id="stage"
      title={t('quibo.shell.drawer.stage', 'Stage')}
      action={
        inWorkflow && ticket ? (
          <Button variant="ghost-muted" size="xs" onClick={() => onOpenWorkflow(ticket)}>
            {t('quibo.shell.drawer.openWorkflow', 'Open in Workflows')}
            <ArrowRight />
          </Button>
        ) : null
      }
    >
      <TicketStage detail={detail} steps={steps} />
      {notionTask ? (
        <div className="flex flex-wrap items-center gap-2 text-muted-foreground">
          {notionTask.status ? (
            <QuiboStatePill
              tone={cardStatusTone(
                normalizeStatusCategory(notionTask.bucket, notionTask.status),
                isBlockedStatus(notionTask.status)
              )}
            >
              {notionTask.status}
            </QuiboStatePill>
          ) : null}
          {notionTask.priority ? <QuiboPriorityPill value={notionTask.priority} /> : null}
          {notionTask.assignees.length > 0 ? <span>{notionTask.assignees.join(', ')}</span> : null}
        </div>
      ) : null}
      {notionTask && !detail.ticket ? (
        <QuiboTicketNote>
          {t('quibo.shell.drawer.onlyNotion', 'The engine has no ticket for this card.')}
        </QuiboTicketNote>
      ) : null}
    </QuiboTicketSection>
  )
}
