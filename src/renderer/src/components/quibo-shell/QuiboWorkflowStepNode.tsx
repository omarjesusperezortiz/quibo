import type React from 'react'
import { Bot, Cloud, GitPullRequest, Split, User } from 'lucide-react'
import { useTranslate, type Translate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import { QuiboStatePill } from './QuiboStatePill'
import { STATE_TEXT } from './quibo-state-tone'
import { decidesText } from './quibo-workflow-step-text'
import { NODE_HEIGHT, NODE_WIDTH, type QuiboWorkflowStep } from './quibo-workflow-graph'
import { runsInCloud, type QuiboStepRun } from './quibo-workflow-run'

function stepKind(step: QuiboWorkflowStep, t: Translate): { icon: typeof Bot; label: string } {
  if (step.kind === 'person') {
    return { icon: User, label: t('quibo.shell.workflows.person', 'Person') }
  }
  if (step.kind === 'check') {
    return { icon: GitPullRequest, label: t('quibo.shell.workflows.check', 'CI and reviews') }
  }
  if (step.kind === 'decision') {
    return { icon: Split, label: decidesText(step.decides, t) }
  }
  return runsInCloud(step)
    ? { icon: Cloud, label: t('quibo.shell.workflows.cloudAgent', 'Claude cloud agent') }
    : { icon: Bot, label: t('quibo.shell.workflows.agent', 'Agent') }
}

/** A merge gate passes on GitHub, so nobody approves it here. */
const waitsForApproval = ({ needsApproval, passesOn }: QuiboWorkflowStep): boolean =>
  needsApproval === true && passesOn !== 'merge'

function wayNotes({ kind, ways, goesTo }: QuiboWorkflowStep, next: string, t: Translate): string[] {
  const end = t('quibo.shell.workflows.ends', 'the end')
  if (kind === 'decision') {
    const [first, second] = ways ?? ['Yes', 'No']
    return [
      `${first} → ${next || end}`,
      `${second} → ${goesTo === undefined ? '?' : (goesTo ?? end)}`
    ]
  }
  return goesTo === undefined
    ? []
    : [t('quibo.shell.workflows.goesOnTo', 'Goes on to: {{step}}', { step: goesTo ?? end })]
}

function stepNotes(step: QuiboWorkflowStep, next: string, t: Translate): string[] {
  const passes =
    step.passesOn === 'merge'
      ? t('quibo.shell.workflows.passesOnMerge', 'Passes when merged')
      : step.verdict && !waitsForApproval(step) && !(step.team && step.returnsTo)
        ? t('quibo.shell.workflows.verdict', 'Ends with pass or fail')
        : null
  const back = !step.returnsTo
    ? null
    : step.kind === 'person'
      ? t('quibo.shell.workflows.rejected', 'If rejected: {{step}}', {
          step: step.returnsTo
        })
      : t('quibo.shell.workflows.failed', 'If it fails: {{step}}', { step: step.returnsTo })
  const together = step.together
    ? t('quibo.shell.workflows.together', 'At the same time')
    : step.team
      ? t('quibo.shell.workflows.inTurns', 'One after another')
      : null
  return [together, passes, back, ...wayNotes(step, next, t)].filter((note) => note !== null)
}

/** One step in the graph. */
export function QuiboWorkflowStepNode({
  step,
  next,
  y,
  run,
  onPress,
  selected,
  dragging = false,
  ...drag
}: {
  step: QuiboWorkflowStep
  /** The name of the step below it, empty for the last. */
  next: string
  y: number
  run: QuiboStepRun | null
  onPress: (() => void) | null
  /** Undefined where steps cannot be selected. */
  selected?: boolean
  dragging?: boolean
} & Pick<
  React.ComponentProps<'li'>,
  'onPointerDown' | 'onPointerMove' | 'onPointerUp' | 'onPointerCancel'
>): React.JSX.Element {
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
      {...drag}
      data-gate={gate || undefined}
      data-step-phase={run?.phase}
      className={cn(
        'absolute left-0 rounded-lg border bg-card',
        border,
        onPress && 'hover:bg-accent',
        selected && 'border-ring ring-1 ring-ring',
        drag.onPointerDown && 'cursor-grab touch-none select-none',
        dragging && 'z-10 cursor-grabbing shadow-lg',
        run?.phase === 'ahead' && 'opacity-60'
      )}
      style={{ top: y, width: NODE_WIDTH, height: NODE_HEIGHT }}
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
          {onPress ? (
            <button
              type="button"
              title={step.name}
              aria-pressed={selected}
              className="truncate outline-none after:absolute after:inset-0 after:rounded-lg focus-visible:after:ring-2 focus-visible:after:ring-ring"
              onClick={onPress}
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
          {step.role
            ? `${label} · ${[step.role, ...(step.team ?? []).map(({ role }) => role)].join(' + ')}`
            : label}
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
            {stepNotes(step, next, t).map((note) => (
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
