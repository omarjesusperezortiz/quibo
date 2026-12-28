import type React from 'react'
import { Badge } from '@/components/ui/badge'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import { STATE_TEXT } from './quibo-state-tone'
import type { QuiboWorkflow } from './quibo-workflow-graph'
import { stepRun, type QuiboWorkflowRun } from './quibo-workflow-run'

const COLUMNS = 'grid grid-cols-[minmax(0,1fr)_96px_120px] items-center gap-4 px-4'

/** How often it stops for a person. */
export function QuiboWorkflowAsks({
  workflow: { steps }
}: {
  workflow: QuiboWorkflow
}): React.JSX.Element {
  const t = useTranslate()
  const asks = steps.filter((step) => step.kind === 'person' || step.needsApproval).length
  return (
    <span className={asks > 0 ? STATE_TEXT.waiting : 'text-muted-foreground'}>
      {asks === 0
        ? t('quibo.shell.workflows.asksNever', 'never')
        : asks === 1
          ? t('quibo.shell.workflows.asksOnce', 'once')
          : t('quibo.shell.workflows.asksTimes', '{{times}} times', { times: asks })}
    </span>
  )
}

function WorkflowRow({
  workflow,
  runs,
  onOpen
}: {
  workflow: QuiboWorkflow
  runs: readonly QuiboWorkflowRun[]
  onOpen: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const { name, steps, disabled } = workflow
  const waiting = runs.filter((run) => {
    const step = steps[run.index]
    return step && stepRun(run, step, run.index, t).tone === 'waiting'
  }).length
  return (
    <li
      data-testid="quibo-workflow-row"
      className={cn(COLUMNS, 'relative py-2.5 text-xs hover:bg-accent')}
    >
      <div className="min-w-0">
        <div className="flex min-w-0 items-center gap-2 text-[13px]">
          <button
            type="button"
            className="truncate font-medium outline-none after:absolute after:inset-0 focus-visible:after:ring-2 focus-visible:after:ring-ring focus-visible:after:ring-inset"
            onClick={onOpen}
          >
            {name}
          </button>
          {disabled ? (
            <Badge variant="outline">{t('quibo.shell.orgPages.workflowOff', 'Off')}</Badge>
          ) : null}
        </div>
        <p className="mt-0.5 truncate text-muted-foreground">
          {steps.map((step) => step.name).join(' › ')}
        </p>
      </div>
      <QuiboWorkflowAsks workflow={workflow} />
      <span className="tabular-nums">
        {runs.length}
        {waiting > 0 ? (
          <span className={cn('ml-2', STATE_TEXT.waiting)}>
            {t('quibo.shell.agents.waitingCount', '{{count}} waiting', { count: waiting })}
          </span>
        ) : null}
      </span>
    </li>
  )
}

/** The organisation's workflows; each opens as a graph. */
export function QuiboWorkflowList({
  workflows,
  runsOf,
  onOpen
}: {
  workflows: readonly QuiboWorkflow[]
  runsOf: (workflow: QuiboWorkflow) => readonly QuiboWorkflowRun[]
  onOpen: (name: string) => void
}): React.JSX.Element {
  const t = useTranslate()
  if (workflows.length === 0) {
    return (
      <p role="status" className="text-xs text-muted-foreground">
        {t('quibo.shell.orgPages.noWorkflows', 'The engine has no workflows.')}
      </p>
    )
  }
  return (
    <div className="overflow-hidden rounded-lg border border-border bg-card">
      <div className={cn(COLUMNS, 'border-b border-border py-2 text-xs text-muted-foreground')}>
        <span>{t('quibo.shell.workflows.columnName', 'Name')}</span>
        <span>{t('quibo.shell.workflows.columnAsks', 'Asks you')}</span>
        <span>{t('quibo.shell.workflows.columnRuns', 'Open runs')}</span>
      </div>
      <ul className="divide-y divide-border">
        {workflows.map((workflow) => (
          <WorkflowRow
            key={workflow.name}
            workflow={workflow}
            runs={runsOf(workflow)}
            onOpen={() => onOpen(workflow.name)}
          />
        ))}
      </ul>
    </div>
  )
}
