import type React from 'react'
import { Badge } from '@/components/ui/badge'
import { useTranslate } from '@/i18n/use-translate'
import type { QuiboTaskFacts, QuiboTaskStage } from './quibo-task-facts'
import { externalPhaseLabel, QuiboExternalMark } from './QuiboExternalTicket'
import { QuiboHeldTicketMark } from './QuiboHeldTicketMark'
import { PipelineGap } from './QuiboPipelineCells'
import { pipelinePhaseLabel } from './QuiboPipelineRow'
import { QuiboStatePill } from './QuiboStatePill'
import { externalPhaseTone, phaseTone, type QuiboStateTone } from './quibo-state-tone'
import { NotKnown } from './QuiboUsageTable'
import { standingRoleName } from './use-quibo-standing-sessions'

/** A task without facts is `null` when it has no ticket in the engine, else unknown. */
type CellProps = { facts: QuiboTaskFacts | null | undefined }

function NoTicket(): React.JSX.Element {
  const t = useTranslate()
  const label = t('quibo.shell.tasks.noEngineTicket', 'No ticket in the engine')
  return (
    <span title={label}>
      <span aria-hidden>—</span>
      <span className="sr-only">{label}</span>
    </span>
  )
}

function Stage({ stage }: { stage: QuiboTaskStage }): React.JSX.Element {
  const t = useTranslate()
  if (!stage) {
    return <NotKnown />
  }
  if (stage.kind === 'held') {
    return <QuiboHeldTicketMark />
  }
  if (stage.kind === 'cancelled') {
    return (
      <QuiboStatePill tone="neutral">
        {t('quibo.shell.factory.cancelled', 'Cancelled')}
      </QuiboStatePill>
    )
  }
  return (
    <QuiboStatePill tone={phaseTone(stage.id)}>{pipelinePhaseLabel(stage.id, t)}</QuiboStatePill>
  )
}

export function QuiboTaskStageCell({ facts }: CellProps): React.JSX.Element {
  const t = useTranslate()
  if (facts?.external) {
    const { phase } = facts.external
    return phase === 'unknown' ? (
      <NotKnown />
    ) : (
      <QuiboStatePill tone={externalPhaseTone(phase)}>
        {externalPhaseLabel(phase, t)}
      </QuiboStatePill>
    )
  }
  return facts ? <Stage stage={facts.stage} /> : facts === null ? <NoTicket /> : <NotKnown />
}

/** The agent on it now or before, after the standing agent an internal ticket is for. */
export function QuiboTaskAgentsCell({ facts }: CellProps): React.JSX.Element {
  const t = useTranslate()
  if (!facts) {
    return facts === null ? <NoTicket /> : <NotKnown />
  }
  const { agents, assignedTo, external } = facts
  if (external) {
    return <QuiboExternalMark work={external} />
  }
  const pills: { label: string; tone: QuiboStateTone; title?: string }[] = []
  if (assignedTo) {
    pills.push({ label: standingRoleName(t, assignedTo), tone: 'neutral' })
  }
  if (agents?.kind === 'running' || agents?.kind === 'waiting') {
    pills.push({
      label: agents.role ?? agents.machine,
      title: [agents.role, agents.machine].filter(Boolean).join(' · '),
      tone: agents.kind === 'waiting' ? 'waiting' : 'active'
    })
  } else if (agents?.kind === 'ran') {
    pills.push({
      label: t('quibo.shell.tasks.ranOn', 'Ran on {{computer}}', { computer: agents.machine }),
      tone: 'neutral'
    })
  }
  if (pills.length === 0) {
    return agents ? <PipelineGap gap="none" /> : <NotKnown />
  }
  return (
    <span className="flex min-w-0 gap-1">
      {pills.map(({ label, tone, title = label }) => (
        <QuiboStatePill key={title} tone={tone} title={title} className="shrink">
          {label}
        </QuiboStatePill>
      ))}
    </span>
  )
}

/** `whoClassName` hides who it is for where the Agents column says it. */
export function QuiboInternalMark({
  assignedTo,
  whoClassName
}: Pick<QuiboTaskFacts, 'assignedTo'> & { whoClassName?: string }): React.JSX.Element {
  const t = useTranslate()
  return (
    <Badge variant="compactOutline" className="shrink-0">
      {t('quibo.shell.tasks.internal', 'Internal')}
      {assignedTo ? (
        <span className={whoClassName}>{`· ${standingRoleName(t, assignedTo)}`}</span>
      ) : null}
    </Badge>
  )
}
