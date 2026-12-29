import type React from 'react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Switch } from '@/components/ui/switch'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import { STATE_TEXT } from './quibo-state-tone'
import { QuiboStatePill } from './QuiboStatePill'
import { plainSteps } from './quibo-workflow-draft'
import type { QuiboWorkflow } from './quibo-workflow-graph'
import { stepRun, type QuiboWorkflowRun } from './quibo-workflow-run'
import type { QuiboWorkflowDraft } from './use-quibo-workflow-drafts'

const COLUMNS = 'grid grid-cols-[minmax(0,1fr)_96px_120px_120px] items-center gap-4 px-4'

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

/** Turning it on starts agents by themselves, so the row says for which workflow. */
export function QuiboStartsAloneSwitch({
  name,
  checked,
  saving,
  onChange
}: {
  name: string
  checked: boolean
  saving: boolean
  onChange: (checked: boolean) => void
}): React.JSX.Element {
  const t = useTranslate()
  return (
    <Switch
      checked={checked}
      pending={saving ? 'saving' : undefined}
      disabled={saving}
      aria-label={t('quibo.shell.workflows.startsAloneFor', '{{workflow}} starts on its own', {
        workflow: name
      })}
      title={t(
        'quibo.shell.workflows.startsAloneHint',
        'New tickets with this workflow start at once, on computers with Run agents on. Tickets that already wait keep waiting.'
      )}
      onCheckedChange={onChange}
    />
  )
}

/** The one thing to know about a workflow next to its name. */
export function QuiboWorkflowPill({
  workflow,
  unsaved,
  startsAlone
}: {
  /** Undefined for a draft. */
  workflow: QuiboWorkflow | undefined
  unsaved: boolean
  startsAlone?: boolean
}): React.JSX.Element | null {
  const t = useTranslate()
  if (!workflow) {
    return (
      <QuiboStatePill tone="background">{t('quibo.shell.workflows.draft', 'Draft')}</QuiboStatePill>
    )
  }
  if (unsaved) {
    return (
      <QuiboStatePill tone="waiting">
        {t('quibo.shell.workflows.notSaved', 'Not saved')}
      </QuiboStatePill>
    )
  }
  if (workflow.disabled) {
    return <Badge variant="outline">{t('quibo.shell.orgPages.workflowOff', 'Off')}</Badge>
  }
  if (startsAlone === undefined) {
    return null
  }
  return startsAlone ? (
    <QuiboStatePill tone="active">
      {t('quibo.shell.workflows.startsAlone', 'Starts on its own')}
    </QuiboStatePill>
  ) : (
    <QuiboStatePill tone="neutral">
      {t('quibo.shell.workflows.startedByHand', 'Started by hand')}
    </QuiboStatePill>
  )
}

function WorkflowRow({
  workflow,
  pill,
  runs,
  last,
  onOpen
}: {
  workflow: QuiboWorkflow
  pill: React.ReactNode
  runs: readonly QuiboWorkflowRun[]
  /** What the last column has. */
  last: React.ReactNode
  onOpen: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const { name, steps } = workflow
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
          {pill}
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
      {/* Above the row's own button, which covers it. */}
      <div className="relative z-10 justify-self-end">{last}</div>
    </li>
  )
}

/** The organisation's workflows; each opens as a graph. */
export function QuiboWorkflowList({
  workflows,
  drafts,
  runsOf,
  startsAlone,
  locked,
  saving,
  onStartsAlone,
  onOpen
}: {
  workflows: readonly QuiboWorkflow[]
  /** The edits that are not saved. */
  drafts: readonly QuiboWorkflowDraft[]
  runsOf: (workflow: QuiboWorkflow) => readonly QuiboWorkflowRun[]
  startsAlone: (workflow: QuiboWorkflow) => boolean
  locked: boolean
  /** The workflow being saved. */
  saving: string | null
  onStartsAlone: (name: string, on: boolean) => void
  onOpen: (id: string) => void
}): React.JSX.Element {
  const t = useTranslate()
  const created = drafts.filter(({ base }) => !base)
  if (workflows.length === 0 && created.length === 0) {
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
        <span className="text-right">
          {t('quibo.shell.workflows.startsAlone', 'Starts on its own')}
        </span>
      </div>
      <ul className="divide-y divide-border">
        {created.map((draft) => (
          <WorkflowRow
            key={draft.id}
            workflow={{ name: draft.name, steps: plainSteps(draft.steps) }}
            pill={<QuiboWorkflowPill workflow={undefined} unsaved />}
            runs={[]}
            last={
              <Button size="xs" variant="outline" onClick={() => onOpen(draft.id)}>
                {t('quibo.shell.workflows.finishDraft', 'Finish it')}
              </Button>
            }
            onOpen={() => onOpen(draft.id)}
          />
        ))}
        {workflows.map((workflow) => (
          <WorkflowRow
            key={workflow.name}
            workflow={workflow}
            pill={
              <QuiboWorkflowPill
                workflow={workflow}
                unsaved={drafts.some(({ id }) => id === workflow.name)}
              />
            }
            runs={runsOf(workflow)}
            last={
              locked ? (
                <span className="text-muted-foreground">
                  {startsAlone(workflow)
                    ? t('quibo.shell.workflows.yes', 'Yes')
                    : t('quibo.shell.workflows.no', 'No')}
                </span>
              ) : (
                <QuiboStartsAloneSwitch
                  name={workflow.name}
                  checked={startsAlone(workflow)}
                  saving={saving === workflow.name}
                  onChange={(on) => onStartsAlone(workflow.name, on)}
                />
              )
            }
            onOpen={() => onOpen(workflow.name)}
          />
        ))}
      </ul>
    </div>
  )
}
