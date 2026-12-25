import type React from 'react'
import { useId, useState } from 'react'
import { Bot, Cloud, GitPullRequest, User } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'
import { useTranslate, type Translate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import { ticketName } from './quibo-external-ticket'
import { QUIBO_SHELL_THEME_VARS } from './quibo-shell-types'
import { QuiboStatePill } from './QuiboStatePill'
import { STATE_TEXT } from './quibo-state-tone'
import {
  NODE_HEIGHT,
  NODE_WIDTH,
  quiboWorkflowGraph,
  type QuiboWorkflow,
  type QuiboWorkflowStep
} from './quibo-workflow-graph'
import {
  runsInCloud,
  stepRun,
  type QuiboStepRun,
  type QuiboWorkflowRun
} from './quibo-workflow-run'

function stepKind(step: QuiboWorkflowStep, t: Translate): { icon: typeof Bot; label: string } {
  if (step.kind === 'person') {
    return { icon: User, label: t('quibo.shell.workflows.person', 'Person') }
  }
  if (step.kind === 'check') {
    return { icon: GitPullRequest, label: t('quibo.shell.workflows.check', 'CI and reviews') }
  }
  return runsInCloud(step)
    ? { icon: Cloud, label: t('quibo.shell.workflows.cloudAgent', 'Claude cloud agent') }
    : { icon: Bot, label: t('quibo.shell.workflows.agent', 'Agent') }
}

/** A merge gate passes on GitHub, so nobody approves it here. */
const waitsForApproval = ({ needsApproval, passesOn }: QuiboWorkflowStep): boolean =>
  needsApproval === true && passesOn !== 'merge'

function stepNotes(step: QuiboWorkflowStep, t: Translate): string[] {
  const passes =
    step.passesOn === 'merge'
      ? t('quibo.shell.workflows.passesOnMerge', 'Passes when merged')
      : step.verdict && !waitsForApproval(step)
        ? t('quibo.shell.workflows.verdict', 'Ends with pass or fail')
        : null
  const back = !step.returnsTo
    ? null
    : step.kind === 'person'
      ? t('quibo.shell.workflows.rejected', 'If rejected: {{step}}', {
          step: step.returnsTo
        })
      : t('quibo.shell.workflows.failed', 'If it fails: {{step}}', { step: step.returnsTo })
  return [passes, back].filter((note) => note !== null)
}

function StepNode({
  step,
  x,
  run,
  onOpenSession
}: {
  step: QuiboWorkflowStep
  x: number
  run: QuiboStepRun | null
  onOpenSession: (() => void) | null
}): React.JSX.Element {
  const t = useTranslate()
  const { icon: Icon, label } = stepKind(step, t)
  const gate = waitsForApproval(step)
  const border = !run
    ? gate
      ? 'border-[#fbbf24]/50'
      : 'border-border'
    : run.phase === 'current' && run.tone !== 'neutral'
      ? ['border-current', STATE_TEXT[run.tone]]
      : 'border-border'
  return (
    <li
      data-gate={gate || undefined}
      data-step-phase={run?.phase}
      className={cn(
        'absolute top-0 rounded-lg border bg-card',
        border,
        onOpenSession && 'hover:bg-accent',
        run?.phase === 'ahead' && 'opacity-60'
      )}
      style={{ left: x, width: NODE_WIDTH, height: NODE_HEIGHT }}
    >
      <div className="flex h-full flex-col items-start gap-1 overflow-hidden p-3 text-card-foreground [&>*]:shrink-0">
        <span className="flex max-w-full items-center gap-2 text-sm font-medium">
          <Icon
            aria-hidden
            className={cn(
              'size-3.5 shrink-0',
              step.kind === 'person' ? STATE_TEXT.waiting : 'text-muted-foreground'
            )}
          />
          {onOpenSession ? (
            <button
              type="button"
              title={step.name}
              className="truncate outline-none after:absolute after:inset-0 after:rounded-lg focus-visible:after:ring-2 focus-visible:after:ring-ring"
              onClick={onOpenSession}
            >
              {step.name}
            </button>
          ) : (
            <span className="truncate" title={step.name}>
              {step.name}
            </span>
          )}
        </span>
        <span className="max-w-full truncate text-xs text-muted-foreground">
          {step.role ? `${label} · ${step.role}` : label}
        </span>
        {run ? (
          <>
            <QuiboStatePill tone={run.tone}>{run.label}</QuiboStatePill>
            {run.detail ? (
              <span
                className="max-w-full truncate font-mono text-2xs text-muted-foreground"
                title={run.detail}
              >
                {run.detail}
              </span>
            ) : null}
          </>
        ) : (
          <>
            {gate ? (
              <span
                className={cn(
                  'flex max-w-full items-center gap-1.5 truncate text-xs',
                  STATE_TEXT.waiting
                )}
              >
                <span aria-hidden className="size-1.5 shrink-0 rounded-full bg-current" />
                {t('quibo.shell.workflows.needsApproval', 'Waits for approval')}
              </span>
            ) : null}
            {stepNotes(step, t).map((note) => (
              <span key={note} className="max-w-full truncate text-xs" title={note}>
                {note}
              </span>
            ))}
          </>
        )}
      </div>
    </li>
  )
}

const NO_RUN = ' none '

/** One workflow, and how far the picked ticket is in it. */
export function QuiboWorkflowLane({
  workflow,
  runs,
  focusedTicket,
  onOpenSession
}: {
  workflow: QuiboWorkflow
  runs: readonly QuiboWorkflowRun[]
  /** The key of the ticket to show first. */
  focusedTicket: string | null
  onOpenSession: (run: QuiboWorkflowRun, stepName: string) => void
}): React.JSX.Element {
  const t = useTranslate()
  const id = useId()
  const graph = quiboWorkflowGraph(workflow.steps)
  const [picked, setPicked] = useState(focusedTicket)
  const run =
    picked === NO_RUN ? null : (runs.find(({ ticket }) => ticket.key === picked) ?? runs[0] ?? null)
  return (
    <section aria-labelledby={`${id}-name`} data-testid="quibo-workflow">
      <h2 id={`${id}-name`} className="mb-3 flex items-center gap-2 text-sm font-medium">
        {workflow.name}
        {workflow.disabled ? (
          <Badge variant="outline">{t('quibo.shell.orgPages.workflowOff', 'Off')}</Badge>
        ) : null}
        {runs.length > 0 ? (
          <Select value={run?.ticket.key ?? NO_RUN} onValueChange={setPicked}>
            <SelectTrigger
              size="sm"
              aria-label={t('quibo.shell.workflows.run', 'Ticket shown')}
              className="ml-2 max-w-72"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent className="dark" style={QUIBO_SHELL_THEME_VARS}>
              {runs.map(({ ticket }) => (
                <SelectItem key={ticket.key} value={ticket.key}>
                  {`${ticketName(ticket)} · ${ticket.title}`}
                </SelectItem>
              ))}
              <SelectItem value={NO_RUN}>
                {t('quibo.shell.workflows.noRun', 'No ticket')}
              </SelectItem>
            </SelectContent>
          </Select>
        ) : null}
      </h2>
      <div className="relative" style={{ width: graph.width, height: graph.height }}>
        <svg
          aria-hidden
          width={graph.width}
          height={graph.height}
          className="absolute inset-0 overflow-visible text-muted-foreground"
          fill="none"
          stroke="currentColor"
        >
          <defs>
            <marker
              id={`${id}-arrow`}
              viewBox="0 0 8 8"
              refX="7"
              refY="4"
              markerWidth="7"
              markerHeight="7"
              orient="auto"
            >
              <path d="M1 1 7 4 1 7" fill="none" stroke="currentColor" />
            </marker>
          </defs>
          {graph.forward.map(({ key, path }) => (
            <path key={key} d={path} markerEnd={`url(#${id}-arrow)`} />
          ))}
          {graph.returns.map(({ key, path }) => (
            <path key={key} d={path} strokeDasharray="4 4" markerEnd={`url(#${id}-arrow)`} />
          ))}
        </svg>
        <ol>
          {graph.nodes.map(({ step, key, x }, index) => {
            const state = run ? stepRun(run, step, index, t) : null
            return (
              <StepNode
                key={key}
                step={step}
                x={x}
                run={state}
                onOpenSession={run && state?.cloud ? () => onOpenSession(run, step.name) : null}
              />
            )
          })}
        </ol>
      </div>
    </section>
  )
}
