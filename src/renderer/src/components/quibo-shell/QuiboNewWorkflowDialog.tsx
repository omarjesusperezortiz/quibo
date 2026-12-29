import type React from 'react'
import { useId, useState } from 'react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import { useFieldError, useSubmitAttempt } from '@/components/ui/field-error'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'
import { useTranslate } from '@/i18n/use-translate'
import { QUIBO_SHELL_THEME_VARS } from './quibo-shell-types'
import type { QuiboWorkflow, QuiboWorkflowStep } from './quibo-workflow-graph'
import { newStep } from './quibo-workflow-step-text'

// The engine's workflow names have no spaces around them, so none can be this one.
const EMPTY = ' empty '

/** Names a new workflow and picks what it starts from. Nothing is saved yet. */
export function QuiboNewWorkflowDialog({
  workflows,
  takenNames,
  onCreate,
  onClose
}: {
  workflows: readonly QuiboWorkflow[]
  takenNames: readonly string[]
  onCreate: (name: string, steps: readonly QuiboWorkflowStep[]) => void
  onClose: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const id = useId()
  const [name, setName] = useState('')
  const [from, setFrom] = useState(EMPTY)
  const taken = takenNames.includes(name.trim())
  const wrong = !name.trim() || taken
  const [attempted, setAttempted] = useSubmitAttempt(wrong)
  const field = useFieldError(
    attempted &&
      wrong &&
      (taken
        ? t('quibo.shell.workflows.nameTaken', 'There is already a workflow with this name.')
        : true)
  )
  const submit = (event: React.FormEvent): void => {
    event.preventDefault()
    setAttempted(wrong)
    if (!wrong) {
      onCreate(
        name.trim(),
        workflows.find((workflow) => workflow.name === from)?.steps ?? [newStep('agent')]
      )
    }
  }
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        data-testid="quibo-new-workflow"
        className="dark"
        style={{ ...QUIBO_SHELL_THEME_VARS }}
      >
        <DialogHeader>
          <DialogTitle>{t('quibo.shell.workflows.new', 'New workflow')}</DialogTitle>
          <DialogDescription>
            {t(
              'quibo.shell.workflows.newDescription',
              'It starts as a draft. No ticket can use it until you activate it.'
            )}
          </DialogDescription>
        </DialogHeader>
        <form id={id} className="space-y-4" onSubmit={submit} noValidate>
          <div className="space-y-1.5">
            <Label htmlFor={`${id}-name`}>{t('quibo.shell.workflows.stepName', 'Name')}</Label>
            <Input
              id={`${id}-name`}
              autoFocus
              autoComplete="off"
              maxLength={100}
              value={name}
              onChange={(event) => setName(event.target.value)}
              {...field.props}
            />
            {field.hint}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor={`${id}-from`}>
              {t('quibo.shell.workflows.startFrom', 'Start from')}
            </Label>
            <Select value={from} onValueChange={setFrom}>
              <SelectTrigger id={`${id}-from`} className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={EMPTY}>
                  {t('quibo.shell.workflows.emptyOne', 'An empty one')}
                </SelectItem>
                {workflows.map((workflow) => (
                  <SelectItem key={workflow.name} value={workflow.name}>
                    {t('quibo.shell.workflows.copyOf', 'A copy of {{workflow}}', {
                      workflow: workflow.name
                    })}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </form>
        <DialogFooter>
          <Button type="button" variant="ghost" onClick={onClose}>
            {t('quibo.shell.tasks.newCancel', 'Cancel')}
          </Button>
          <Button type="submit" form={id}>
            {t('quibo.shell.workflows.createDraft', 'Create draft')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
