import type React from 'react'
import { uiDateTimeFormat } from '@/i18n/ui-intl-formatters'
import { useIntlLocale } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import { formatCompactRelativeTime } from '../task-page/split-list/task-split-list-model'
import { priorityBadgeClass, statusDotClass } from '../task-page/split-list/TaskPreviewPane'
import type { NormalizedTaskItem } from '../task-page/split-list/types'
import type { QuiboTaskColumnId } from './quibo-task-columns'
import type { QuiboTaskDetails } from './quibo-task-details'
import type { QuiboTaskFacts } from './quibo-task-facts'
import { QuiboTaskAgentsCell, QuiboTaskStageCell } from './QuiboTaskFactsCells'
import { NotKnown, UsageCost } from './QuiboUsageTable'

const DAY: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric' }
// Notion's own dates have no time, and another time zone would move them a day.
const PLAIN_DAY: Intl.DateTimeFormatOptions = { ...DAY, timeZone: 'UTC' }

export function QuiboPriorityPill({ value }: { value: string }): React.JSX.Element {
  return (
    <span
      className={cn(
        'inline-flex max-w-full items-center rounded-full border px-1.5 py-0.5 text-2xs font-medium',
        priorityBadgeClass(value)
      )}
    >
      <span className="truncate">{value}</span>
    </span>
  )
}

function Day({ value }: { value: string | null | undefined }): React.JSX.Element {
  const intlLocale = useIntlLocale()
  if (!value || Number.isNaN(Date.parse(value))) {
    return <>{value || '—'}</>
  }
  return (
    <>
      {uiDateTimeFormat(value.includes('T') ? DAY : PLAIN_DAY, intlLocale).format(new Date(value))}
    </>
  )
}

export function QuiboTaskCell({
  id,
  item,
  facts,
  details,
  className
}: {
  id: QuiboTaskColumnId
  item: NormalizedTaskItem
  facts: QuiboTaskFacts | null | undefined
  details: QuiboTaskDetails | undefined
  className: string
}): React.JSX.Element {
  const content = (): React.ReactNode => {
    switch (id) {
      case 'stage':
        return <QuiboTaskStageCell facts={facts} />
      case 'agents':
        return <QuiboTaskAgentsCell facts={facts} />
      case 'status':
        return item.status ? (
          <span className="flex min-w-0 items-center gap-1.5">
            <span
              className={cn(
                'size-1.5 shrink-0 rounded-full',
                statusDotClass(item.category, item.status)
              )}
            />
            <span className="truncate">{item.status}</span>
          </span>
        ) : (
          '—'
        )
      case 'priority':
        return item.priority ? <QuiboPriorityPill value={item.priority} /> : '—'
      case 'assignee':
        return item.assignees[0] ?? '—'
      case 'cost':
        return details?.cost ? (
          <UsageCost usage={details.cost} />
        ) : details?.cost === null ? (
          '—'
        ) : (
          <NotKnown />
        )
      case 'created':
        return <Day value={details?.created} />
      case 'due':
        return <Day value={details?.due} />
      case 'edited':
        return formatCompactRelativeTime(item.editedAt)
      case 'workflow':
      case 'type':
      case 'epic':
      case 'sprint':
      case 'points':
        return details?.[id] ?? '—'
    }
  }
  return (
    <span
      className={cn(
        'min-w-0 truncate text-xs text-muted-foreground',
        id === 'edited' && 'text-right text-2xs tabular-nums',
        className
      )}
    >
      {content()}
    </span>
  )
}
