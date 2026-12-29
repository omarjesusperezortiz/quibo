import type React from 'react'
import { X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { useTranslate } from '@/i18n/use-translate'
import { teamChange } from './quibo-workflow-draft'
import { QUIBO_SHELL_THEME_VARS } from './quibo-shell-types'
import type { QuiboWorkflowStep } from './quibo-workflow-graph'

const MAX_TEAM = 5

/** The other agents of a step, and whether they all work at the same time. */
export function QuiboWorkflowTeamFields({
  step,
  roles,
  onChange
}: {
  step: QuiboWorkflowStep
  /** Each known role, with its instructions. */
  roles: ReadonlyMap<string, string>
  onChange: (change: Partial<QuiboWorkflowStep>) => void
}): React.JSX.Element | null {
  const t = useTranslate()
  const { role, team = [] } = step
  if (!role) {
    return null
  }
  const free = [...roles.keys()].filter(
    (name) => name !== role && !team.some((other) => other.role === name)
  )
  return (
    <div className="space-y-2">
      {team.map((other) => (
        <div
          key={other.role}
          className="flex items-center gap-2 rounded-md border border-border pl-3"
        >
          <span className="min-w-0 flex-1 truncate">{other.role}</span>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={t('quibo.shell.workflows.removeAgent', 'Remove {{agent}}', {
              agent: other.role
            })}
            onClick={() =>
              onChange(
                teamChange(
                  step,
                  team.filter((entry) => entry !== other)
                )
              )
            }
          >
            <X />
          </Button>
        </div>
      ))}
      {free.length > 0 && team.length < MAX_TEAM ? (
        <Select
          // Always empty: a choice adds a row above it.
          value=""
          onValueChange={(name) =>
            onChange(
              teamChange(step, [
                ...team,
                { role: name, ...(roles.get(name) ? { instructions: roles.get(name) } : {}) }
              ])
            )
          }
        >
          <SelectTrigger
            className="w-full"
            aria-label={t('quibo.shell.workflows.addAgent', 'Add an agent')}
          >
            <SelectValue placeholder={t('quibo.shell.workflows.addAgent', 'Add an agent')} />
          </SelectTrigger>
          <SelectContent className="dark" style={{ ...QUIBO_SHELL_THEME_VARS }}>
            {free.map((name) => (
              <SelectItem key={name} value={name}>
                {name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      ) : null}
      {team.length > 0 ? (
        <>
          <ToggleGroup
            type="single"
            variant="outline"
            size="sm"
            aria-label={t('quibo.shell.workflows.howTheyWork', 'How they work')}
            value={step.together ? 'together' : 'turns'}
            onValueChange={(next) =>
              next && onChange({ together: next === 'together' || undefined })
            }
          >
            <ToggleGroupItem value="together">
              <span className="text-xs">
                {t('quibo.shell.workflows.together', 'At the same time')}
              </span>
            </ToggleGroupItem>
            <ToggleGroupItem value="turns">
              <span className="text-xs">
                {t('quibo.shell.workflows.inTurns', 'One after another')}
              </span>
            </ToggleGroupItem>
          </ToggleGroup>
          <p className="text-muted-foreground">
            {t(
              'quibo.shell.workflows.teamExplained',
              '{{agent}} leads them in one session and one workspace.',
              { agent: role }
            )}
          </p>
        </>
      ) : null}
    </div>
  )
}
