import type React from 'react'
import {
  Check,
  CircleHelp,
  GitMerge,
  GitPullRequest,
  LoaderCircle,
  Slash,
  UserRound,
  X
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useTranslate, type Translate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import type { QuiboPipelineRow } from './quibo-pipeline-rows'
import { STATE_TEXT, type QuiboStateTone } from './quibo-state-tone'
import { pipelineGapLabel } from './QuiboPipelineCells'
import { ciCell, mergedCell, reviewCell } from './QuiboPipelineRow'

type Checkpoint = {
  icon: React.ReactNode
  /** Null while there is nothing to say; `title` then tells why. */
  label: string | null
  title?: string
  tone?: QuiboStateTone
  filled?: boolean
  url?: string | null
}

export const PIPELINE_CHECKPOINTS = ['pr', 'checks', 'review', 'merged'] as const
type CheckpointId = (typeof PIPELINE_CHECKPOINTS)[number]

export function checkpointHeading(id: CheckpointId, t: Translate): string {
  switch (id) {
    case 'pr':
      return t('quibo.shell.factory.columnPr', 'PR')
    case 'checks':
      return t('quibo.shell.pipeline.columnChecks', 'Checks')
    case 'review':
      return t('quibo.shell.factory.columnReview', 'Review')
    case 'merged':
      return t('quibo.shell.factory.prMerged', 'Merged')
  }
}

/** Nothing there yet, or nobody knows: the two never look the same. */
function missing(gap: Parameters<typeof pipelineGapLabel>[0], t: Translate): Checkpoint {
  const title = pipelineGapLabel(gap, t)
  return gap
    ? { icon: <Slash />, label: null, title }
    : { icon: <CircleHelp />, label: null, title }
}

function pullRequest({ card, prState, prUrl, gaps }: QuiboPipelineRow, t: Translate): Checkpoint {
  if (!card.pr) {
    return missing(gaps.pr, t)
  }
  return {
    icon: <GitPullRequest />,
    label: card.pr.label.replace(/^PR /, ''),
    title:
      mergedCell(prState, t)?.label ?? t('quibo.shell.factory.prStateUnknown', 'State not known'),
    tone: prState === 'open' || prState === 'merged' ? 'active' : undefined,
    url: prUrl
  }
}

function checks({ card, checksUrl, gaps }: QuiboPipelineRow, t: Translate): Checkpoint {
  const label = ciCell(card.ci, t)?.label
  if (!label) {
    return missing(gaps.ci, t)
  }
  const shown = { label, url: checksUrl }
  switch (card.ci) {
    case 'passing':
      return { ...shown, icon: <Check />, tone: 'active', filled: true }
    case 'failing':
      return { ...shown, icon: <X />, tone: 'problem' }
    default:
      return {
        ...shown,
        icon: <LoaderCircle className="animate-spin motion-reduce:animate-none" />
      }
  }
}

function review({ card, prState, prUrl, gaps }: QuiboPipelineRow, t: Translate): Checkpoint {
  const label = reviewCell(card.review, t)?.label
  if (label) {
    const changes = card.review === 'changes'
    return {
      icon: changes ? <X /> : <UserRound />,
      label,
      tone: changes ? 'problem' : card.review === 'approved' ? 'active' : undefined,
      url: prUrl
    }
  }
  if (prState === 'draft') {
    return { icon: <UserRound />, label: t('quibo.shell.factory.prDraft', 'Draft'), url: prUrl }
  }
  return missing(gaps.review, t)
}

function merged({ prState, prUrl, card }: QuiboPipelineRow, t: Translate): Checkpoint {
  if (prState === 'merged') {
    return {
      icon: <GitMerge />,
      label: t('quibo.shell.factory.prMerged', 'Merged'),
      tone: 'background',
      url: prUrl
    }
  }
  if (prState === 'closed') {
    return { icon: <X />, label: t('quibo.shell.factory.prClosed', 'Closed'), url: prUrl }
  }
  return card.pr && prState === null
    ? missing(null, t)
    : {
        icon: <Slash />,
        label: null,
        title: t('quibo.shell.pipeline.notMerged', 'Not merged')
      }
}

const READ = { pr: pullRequest, checks, review, merged }

function CheckpointMark({
  heading,
  point: { icon, label, title, tone, filled, url },
  onOpenUrl
}: {
  heading: string
  point: Checkpoint
  onOpenUrl: (url: string) => void
}): React.JSX.Element {
  const known = label !== null
  const said = [label, title].filter(Boolean).join(', ')
  const content = (
    <>
      <span
        aria-hidden
        className={cn(
          'flex size-7 shrink-0 items-center justify-center rounded-full border bg-background [&_svg]:size-3.5',
          tone ? ['border-current', STATE_TEXT[tone]] : 'border-muted-foreground/50',
          !known && 'border-dashed text-muted-foreground/60 [&_svg]:size-3',
          filled && 'bg-current [&_svg]:text-background'
        )}
      >
        {icon}
      </span>
      <span aria-hidden className={cn('h-4 truncate', tone === 'problem' && STATE_TEXT.problem)}>
        {label}
      </span>
      <span className="sr-only">{`${heading}: ${said}`}</span>
    </>
  )
  const layout = 'relative flex min-w-0 flex-col items-center gap-0.5 text-2xs font-normal'
  return url ? (
    <Button
      variant="link-quiet"
      size="inlineInherit"
      title={title}
      className={cn(layout, 'text-muted-foreground')}
      onClick={() => onOpenUrl(url)}
    >
      {content}
    </Button>
  ) : (
    <span title={title} className={cn(layout, 'text-muted-foreground')}>
      {content}
    </span>
  )
}

/** Pull request, checks, review and merge, in the same place on every row. */
export function QuiboPipelineCheckpoints({
  row,
  onOpenUrl
}: {
  row: QuiboPipelineRow
  onOpenUrl: (url: string) => void
}): React.JSX.Element {
  const t = useTranslate()
  return (
    <div className="relative grid grid-cols-4 pt-2.5">
      <span aria-hidden className="absolute inset-x-[12.5%] top-6 h-px bg-border" />
      {PIPELINE_CHECKPOINTS.map((id) => (
        <CheckpointMark
          key={id}
          heading={checkpointHeading(id, t)}
          point={READ[id](row, t)}
          onOpenUrl={onOpenUrl}
        />
      ))}
    </div>
  )
}
