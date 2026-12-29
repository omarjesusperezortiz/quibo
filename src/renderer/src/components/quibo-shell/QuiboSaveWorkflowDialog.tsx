import type React from 'react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import { useTranslate } from '@/i18n/use-translate'
import { ticketName } from './quibo-external-ticket'
import { QUIBO_SHELL_THEME_VARS } from './quibo-shell-types'
import { reachableSteps } from './quibo-workflow-draft'
import type { QuiboWorkflowStep } from './quibo-workflow-graph'
import type { QuiboWorkflowRun } from './quibo-workflow-run'
import type { QuiboWorkflowDraft } from './use-quibo-workflow-drafts'

export type QuiboSaveConsequence =
  | { kind: 'asks-less'; step: string }
  | { kind: 'may-skip'; step: string }
  | { kind: 'ticket-stops'; step: string; ticket: string }

/** What a save does that the person may not expect. */
export function saveConsequences(
  { base, steps }: QuiboWorkflowDraft,
  runs: readonly QuiboWorkflowRun[]
): QuiboSaveConsequence[] {
  const asks = steps.flatMap(({ step }) =>
    step.kind === 'person' || step.needsApproval ? [step.name] : []
  )
  const mayPass = (list: readonly QuiboWorkflowStep[]): string[] =>
    list.flatMap(({ name }, index) => (reachableSteps(list, index).has(list.length) ? [name] : []))
  const before = mayPass(base ?? [])
  const after = mayPass(steps.map(({ step }) => step))
  const names = steps.map(({ step }) => step.name)
  return [
    ...(base ?? []).flatMap((step): QuiboSaveConsequence[] =>
      (step.kind === 'person' || step.needsApproval) && !asks.includes(step.name)
        ? [{ kind: 'asks-less', step: step.name }]
        : []
    ),
    ...asks.flatMap((step): QuiboSaveConsequence[] =>
      after.includes(step) && !before.includes(step) ? [{ kind: 'may-skip', step }] : []
    ),
    ...runs.flatMap(({ ticket, index }): QuiboSaveConsequence[] => {
      const at = base?.[index]?.name
      return at && !names.includes(at)
        ? [{ kind: 'ticket-stops', step: at, ticket: ticketName(ticket) }]
        : []
    })
  ]
}

export function QuiboSaveWorkflowDialog({
  consequences,
  onConfirm,
  onClose
}: {
  consequences: readonly QuiboSaveConsequence[]
  onConfirm: () => void
  onClose: () => void
}): React.JSX.Element {
  const t = useTranslate()
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent scrollable className="dark" style={{ ...QUIBO_SHELL_THEME_VARS }}>
        <DialogHeader>
          <DialogTitle>{t('quibo.shell.workflows.confirmSave', 'Save these changes?')}</DialogTitle>
          <DialogDescription>
            {t(
              'quibo.shell.workflows.confirmSaveDescription',
              'An agent that is working now finishes its ticket with the old steps.'
            )}
          </DialogDescription>
        </DialogHeader>
        <ul className="list-disc space-y-1 pl-5 text-sm">
          {consequences.map((consequence) => (
            <li key={JSON.stringify(consequence)}>
              {consequence.kind === 'asks-less'
                ? t('quibo.shell.workflows.asksLess', 'It no longer asks you at “{{step}}”.', {
                    step: consequence.step
                  })
                : consequence.kind === 'may-skip'
                  ? t(
                      'quibo.shell.workflows.maySkip',
                      'A decision can go past “{{step}}”, and then nobody asks you there.',
                      { step: consequence.step }
                    )
                  : t(
                      'quibo.shell.workflows.ticketStops',
                      '{{ticket}} is at “{{step}}”, which is gone. If it stops there, it asks you what to do.',
                      { ticket: consequence.ticket, step: consequence.step }
                    )}
            </li>
          ))}
        </ul>
        <DialogFooter>
          <Button type="button" variant="ghost" onClick={onClose}>
            {t('quibo.shell.tasks.newCancel', 'Cancel')}
          </Button>
          <Button type="button" onClick={onConfirm}>
            {t('quibo.shell.workflows.save', 'Save')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
