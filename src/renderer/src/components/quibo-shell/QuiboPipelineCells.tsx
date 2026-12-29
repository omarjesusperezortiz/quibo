import type React from 'react'
import { useTranslate, type Translate } from '@/i18n/use-translate'
import type { QuiboPipelineGaps } from './quibo-pipeline-facts'
import type { PipelineGroupFilter } from './quibo-pipeline-status'
import { NotKnown } from './QuiboUsageTable'

type Gap = QuiboPipelineGaps[keyof QuiboPipelineGaps]

/** What an empty value stands for, in words. */
export function pipelineGapLabel(gap: Gap, t: Translate): string {
  switch (gap) {
    case null:
      return t('quibo.shell.factory.notKnown', 'Not known')
    case 'no-pr':
      return t('quibo.shell.factory.noPullRequest', 'No pull request')
    case 'none':
      return t('quibo.shell.factory.none', 'None')
    case 'no-checks':
      return t('quibo.shell.factory.noChecks', 'No checks')
    case 'skipped':
      return t('quibo.shell.factory.ciSkipped', 'Skipped')
    case 'no-decision':
      return t('quibo.shell.factory.noDecision', 'No decision')
  }
}

export function pipelineGroupLabel(group: PipelineGroupFilter, t: Translate): string {
  switch (group) {
    case 'all':
      return t('quibo.shell.factory.filterAll', 'All')
    case 'running':
      return t('quibo.shell.factory.filterRunning', 'Running')
    case 'needs-review':
      return t('quibo.shell.factory.filterNeedsReview', 'Needs review')
    case 'stuck':
      return t('quibo.shell.factory.filterStuck', 'Stuck')
    case 'merged':
      return t('quibo.shell.factory.filterMerged', 'Merged')
  }
}

/** An empty cell: what is known to be missing, or that it is not known. */
export function PipelineGap({ gap }: { gap: Gap }): React.JSX.Element {
  const t = useTranslate()
  if (!gap) {
    return <NotKnown />
  }
  if (gap === 'no-pr') {
    const label = pipelineGapLabel(gap, t)
    return (
      <span className="text-muted-foreground" title={label}>
        <span aria-hidden>—</span>
        <span className="sr-only">{label}</span>
      </span>
    )
  }
  return <span className="text-muted-foreground">{pipelineGapLabel(gap, t)}</span>
}

export function workflowLabel(name: string, t: Translate): string {
  switch (name) {
    case 'feature':
      return t('quibo.shell.factory.typeFeature', 'Feature')
    case 'bugfix':
      return t('quibo.shell.factory.typeBugfix', 'Bugfix')
    case 'chore':
      return t('quibo.shell.factory.typeChore', 'Chore')
    default:
      return name
  }
}

/** The kind of work, which is the workflow the ticket follows. */
export function WorkflowType({ name }: { name: string | null }): React.JSX.Element {
  const t = useTranslate()
  if (!name) {
    return <PipelineGap gap="none" />
  }
  return (
    <span className="block truncate" title={name}>
      {workflowLabel(name, t)}
    </span>
  )
}
