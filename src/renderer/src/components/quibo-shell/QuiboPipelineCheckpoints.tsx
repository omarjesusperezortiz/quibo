import type React from 'react'
import { useState } from 'react'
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
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { useTranslate, type Translate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import type { QuiboPipelineRow } from './quibo-pipeline-rows'
import { mergeablePullRequests, rowPullRequests } from './quibo-row-pull-requests'
import { STATE_TEXT, type QuiboStateTone } from './quibo-state-tone'
import { QuiboMergeDialog, type QuiboMergeTarget } from './QuiboMergeDialog'
import { QUIBO_SHELL_THEME_VARS } from './quibo-shell-types'
import { pipelineGapLabel } from './QuiboPipelineCells'
import { checksLabel, QuiboPipelinePullRequestMenu } from './QuiboPipelinePullRequestMenu'
import { ciCell, mergedCell, reviewCell } from './QuiboPipelineRow'

type Checkpoint = {
  icon: React.ReactNode
  /** Null while there is nothing to say; `title` then tells why. */
  label: string | null
  title?: string
  tone?: QuiboStateTone
  filled?: boolean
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

function pullRequest(row: QuiboPipelineRow, t: Translate): Checkpoint {
  const { card, prState, gaps } = row
  if (!card.pr) {
    return missing(gaps.pr, t)
  }
  const more = [row, ...row.linked].flatMap(rowPullRequests).length - 1
  return {
    icon: <GitPullRequest />,
    label: [card.pr.label.replace(/^PR /, ''), more > 0 ? `+${more}` : '']
      .filter(Boolean)
      .join(' '),
    title:
      mergedCell(prState, t)?.label ?? t('quibo.shell.factory.prStateUnknown', 'State not known'),
    tone: prState === 'open' || prState === 'merged' ? 'active' : undefined
  }
}

function checks(row: QuiboPipelineRow, t: Translate): Checkpoint {
  const { card, gaps } = row
  const label = checksLabel({ ci: card.ci, checks: row.checks }, t)
  if (!label) {
    return missing(gaps.ci, t)
  }
  const shown = { label, title: ciCell(card.ci, t)?.label }
  switch (card.ci) {
    case 'passing':
      return { ...shown, icon: <Check />, tone: 'active', filled: true }
    case 'failing':
      return { ...shown, icon: <X />, tone: 'problem' }
    case 'pending':
    case null:
    case undefined:
      return {
        ...shown,
        icon: <LoaderCircle className="animate-spin motion-reduce:animate-none" />
      }
  }
}

function review({ card, prState, gaps }: QuiboPipelineRow, t: Translate): Checkpoint {
  const label = reviewCell(card.review, t)?.label
  if (label) {
    const changes = card.review === 'changes'
    return {
      icon: changes ? <X /> : <UserRound />,
      label,
      tone: changes ? 'problem' : card.review === 'approved' ? 'active' : undefined
    }
  }
  if (prState === 'draft') {
    return { icon: <UserRound />, label: t('quibo.shell.factory.prDraft', 'Draft') }
  }
  return missing(gaps.review, t)
}

function merged({ prState, card }: QuiboPipelineRow, t: Translate): Checkpoint {
  if (prState === 'merged') {
    return {
      icon: <GitMerge />,
      label: t('quibo.shell.factory.prMerged', 'Merged'),
      tone: 'background'
    }
  }
  if (prState === 'closed') {
    return { icon: <X />, label: t('quibo.shell.factory.prClosed', 'Closed') }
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

/** Opens how the pull request merges, after asking which when there are several. */
function MergeMark({
  pulls,
  onOpenUrl,
  children
}: {
  pulls: readonly QuiboMergeTarget[]
  onOpenUrl: (url: string) => void
  children: React.ReactNode
}): React.JSX.Element {
  const t = useTranslate()
  const [picked, setPicked] = useState<QuiboMergeTarget | null>(null)
  const heading = t('quibo.shell.merge.how', 'How it merges')
  const button = (onClick?: () => void): React.JSX.Element => (
    <Button
      variant="link-quiet"
      size="inlineInherit"
      className="min-w-0"
      title={heading}
      onClick={onClick}
    >
      {children}
      <span className="sr-only">{heading}</span>
    </Button>
  )
  return (
    <>
      {pulls.length === 1 ? (
        button(() => setPicked(pulls[0]))
      ) : (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>{button()}</DropdownMenuTrigger>
          <DropdownMenuContent
            align="center"
            className="dark w-64"
            style={{ ...QUIBO_SHELL_THEME_VARS }}
          >
            <DropdownMenuLabel>{heading}</DropdownMenuLabel>
            {pulls.map((pull) => (
              <DropdownMenuItem key={pull.url} onSelect={() => setPicked(pull)}>
                <span className="font-mono">{pull.label}</span>
                <span className="truncate text-muted-foreground">{pull.repo}</span>
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      )}
      {picked ? (
        <QuiboMergeDialog target={picked} onOpenUrl={onOpenUrl} onClose={() => setPicked(null)} />
      ) : null}
    </>
  )
}

function CheckpointMark({
  id,
  row,
  onOpenUrl
}: {
  id: CheckpointId
  row: QuiboPipelineRow
  onOpenUrl: (url: string) => void
}): React.JSX.Element {
  const t = useTranslate()
  const heading = checkpointHeading(id, t)
  const { icon, label, title, tone, filled } = READ[id](row, t)
  const known = label !== null
  const said = [...new Set([label, title])].filter(Boolean).join(', ')
  const content = (
    <span
      title={title}
      className="relative flex min-w-0 flex-col items-center gap-0.5 text-2xs text-muted-foreground"
    >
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
    </span>
  )
  const toMerge =
    id === 'merged' ? mergeablePullRequests([row, ...row.linked].flatMap(rowPullRequests)) : []
  if (toMerge.length > 0) {
    return (
      <MergeMark pulls={toMerge} onOpenUrl={onOpenUrl}>
        {content}
      </MergeMark>
    )
  }
  return known ? (
    <QuiboPipelinePullRequestMenu
      row={row}
      heading={heading}
      checks={id === 'checks'}
      onOpenUrl={onOpenUrl}
    >
      <Button variant="link-quiet" size="inlineInherit" className="min-w-0">
        {content}
      </Button>
    </QuiboPipelinePullRequestMenu>
  ) : (
    content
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
  return (
    <div className="relative grid grid-cols-4 pt-2.5">
      <span aria-hidden className="absolute inset-x-[12.5%] top-6 h-px bg-border" />
      {PIPELINE_CHECKPOINTS.map((id) => (
        <CheckpointMark key={id} id={id} row={row} onOpenUrl={onOpenUrl} />
      ))}
    </div>
  )
}
