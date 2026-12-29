import type React from 'react'
import { memo } from 'react'
import { CircleAlert } from 'lucide-react'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import { formatCompactRelativeTime } from '../task-page/split-list/task-split-list-model'
import { statusDotClass } from '../task-page/split-list/TaskPreviewPane'
import type { NormalizedTaskItem } from '../task-page/split-list/types'
import { externalPullRequestText, QuiboExternalMark } from './QuiboExternalTicket'
import { QuiboHeldTicketMark } from './QuiboHeldTicketMark'
import type { QuiboTaskAttention } from './quibo-task-attention'
import type { QuiboTaskFacts } from './quibo-task-facts'
import { columnClass, type QuiboTaskGrid } from './quibo-task-columns'
import type { QuiboTaskDetails } from './quibo-task-details'
import { QuiboPriorityPill, QuiboTaskCell } from './QuiboTaskCell'
import { QuiboInternalMark } from './QuiboTaskFactsCells'

export type QuiboTaskButtonProps = {
  item: NormalizedTaskItem
  /** Null when the engine has no ticket for it, undefined when that is not known. */
  facts: QuiboTaskFacts | null | undefined
  attention: QuiboTaskAttention | null
  selected: boolean
  /** The one row Tab reaches; the arrows reach the others. */
  tabbable: boolean
  compact: boolean
  grid: QuiboTaskGrid
  details: QuiboTaskDetails | undefined
  /** Its ticket waits for Launch, and `action` is that button. */
  held: boolean
  /** What can be done with it from the list. */
  action: React.ReactNode
  onOpen: (id: string) => void
}

function AttentionMark({ attention }: { attention: QuiboTaskAttention }): React.JSX.Element {
  const t = useTranslate()
  return (
    <span className="inline-flex shrink-0 items-center gap-1 text-2xs font-medium text-destructive">
      <CircleAlert className="size-3" aria-hidden />
      {attention === 'person'
        ? t('quibo.shell.tasks.needsYou', 'Needs you')
        : t('quibo.shell.tasks.ciFailed', 'CI failed')}
    </span>
  )
}

const BUTTON =
  'w-full text-left outline-none transition-colors focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring'

export const QuiboTaskRow = memo(function QuiboTaskRow({
  item,
  facts,
  attention,
  selected,
  tabbable,
  compact,
  grid,
  details,
  held,
  action,
  onOpen
}: QuiboTaskButtonProps): React.JSX.Element {
  const t = useTranslate()
  const { plain, custom } = grid
  const pullRequests = facts?.externalPullRequests
    .map((pullRequest) => externalPullRequestText(pullRequest, t))
    .join(', ')
  return (
    // Rows out of view are not laid out, which keeps several hundred of them fast.
    <div
      data-activity-inbox-key={item.id}
      className={cn(
        'relative [content-visibility:auto]',
        compact ? '[contain-intrinsic-size:auto_31px]' : '[contain-intrinsic-size:auto_41px]'
      )}
    >
      <button
        type="button"
        data-activity-inbox-row-button=""
        data-attention={attention ?? undefined}
        aria-selected={selected}
        tabIndex={tabbable ? 0 : -1}
        onClick={() => onOpen(item.id)}
        style={custom ? { gridTemplateColumns: custom.template } : undefined}
        className={cn(
          BUTTON,
          grid.className,
          'border-b border-border/35',
          compact ? 'py-1.5 text-xs' : 'py-2.5 text-sm',
          attention && 'shadow-[inset_2px_0_0_var(--destructive)]',
          selected ? 'bg-accent/70' : 'hover:bg-muted/40'
        )}
      >
        <span
          className={cn(
            'flex min-w-0 items-center gap-2',
            action && (held ? 'pr-26 @lg:pr-30' : 'pr-34')
          )}
        >
          <span
            className={cn(
              'size-1.5 shrink-0 rounded-full',
              statusDotClass(item.category, item.status)
            )}
          />
          <span
            className={cn(
              'flex min-w-0 gap-2',
              held || facts?.internal || facts?.external
                ? 'flex-col items-start gap-1 @4xl:flex-row @4xl:items-center'
                : 'items-center'
            )}
          >
            <span className="max-w-full truncate font-medium text-foreground">{item.title}</span>
            {attention ? <AttentionMark attention={attention} /> : null}
            {pullRequests ? (
              <span
                className="max-w-full min-w-0 truncate text-2xs text-muted-foreground"
                title={pullRequests}
              >
                {pullRequests}
              </span>
            ) : null}
            {facts?.external ? (
              <span className={cn('flex', !plain && '@4xl:hidden')}>
                <QuiboExternalMark work={facts.external} withPhase />
              </span>
            ) : null}
            {facts?.waitReason ? (
              <span className="max-w-full min-w-0 truncate text-2xs text-muted-foreground">
                {facts.waitReason}
              </span>
            ) : null}
            {facts?.internal ? (
              <span className="flex @4xl:order-first">
                <QuiboInternalMark assignedTo={facts.assignedTo} whoClassName="@4xl:hidden" />
              </span>
            ) : null}
            {held ? (
              <span className={cn(!plain && '@4xl:hidden', facts?.internal && '@max-4xl:hidden')}>
                <QuiboHeldTicketMark />
              </span>
            ) : null}
          </span>
        </span>
        {grid.columns.map((id) => (
          <QuiboTaskCell
            key={id}
            id={id}
            item={item}
            facts={facts}
            details={details}
            className={columnClass(id, grid)}
          />
        ))}
      </button>
      {/* Over the end of the title column: a button cannot hold another. */}
      {action ? (
        <div
          style={custom ? { right: custom.actionRight } : undefined}
          className={cn(
            'absolute inset-y-0 flex items-center',
            held && '@max-lg:[&_button]:w-24',
            !custom && 'right-21 @lg:right-82',
            !custom && !plain && '@4xl:right-157'
          )}
        >
          {action}
        </div>
      ) : null}
    </div>
  )
})

export const QuiboTaskCard = memo(function QuiboTaskCard({
  item,
  facts,
  attention,
  selected,
  tabbable,
  compact,
  held,
  action,
  onOpen
}: Omit<QuiboTaskButtonProps, 'grid' | 'details'>): React.JSX.Element {
  return (
    <li
      data-activity-inbox-key={item.id}
      className="relative [contain-intrinsic-size:auto_76px] [content-visibility:auto]"
    >
      <button
        type="button"
        data-activity-inbox-row-button=""
        data-attention={attention ?? undefined}
        aria-selected={selected}
        tabIndex={tabbable ? 0 : -1}
        onClick={() => onOpen(item.id)}
        className={cn(
          BUTTON,
          'flex flex-col gap-1.5 rounded-md border bg-card px-2.5 text-sm',
          compact ? 'py-1.5' : 'py-2.5',
          action && 'pb-11',
          attention ? 'border-destructive/60' : 'border-border',
          selected ? 'bg-accent' : 'hover:bg-accent/50'
        )}
      >
        <span className="line-clamp-2 font-medium text-foreground">{item.title}</span>
        <span
          className={cn(
            'flex w-full min-w-0 items-center gap-2 text-2xs text-muted-foreground',
            (facts?.internal || facts?.external) && 'flex-wrap gap-y-1'
          )}
        >
          {attention ? <AttentionMark attention={attention} /> : null}
          {facts?.internal ? <QuiboInternalMark assignedTo={facts.assignedTo} /> : null}
          {facts?.external ? <QuiboExternalMark work={facts.external} withPhase /> : null}
          {held ? <QuiboHeldTicketMark /> : null}
          {item.priority ? <QuiboPriorityPill value={item.priority} /> : null}
          <span className="truncate">{item.assignees[0]}</span>
          <span className="ml-auto shrink-0 tabular-nums">
            {formatCompactRelativeTime(item.editedAt)}
          </span>
        </span>
      </button>
      {action ? <div className="absolute bottom-2 left-2.5">{action}</div> : null}
    </li>
  )
})
