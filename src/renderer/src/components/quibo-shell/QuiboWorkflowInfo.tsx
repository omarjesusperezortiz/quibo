import type React from 'react'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import { ticketName } from './quibo-external-ticket'
import { STATE_TEXT } from './quibo-state-tone'
import type { QuiboWorkflow } from './quibo-workflow-graph'
import { stepRun, type QuiboWorkflowRun } from './quibo-workflow-run'
import { QuiboStartsAloneSwitch, QuiboWorkflowAsks } from './QuiboWorkflowList'

function Fact({ label, children }: React.PropsWithChildren<{ label: string }>): React.JSX.Element {
  return (
    <div className="flex items-center justify-between gap-3 border-b border-border py-2">
      <dt className="text-muted-foreground">{label}</dt>
      <dd>{children}</dd>
    </div>
  )
}

export type QuiboWorkflowSettings = {
  startsAlone: boolean
  saving: boolean
  onChange: (options: { autoStart?: boolean; disabled?: boolean; editedHere?: false }) => void
}

/** What a workflow is, and the tickets in it; pressing one shows it in the graph. */
export function QuiboWorkflowInfo({
  workflow,
  runs,
  shown,
  settings,
  onShow
}: {
  workflow: QuiboWorkflow
  runs: readonly QuiboWorkflowRun[]
  shown: QuiboWorkflowRun | null
  /** Null where they cannot be changed. */
  settings: QuiboWorkflowSettings | null
  onShow: (run: QuiboWorkflowRun | null) => void
}): React.JSX.Element {
  const t = useTranslate()
  const { steps } = workflow
  return (
    <aside
      data-testid="quibo-workflow-info"
      aria-label={workflow.name}
      className="w-80 shrink-0 overflow-y-auto border-l border-border p-4 text-xs scrollbar-sleek"
    >
      <dl>
        <Fact label={t('quibo.shell.workflows.steps', 'Steps')}>{steps.length}</Fact>
        <Fact label={t('quibo.shell.workflows.columnAsks', 'Asks you')}>
          <QuiboWorkflowAsks workflow={workflow} />
        </Fact>
        {settings ? (
          <Fact label={t('quibo.shell.workflows.startsAlone', 'Starts on its own')}>
            <QuiboStartsAloneSwitch
              name={workflow.name}
              checked={settings.startsAlone}
              saving={settings.saving}
              onChange={(autoStart) => settings.onChange({ autoStart })}
            />
          </Fact>
        ) : null}
      </dl>
      {steps.some(({ returnsTo }) => returnsTo) ? (
        <p className="mt-3 text-muted-foreground">
          {t(
            'quibo.shell.workflows.backHint',
            'Dashed lines go back when a step fails or is rejected.'
          )}
        </p>
      ) : null}
      {settings && workflow.editedHere ? (
        <p className="mt-3 text-muted-foreground">
          {t(
            'quibo.shell.workflows.editedHere',
            'Its steps are kept in Quibo. If the organisation has a file for this workflow, the file no longer changes it.'
          )}{' '}
          <Button
            variant="link"
            size="inlineText"
            disabled={settings.saving}
            onClick={() => settings.onChange({ editedHere: false })}
          >
            {t('quibo.shell.workflows.useFile', 'Use the file again')}
          </Button>
        </p>
      ) : null}
      {settings ? (
        <Button
          variant="outline"
          size="sm"
          className="mt-4"
          disabled={settings.saving}
          onClick={() => settings.onChange({ disabled: !workflow.disabled })}
        >
          <span className="text-xs">
            {workflow.disabled
              ? t('quibo.shell.workflows.turnOn', 'Turn it on')
              : t('quibo.shell.workflows.turnOff', 'Turn it off')}
          </span>
        </Button>
      ) : null}
      <h2 className="mt-5 mb-1 text-muted-foreground">{t('quibo.shell.workflows.runs', 'Runs')}</h2>
      {runs.length === 0 ? (
        <p>{t('quibo.shell.workflows.noRuns', 'No ticket is in it now.')}</p>
      ) : (
        <ul className="-mx-2 flex flex-col gap-0.5">
          {runs.map((run) => {
            const step = steps[run.index]
            const active = run === shown
            return (
              <li key={run.ticket.key}>
                <button
                  type="button"
                  aria-pressed={active}
                  className={cn(
                    'flex w-full items-start gap-2 rounded-md p-2 text-left outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring',
                    active && 'bg-accent'
                  )}
                  onClick={() => onShow(active ? null : run)}
                >
                  <span
                    aria-hidden
                    className={cn(
                      'mt-1.5 size-1.5 shrink-0 rounded-full bg-current',
                      STATE_TEXT[step ? stepRun(run, step, run.index, t).tone : 'neutral']
                    )}
                  />
                  <span className="min-w-0">
                    <span className="font-medium">{ticketName(run.ticket)}</span> {run.ticket.title}
                    <span className="block text-muted-foreground">
                      {t('quibo.shell.workflows.runAt', '{{step}}, {{at}} of {{all}}', {
                        step: step?.name ?? '',
                        at: run.index + 1,
                        all: steps.length
                      })}
                    </span>
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </aside>
  )
}
