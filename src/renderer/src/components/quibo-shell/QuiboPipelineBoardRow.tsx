import type React from 'react'
import { Button } from '@/components/ui/button'
import { useTranslate, type Translate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import { cloudSessionActivity } from './quibo-cloud-session-status'
import type { QuiboPipelineRow } from './quibo-pipeline-rows'
import { TimeAgo } from './QuiboHealthTables'
import { QuiboExternalMark } from './QuiboExternalTicket'
import { QuiboPipelineActivity } from './QuiboPipelineActivity'
import { WorkflowType } from './QuiboPipelineCells'
import { QuiboPipelineCheckpoints } from './QuiboPipelineCheckpoints'
import type { QuiboPipelineRowActions } from './QuiboPipelineRow'
import { QuiboPipelineRowLinks } from './QuiboPipelineRowLinks'
import { QuiboPipelineTrack } from './QuiboPipelineTrack'
import { formatComputerName } from './QuiboTopBar'

const SOURCES: readonly [RegExp, string][] = [
  [/(^|\.)notion\.(so|com|site)$/, 'Notion'],
  [/^github\.com$/, 'GitHub'],
  [/^linear\.app$/, 'Linear'],
  [/\.atlassian\.net$/, 'Jira']
]

/** Where the ticket comes from; null when its card is somewhere this app does not know. */
function sourceName({
  internal,
  sourceUrl
}: Pick<QuiboPipelineRow, 'internal' | 'sourceUrl'>): string | null {
  if (internal) {
    return 'Quibo'
  }
  const host = sourceUrl && URL.canParse(sourceUrl) ? new URL(sourceUrl).hostname : ''
  return SOURCES.find(([pattern]) => pattern.test(host))?.[1] ?? null
}

function priorityLabel(priority: number | null, t: Translate): string | null {
  if (priority === 2) {
    return t('quibo.shell.pipeline.priorityHigh', 'High')
  }
  return priority !== null && priority >= 3
    ? t('quibo.shell.pipeline.priorityUrgent', 'Urgent')
    : null
}

/** What the ticket waits for, or who works on it and what they do now. */
function Now({ row }: { row: QuiboPipelineRow }): React.JSX.Element | null {
  const t = useTranslate()
  const { card, cloudSession, external, run, section, workspaceId } = row
  if (external) {
    return <QuiboExternalMark work={external} />
  }
  if (section === 'finished') {
    return null
  }
  const last = cloudSession?.live ? cloudSessionActivity(cloudSession, t).at(-1) : null
  const lastText = last && [last.text, last.detail].filter(Boolean).join(': ')
  if (section === 'needs-you') {
    const text = card.needsHuman
      ? card.reason ||
        (row.group === 'stuck'
          ? t('quibo.shell.factory.stuckNoReason', 'The engine gave no reason.')
          : t('quibo.shell.pipeline.waitsForApproval', 'Waits for your approval'))
      : lastText
    return (
      <span className="truncate text-foreground" title={text || undefined}>
        {text}
      </span>
    )
  }
  if (section === 'not-started') {
    const text = row.held
      ? t('quibo.shell.heldTicket', 'Waiting for Launch')
      : row.waitReason || t('quibo.shell.factory.phaseQueued', 'Queued')
    return (
      <span className="truncate" title={text}>
        {text}
      </span>
    )
  }
  const who = run
    ? t('quibo.shell.pipeline.agentOn', '{{agent}} on {{computer}}', {
        agent: run.role || t('quibo.shell.session.agent', 'Agent'),
        computer: formatComputerName(run.machineName)
      })
    : cloudSession?.live
      ? t('quibo.shell.pipeline.inCloud', 'Claude cloud')
      : null
  return (
    <>
      {who ? <span className="max-w-[60%] shrink-0 truncate">{who}</span> : null}
      {workspaceId && (run || !row.waitReason) ? (
        <QuiboPipelineActivity
          workspaceId={workspaceId}
          lastActivityAt={row.lastActivityAt}
          className="mt-0 text-xs"
        />
      ) : lastText ? (
        <span className="truncate" title={lastText}>
          {lastText}
        </span>
      ) : row.waitReason ? (
        <span className="truncate" title={row.waitReason}>
          {row.waitReason}
        </span>
      ) : null}
    </>
  )
}

/** One ticket: what it is, its steps on a line, and how far its pull request got. */
export function QuiboPipelineBoardRow({
  row,
  showComputer,
  selected,
  launch,
  onOpenTicket,
  ...actions
}: QuiboPipelineRowActions & {
  row: QuiboPipelineRow
  showComputer: boolean
  /** Its ticket is open. */
  selected: boolean
  /** The Launch button of a ticket that waits for it. */
  launch: React.ReactNode
  onOpenTicket: (row: QuiboPipelineRow) => void
}): React.JSX.Element {
  const t = useTranslate()
  const { card } = row
  const source = sourceName(row)
  const priority = priorityLabel(row.priority, t)
  return (
    <li
      data-testid="quibo-pipeline-row"
      data-activity-inbox-key={row.key}
      aria-current={selected || undefined}
      className="group/row grid cursor-pointer grid-cols-[minmax(0,1fr)_264px] items-start @4xl:grid-cols-[minmax(0,1fr)_316px]"
      onClick={(event) => {
        // The title's button is the keyboard's way in; the other buttons keep their own action.
        const { target, currentTarget } = event
        // A click in a dialog opened from the row also bubbles up here.
        if (
          target instanceof Element &&
          currentTarget.contains(target) &&
          !target.closest('button')
        ) {
          onOpenTicket(row)
        }
      }}
    >
      <div
        className={cn(
          'grid min-h-15 items-center gap-x-5 gap-y-1 rounded-[10px] border bg-card px-3.5 py-1.5 group-hover/row:bg-accent/60 group-has-[[data-pipeline-ticket]:focus-visible]/row:ring-2 group-has-[[data-pipeline-ticket]:focus-visible]/row:ring-ring group-aria-[current=true]/row:border-muted-foreground group-aria-[current=true]/row:bg-accent @4xl:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]',
          row.section === 'needs-you' && 'border-muted-foreground/50'
        )}
      >
        <div className="flex min-w-0 flex-col items-start gap-0.5">
          <div className="flex h-5 w-full min-w-0 items-center gap-2 text-xs whitespace-nowrap text-muted-foreground">
            <span className="shrink-0 font-mono text-foreground">{card.id}</span>
            {source ? <span className="shrink-0">{source}</span> : null}
            {priority ? <span className="shrink-0 text-destructive">{priority}</span> : null}
            {row.workflowName ? (
              <span className="min-w-0">
                <WorkflowType name={row.workflowName} />
              </span>
            ) : null}
            {showComputer && row.computerName ? (
              <span className="min-w-0 truncate">{formatComputerName(row.computerName)}</span>
            ) : null}
            {row.createdAt ? (
              <span className="shrink-0">
                <TimeAgo at={row.createdAt} />
              </span>
            ) : null}
            <span className="-my-1 ml-auto flex shrink-0 items-center opacity-0 group-focus-within/row:opacity-100 group-hover/row:opacity-100 group-aria-[current=true]/row:opacity-100">
              <QuiboPipelineRowLinks row={row} {...actions} />
            </span>
          </div>
          <Button
            variant="link-quiet"
            size="inlineInherit"
            className="max-w-full min-w-0"
            title={card.title}
            data-pipeline-ticket={row.key}
            data-activity-inbox-row-button=""
            onClick={() => onOpenTicket(row)}
          >
            <span className="truncate text-[13px] font-medium">{card.title}</span>
          </Button>
        </div>
        <div className="flex min-w-0 flex-col gap-0.5">
          {row.section === 'not-started' ? null : <QuiboPipelineTrack row={row} />}
          <div className="flex min-w-0 items-center gap-2 text-xs text-muted-foreground empty:hidden">
            <Now row={row} />
          </div>
        </div>
      </div>
      {launch ? (
        <div className="flex h-15 items-center justify-center">{launch}</div>
      ) : row.section === 'not-started' ? null : (
        <QuiboPipelineCheckpoints row={row} onOpenUrl={actions.onOpenUrl} />
      )}
    </li>
  )
}
