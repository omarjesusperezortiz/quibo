import type React from 'react'
import { useId } from 'react'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'
import { useTranslate } from '@/i18n/use-translate'
import { laterSteps, type QuiboDraftStep } from './quibo-workflow-draft'
import type { QuiboWorkflowStep } from './quibo-workflow-graph'
import { QUIBO_SHELL_THEME_VARS } from './quibo-shell-types'
import { DECIDES, decidesText } from './quibo-workflow-step-text'
import { QuiboWorkflowNameField } from './QuiboWorkflowNameField'

// No name of a step has spaces around it, so none can be one of these.
const NEXT = ' next '
const END = ' end '

function SelectField({
  label,
  value,
  placeholder,
  options,
  onChange
}: {
  label: string
  value: string
  placeholder?: string
  options: { value: string; label: string }[]
  onChange: (value: string) => void
}): React.JSX.Element {
  const id = useId()
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger id={id} className="w-full">
          <SelectValue placeholder={placeholder} />
        </SelectTrigger>
        <SelectContent className="dark" style={{ ...QUIBO_SHELL_THEME_VARS }}>
          {options.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  )
}

/** Where the ticket goes after a step: the two ways of a decision, or past some steps. */
export function QuiboWorkflowWaysFields({
  entry: { id, step },
  steps,
  onChange
}: {
  entry: QuiboDraftStep
  steps: readonly QuiboDraftStep[]
  onChange: (change: Partial<QuiboWorkflowStep>) => void
}): React.JSX.Element | null {
  const t = useTranslate()
  const field = useId()
  const { goesTo } = step
  const names = [...new Set([...laterSteps(steps, id), ...(goesTo ? [goesTo] : [])])]
  const targets = [
    ...names.filter(Boolean).map((name) => ({ value: name, label: name })),
    { value: END, label: t('quibo.shell.workflows.endsHere', 'The ticket ends') }
  ]
  const toGoesTo = (value: string): Partial<QuiboWorkflowStep> => ({
    goesTo: value === NEXT ? undefined : value === END ? null : value
  })
  if (step.kind !== 'decision') {
    // Without a decision before it, going past a step would leave that step out for good.
    return goesTo !== undefined || steps.some((other) => other.step.kind === 'decision') ? (
      <SelectField
        label={t('quibo.shell.workflows.thenGoesOn', 'Then it goes on to')}
        value={goesTo === undefined ? NEXT : (goesTo ?? END)}
        options={[
          { value: NEXT, label: t('quibo.shell.workflows.nextStep', 'The next step') },
          ...targets
        ]}
        onChange={(value) => onChange(toGoesTo(value))}
      />
    ) : null
  }
  const [first, second] = step.ways ?? ['Yes', 'No']
  return (
    <>
      <SelectField
        label={t('quibo.shell.workflows.looksAt', 'It looks at')}
        value={step.decides ?? 'agent'}
        options={DECIDES.map((value) => ({ value, label: decidesText(value, t) }))}
        onChange={(decides) =>
          onChange({
            decides,
            ...(decides === 'agent' ? {} : { role: undefined, instructions: undefined })
          })
        }
      />
      <div className="space-y-1.5">
        <Label htmlFor={`${field}-first`}>
          {t('quibo.shell.workflows.firstWay', 'If so, it goes to the next step. Call it')}
        </Label>
        <QuiboWorkflowNameField
          key={first}
          id={`${field}-first`}
          value={first}
          onCommit={(name) => name !== second && onChange({ ways: [name, second] })}
        />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor={`${field}-second`}>
          {t('quibo.shell.workflows.secondWay', 'If not, call it')}
        </Label>
        <QuiboWorkflowNameField
          key={second}
          id={`${field}-second`}
          value={second}
          onCommit={(name) => name !== first && onChange({ ways: [first, name] })}
        />
      </div>
      <SelectField
        label={t('quibo.shell.workflows.wayGoesTo', '“{{way}}” goes to', { way: second })}
        value={goesTo === undefined ? '' : (goesTo ?? END)}
        placeholder={t('quibo.shell.workflows.chooseStep', 'Choose a step')}
        options={targets}
        onChange={(value) => onChange(toGoesTo(value))}
      />
    </>
  )
}
