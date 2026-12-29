import type React from 'react'
import { useId, useState } from 'react'
import { ArrowDown, ArrowUp, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { useTranslate } from '@/i18n/use-translate'
import {
  changeStep,
  insertStep,
  isAgentStep,
  moveStep,
  placeChange,
  removeStep,
  returnChange,
  returnTargets,
  type QuiboDraftStep
} from './quibo-workflow-draft'
import { QUIBO_SHELL_THEME_VARS } from './quibo-shell-types'
import type { QuiboWorkflowStep } from './quibo-workflow-graph'
import { runsInCloud } from './quibo-workflow-run'
import type { QuiboWorkflowEditor } from './use-quibo-workflow-drafts'

// No name of a step or role has spaces around it, so none can be this one.
const NONE = ' none '

/** The value a person types counts once they leave the field, so half a name never does. */
function NameField({
  id,
  value,
  onCommit
}: {
  id: string
  value: string
  onCommit: (name: string) => void
}): React.JSX.Element {
  const [typed, setTyped] = useState(value)
  const commit = (): void => {
    const name = typed.trim()
    setTyped(name || value)
    if (name && name !== value) {
      onCommit(name)
    }
  }
  return (
    <Input
      id={id}
      autoComplete="off"
      maxLength={100}
      value={typed}
      onChange={(event) => setTyped(event.target.value)}
      onBlur={commit}
      onKeyDown={(event) => {
        if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
          commit()
        }
      }}
    />
  )
}

function Choice({
  label,
  value,
  options,
  onChange
}: {
  label: string
  value: string
  options: { value: string; label: string }[]
  onChange: (value: string) => void
}): React.JSX.Element {
  const id = useId()
  return (
    <div className="space-y-1.5">
      <Label id={id}>{label}</Label>
      <ToggleGroup
        type="single"
        variant="outline"
        size="sm"
        aria-labelledby={id}
        value={value}
        onValueChange={(next) => next && onChange(next)}
      >
        {options.map((option) => (
          <ToggleGroupItem key={option.value} value={option.value}>
            <span className="text-xs">{option.label}</span>
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
    </div>
  )
}

/** Everything about one step that can be changed. Give it the step's id as its key. */
export function QuiboWorkflowStepPanel({
  entry: { id, step },
  editor: { steps, apply },
  roles,
  onSelect
}: {
  entry: QuiboDraftStep
  editor: QuiboWorkflowEditor
  /** Each known role, with its instructions. */
  roles: ReadonlyMap<string, string>
  onSelect: (id: string | null) => void
}): React.JSX.Element {
  const t = useTranslate()
  const field = useId()
  const index = steps.findIndex((other) => other.id === id)
  const agent = isAgentStep(step)
  const cloud = runsInCloud(step)
  const targets = returnTargets(steps, id)
  const change = (next: Partial<QuiboWorkflowStep>, edit?: string): void =>
    apply(changeStep(steps, id, next), edit)
  const setRole = (role: string): void => {
    const untouched = !step.instructions || step.instructions === roles.get(step.role ?? '')
    change({ role, ...(untouched ? { instructions: roles.get(role) || undefined } : {}) })
  }
  const move = (to: number): void => apply(moveStep(steps, id, to))
  return (
    <aside
      data-testid="quibo-workflow-step"
      aria-label={step.name}
      className="w-80 shrink-0 space-y-4 overflow-y-auto border-l border-border p-4 text-xs scrollbar-sleek"
    >
      <div className="flex items-end gap-2">
        <div className="min-w-0 flex-1 space-y-1.5">
          <Label htmlFor={`${field}-name`}>{t('quibo.shell.workflows.stepName', 'Name')}</Label>
          <NameField
            key={step.name}
            id={`${field}-name`}
            value={step.name}
            onCommit={(name) => change({ name })}
          />
        </div>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={t('quibo.shell.workflows.closeStep', 'Close the step')}
          onClick={() => onSelect(null)}
        >
          <X />
        </Button>
      </div>
      {agent ? (
        <>
          <div className="space-y-1.5">
            <Label htmlFor={`${field}-role`}>{t('quibo.shell.workflows.doneBy', 'Done by')}</Label>
            <Select value={step.role ?? ''} onValueChange={setRole}>
              <SelectTrigger id={`${field}-role`} className="w-full">
                <SelectValue
                  placeholder={t('quibo.shell.workflows.chooseAgent', 'Choose an agent')}
                />
              </SelectTrigger>
              <SelectContent className="dark" style={{ ...QUIBO_SHELL_THEME_VARS }}>
                {[...new Set([...roles.keys(), ...(step.role ? [step.role] : [])])].map((role) => (
                  <SelectItem key={role} value={role}>
                    {role}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <Choice
            label={t('quibo.shell.workflows.runsOn', 'Runs on')}
            value={cloud ? 'cloud' : 'computer'}
            options={[
              {
                value: 'computer',
                label: t('quibo.shell.workflows.yourComputer', 'Your computer')
              },
              { value: 'cloud', label: t('quibo.shell.workflows.claudeCloud', 'Claude cloud') }
            ]}
            onChange={(next) => change(placeChange(next === 'cloud'))}
          />
          <div className="space-y-1.5">
            <Label htmlFor={`${field}-instructions`}>
              {t('quibo.shell.workflows.instructions', 'Instructions')}
            </Label>
            <Textarea
              id={`${field}-instructions`}
              rows={7}
              maxLength={20_000}
              value={step.instructions ?? ''}
              onChange={(event) =>
                change({ instructions: event.target.value || undefined }, `${id}:instructions`)
              }
            />
          </div>
          <Choice
            label={t('quibo.shell.workflows.beforeStart', 'Before it starts')}
            value={step.needsApproval ? 'asks' : 'starts'}
            options={[
              { value: 'starts', label: t('quibo.shell.workflows.startsAtOnce', 'Nothing') },
              { value: 'asks', label: t('quibo.shell.workflows.asksFirst', 'It asks you') }
            ]}
            onChange={(next) => change({ needsApproval: next === 'asks' })}
          />
        </>
      ) : null}
      {step.kind === 'person' ? (
        <Choice
          label={t('quibo.shell.workflows.passesWith', 'It goes on with')}
          value={step.passesOn === 'merge' ? 'merge' : 'approval'}
          options={[
            {
              value: 'approval',
              label: t('quibo.shell.workflows.yourApproval', 'Your approval')
            },
            { value: 'merge', label: t('quibo.shell.workflows.theMerge', 'The merge') }
          ]}
          onChange={(next) => change({ passesOn: next === 'merge' ? 'merge' : undefined })}
        />
      ) : null}
      {step.kind === 'check' ? (
        <p className="text-muted-foreground">
          {t(
            'quibo.shell.workflows.checkExplained',
            'It goes on when GitHub’s checks are green, no review thread is open and nobody asks for changes.'
          )}
        </p>
      ) : null}
      {cloud ? (
        <p className="text-muted-foreground">
          {t(
            'quibo.shell.workflows.cloudStops',
            'If it fails, it stops and asks you. A cloud step cannot send the work back.'
          )}
        </p>
      ) : (
        <div className="space-y-1.5">
          <Label htmlFor={`${field}-back`}>
            {step.kind === 'person'
              ? t('quibo.shell.workflows.ifChanges', 'If you ask for changes')
              : t('quibo.shell.workflows.ifFails', 'If it fails')}
          </Label>
          <Select
            value={step.returnsTo ?? NONE}
            onValueChange={(next) => change(returnChange(step, next === NONE ? undefined : next))}
          >
            <SelectTrigger id={`${field}-back`} className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent className="dark" style={{ ...QUIBO_SHELL_THEME_VARS }}>
              <SelectItem value={NONE}>
                {t('quibo.shell.workflows.stopAndAsk', 'Stop and ask me')}
              </SelectItem>
              {[...new Set([...targets, ...(step.returnsTo ? [step.returnsTo] : [])])].map(
                (name) => (
                  <SelectItem key={name} value={name || ' '}>
                    {t('quibo.shell.workflows.backTo', 'Back to {{step}}', { step: name })}
                  </SelectItem>
                )
              )}
            </SelectContent>
          </Select>
        </div>
      )}
      <div className="flex flex-wrap items-center gap-2 border-t border-border pt-4">
        <Button
          variant="outline"
          size="icon-sm"
          aria-label={t('quibo.shell.workflows.moveUp', 'Move up')}
          disabled={index === 0}
          onClick={() => move(index - 1)}
        >
          <ArrowUp />
        </Button>
        <Button
          variant="outline"
          size="icon-sm"
          aria-label={t('quibo.shell.workflows.moveDown', 'Move down')}
          disabled={index === steps.length - 1}
          onClick={() => move(index + 1)}
        >
          <ArrowDown />
        </Button>
        <Button
          variant="outline"
          size="sm"
          onClick={() => {
            const copy = insertStep(steps, index + 1, step)
            apply(copy.list)
            onSelect(copy.id)
          }}
        >
          {t('quibo.shell.workflows.duplicate', 'Duplicate')}
        </Button>
        <Button
          variant="outline"
          size="sm"
          disabled={steps.length === 1}
          onClick={() => {
            apply(removeStep(steps, id))
            onSelect(null)
          }}
        >
          <span className="text-destructive">
            {t('quibo.shell.workflows.removeStep', 'Remove step')}
          </span>
        </Button>
      </div>
    </aside>
  )
}
