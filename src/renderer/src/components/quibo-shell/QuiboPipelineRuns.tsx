import type React from 'react'
import { useMemo, useRef, useState } from 'react'
import { RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useTranslate } from '@/i18n/use-translate'
import { filterPipeline, NO_PIPELINE_FILTER } from './quibo-pipeline-plugin'
import {
  countPipelineGroups,
  PIPELINE_GROUPS,
  type PipelineGroupFilter
} from './quibo-pipeline-status'
import { pipelineGroupLabel } from './QuiboPipelineCells'
import { QuiboPipelineEmpty, QuiboPipelineNotices } from './QuiboPipelineNotices'
import { QuiboPipelineStuckBanner } from './QuiboPipelineStuckBanner'
import type { QuiboPipelineRowActions } from './QuiboPipelineRow'
import { QuiboPipelineTable } from './QuiboPipelineTable'
import { PIPELINE_PAGE_SIZE, useQuiboPipelineList } from './use-quibo-pipeline-list'
import { usePipelineRows, type QuiboPipelineData } from './use-quibo-pipeline-rows'
import type { QuiboShellState } from './use-quibo-shell-state'
import type { QuiboTicketDrawer } from './use-quibo-ticket-drawer'

const NO_FILTER: { group: PipelineGroupFilter; search: string } = { group: 'all', search: '' }

export type QuiboPipelineTabProps = QuiboPipelineRowActions &
  QuiboPipelineData & {
    state: Pick<QuiboShellState, 'refreshAll'>
    drawer: QuiboTicketDrawer
  }

/** One row per ticket an agent of the selected organisation holds, on every selected computer. */
export function QuiboPipelineRuns({
  onOpenUrl,
  onOpenWorkspace,
  onOpenCloudSession,
  drawer,
  ...data
}: QuiboPipelineTabProps): React.JSX.Element {
  const t = useTranslate()
  const scrollRef = useRef<HTMLDivElement>(null)
  const [filter, setFilter] = useState(NO_FILTER)
  const { computers, rows: tickets, unknown } = usePipelineRows(data)
  const rows = useMemo(() => tickets.filter(({ run }) => run !== null), [tickets])
  const found = useMemo(
    () => filterPipeline(rows, { ...NO_PIPELINE_FILTER, search: filter.search }),
    [rows, filter.search]
  )
  const matching = useMemo(
    () => (filter.group === 'all' ? found : found.filter(({ group }) => group === filter.group)),
    [found, filter.group]
  )
  const counts = useMemo(() => countPipelineGroups(found), [found])
  const stuck = useMemo(() => rows.filter(({ group }) => group === 'stuck'), [rows])
  // Merged work has no run, but an agent can still hold its ticket.
  const groups = PIPELINE_GROUPS.filter(
    (group) => group !== 'merged' || counts.merged > 0 || filter.group === group
  )
  const list = useQuiboPipelineList(matching, drawer)
  const { shown, hiddenCount } = list

  return (
    <div
      ref={scrollRef}
      tabIndex={-1}
      data-testid="quibo-pipeline"
      aria-busy={computers.some(({ state }) => state === 'loading') || undefined}
      className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-5 pt-3 pb-5 outline-none scrollbar-sleek"
    >
      <div className="flex flex-wrap items-center gap-2">
        {rows.length > 0 ? (
          <>
            <div
              role="group"
              aria-label={t('quibo.shell.factory.filterLabel', 'Filter by status')}
              className="flex flex-wrap gap-1"
            >
              {(['all', ...groups] as const).map((group) => (
                <Button
                  key={group}
                  size="toolbar"
                  variant={filter.group === group ? 'secondary' : 'outline'}
                  aria-pressed={filter.group === group}
                  onClick={() => setFilter({ ...filter, group })}
                >
                  {pipelineGroupLabel(group, t)}
                  <span className="text-muted-foreground tabular-nums">{counts[group]}</span>
                </Button>
              ))}
            </div>
            <Input
              type="search"
              density="compact"
              className="w-56"
              aria-label={t('quibo.shell.factory.search', 'Search tickets')}
              placeholder={t('quibo.shell.factory.search', 'Search tickets')}
              value={filter.search}
              onChange={(event) => setFilter({ ...filter, search: event.target.value })}
              onKeyDown={list.onSearchKeyDown}
            />
            <span className="text-xs text-muted-foreground">
              {t('quibo.shell.factory.count', '{{shown}} of {{total}}', {
                shown: matching.length,
                total: rows.length
              })}
            </span>
          </>
        ) : null}
        <Button
          variant="outline"
          size="toolbar"
          className="ml-auto"
          onClick={() => void data.state.refreshAll()}
        >
          <RefreshCw />
          {t('quibo.shell.refresh', 'Refresh')}
        </Button>
      </div>

      <p className="text-xs text-muted-foreground">
        {t(
          'quibo.shell.factory.runsHint',
          'Tickets an agent holds now. Run age counts from when the agent took the ticket.'
        )}
      </p>
      <QuiboPipelineNotices kind="runs" computers={computers} unknown={unknown} />
      <QuiboPipelineStuckBanner
        rows={stuck}
        showComputer={computers.length > 1}
        onOpenTicket={list.openFromElsewhere}
        onShowAll={() => setFilter({ group: 'stuck', search: '' })}
      />

      {shown.length > 0 ? (
        <QuiboPipelineTable
          rows={shown}
          showComputer={computers.length > 1}
          selectedKey={list.selectedKey}
          fallbackFocusRef={scrollRef}
          onOpenUrl={onOpenUrl}
          onOpenWorkspace={onOpenWorkspace}
          onOpenCloudSession={onOpenCloudSession}
          onOpenTicket={list.openRow}
        />
      ) : (
        <QuiboPipelineEmpty
          kind="runs"
          computers={computers}
          rows={rows}
          runs={rows}
          unknown={unknown}
          organisation={data.activeOrg.name}
          onClearFilters={() => setFilter(NO_FILTER)}
        />
      )}
      {hiddenCount > 0 ? (
        <Button variant="ghost" size="sm" className="self-start" onClick={list.showMore}>
          {t('quibo.shell.cloud.showMore', 'Show {{count}} more', {
            count: Math.min(hiddenCount, PIPELINE_PAGE_SIZE)
          })}
        </Button>
      ) : null}
    </div>
  )
}
