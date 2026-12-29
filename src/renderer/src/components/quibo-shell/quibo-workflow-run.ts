import type { Translate } from '@/i18n/use-translate'
import { cloudSessionState } from './quibo-cloud-session-status'
import { ticketCloudSessions } from './quibo-ticket-card-id'
import type { QuiboStateTone } from './quibo-state-tone'
import type { QuiboSourcedTicket } from './quibo-work-items'
import type { QuiboWorkflow, QuiboWorkflowStep } from './quibo-workflow-graph'
import type { QuiboTicketCloudSession } from './use-quibo-cloud-sessions'

export const runsInCloud = ({ runsOn }: Pick<QuiboWorkflowStep, 'runsOn'>): boolean =>
  runsOn === 'claude-cloud'

/** One ticket on its way through a workflow. */
export type QuiboWorkflowRun = {
  ticket: QuiboSourcedTicket
  /** The step it is at. */
  index: number
  /** Newest first. */
  sessions: readonly QuiboTicketCloudSession[]
}

/** The newest session a step started. */
export function stepSession(
  step: Pick<QuiboWorkflowStep, 'name' | 'runsOn'>,
  sessions: readonly QuiboTicketCloudSession[]
): QuiboTicketCloudSession | null {
  return (runsInCloud(step) && sessions.find(({ session }) => session.title === step.name)) || null
}

/** Where the engine says the ticket is; else, for a workflow it records no moves of, its newest cloud step. */
function placeIn(
  { steps }: QuiboWorkflow,
  { place }: QuiboSourcedTicket,
  sessions: readonly QuiboTicketCloudSession[]
): number {
  if (place) {
    const at = place.steps[place.index]?.name
    // The workflow may have changed since, and the ticket is still at the same step.
    return steps[place.index]?.name === at
      ? place.index
      : steps.findIndex(({ name }) => name === at)
  }
  const newest = sessions.find(({ session }) =>
    steps.some((step) => runsInCloud(step) && step.name === session.title)
  )
  return steps.findIndex(({ name }) => name === newest?.session.title)
}

/** The tickets now in the workflow, the last changed one first. */
export function workflowRuns(
  workflow: QuiboWorkflow,
  tickets: readonly QuiboSourcedTicket[],
  cloudSessions: ReadonlyMap<string, readonly QuiboTicketCloudSession[]>
): QuiboWorkflowRun[] {
  return tickets
    .filter(
      ({ workflowName, status, heldBy }) =>
        workflowName === workflow.name && status !== 'done' && status !== 'cancelled' && !heldBy
    )
    .flatMap((ticket) => {
      const sessions = ticketCloudSessions(ticket, cloudSessions)
      const index = placeIn(workflow, ticket, sessions)
      return index === -1 ? [] : [{ ticket, index, sessions }]
    })
    .sort((a, b) => b.ticket.updatedAt.localeCompare(a.ticket.updatedAt))
}

export type QuiboStepRun = {
  phase: 'passed' | 'current' | 'ahead'
  label: string
  tone: QuiboStateTone
  detail: string | null
  cloud: QuiboTicketCloudSession | null
}

/** How far a run is with one step. */
export function stepRun(
  { ticket, index: at, sessions }: QuiboWorkflowRun,
  step: QuiboWorkflowStep,
  index: number,
  t: Translate
): QuiboStepRun {
  // A step it returned from ran before; its session says nothing about the next try.
  const cloud = index <= at ? stepSession(step, sessions) : null
  if (index < at && ticket.place?.jumped?.includes(step.name)) {
    const label = t('quibo.shell.workflows.stepJumped', 'Not needed')
    return { phase: 'passed', label, tone: 'neutral', detail: null, cloud: null }
  }
  if (index < at) {
    const leftOut = ticket.place?.jumped?.includes(ticket.place.steps[index + 1]?.name ?? '')
    const label = step.ways?.[leftOut ? 1 : 0] ?? t('quibo.shell.workflows.stepDone', 'Done')
    return { phase: 'passed', label, tone: 'active', detail: null, cloud }
  }
  if (index > at) {
    const label = t('quibo.shell.workflows.stepAhead', 'Waiting its turn')
    return { phase: 'ahead', label, tone: 'neutral', detail: null, cloud }
  }
  if (cloud) {
    const { live } = cloud.session
    return {
      phase: 'current',
      ...cloudSessionState(cloud.session, t),
      detail: [live?.tool, live?.command].filter(Boolean).join(' · ') || null,
      cloud
    }
  }
  const current = { phase: 'current', detail: null, cloud } as const
  switch (ticket.status) {
    case 'running':
    case 'stopping':
      return {
        ...current,
        label: t('quibo.shell.workflows.stepRunning', 'Running'),
        tone: 'active'
      }
    case 'needs-approval':
    case 'needs-owner':
      return {
        ...current,
        label: t('quibo.shell.workflows.stepNeedsYou', 'Needs you'),
        tone: 'waiting'
      }
    default:
      return {
        ...current,
        label: t('quibo.shell.workflows.stepQueued', 'Queued'),
        tone: 'neutral'
      }
  }
}
