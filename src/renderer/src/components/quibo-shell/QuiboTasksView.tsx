import type React from 'react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { LoadingSpinner } from '@/components/ui/LoadingSpinner'
import { useTranslate } from '@/i18n/use-translate'
import type { NotionTask } from '../../../../shared/notion/notion-tasks'
import type { QuiboOrgSnapshot, QuiboOrgSummary } from '../../../../shared/quibo/control-room-types'
import type { RuntimeClientTarget } from '../../../../shared/remote-runtime/host-catalog/runtime-client-target'
import { TaskSplitListToolbar } from '../task-page/split-list/TaskSplitListToolbar'
import type { QuiboAttentionItem } from './quibo-attention-items'
import type { QuiboStandingAgentsReading } from './quibo-internal-ticket-choice'
import { collectTaskAttention } from './quibo-task-attention'
import { collectTaskDetails } from './quibo-task-details'
import { collectTaskFacts } from './quibo-task-facts'
import { engineTaskId, engineTicketId } from './quibo-task-items'
import {
  countTicketKinds,
  isHidden,
  stateOfCategory,
  showsFinished,
  withFinished
} from './quibo-ticket-visibility'
import type { QuiboSourcedTicket, QuiboWorkItems } from './quibo-work-items'
import { newTicketBlocker, QuiboNewTicketDialog } from './QuiboNewTicketDialog'
import { QuiboNotionBar } from './QuiboNotionBars'
import { QuiboNotionSetupDialog } from './QuiboNotionSetup'
import { QuiboTaskBoard, QuiboTaskColumns, QuiboTaskRows } from './QuiboTaskCollection'
import { QuiboTaskColumnsMenu } from './QuiboTaskColumnsMenu'
import { QuiboTaskSourceBar } from './QuiboTaskSourceBar'
import { QuiboTasksToolbarActions } from './QuiboTasksToolbarActions'
import { QuiboTicketFilter } from './QuiboTicketFilter'
import { useQuiboHiddenTickets } from './use-quibo-hidden-tickets'
import type { useQuiboOrgNotion } from './use-quibo-org-notion'
import { useQuiboTaskFilters } from './use-quibo-task-filters'
import { useQuiboTaskActions } from './use-quibo-task-actions'
import { useQuiboTaskColumns } from './use-quibo-task-columns'
import { taskRowButton, useFocusOnOpen, useQuiboTaskKeyboard } from './use-quibo-task-keyboard'
import { useQuiboTaskLayout } from './use-quibo-task-layout'
import { useQuiboTaskList } from './use-quibo-task-list'
import { useQuiboUsage } from './use-quibo-usage'
import type { QuiboShellState } from './use-quibo-shell-state'
import type { QuiboTicketDrawer } from './use-quibo-ticket-drawer'

const NO_CARDS: readonly NotionTask[] = []

export type QuiboTasksViewProps = {
  source: 'notion' | 'quibo'
  sourceSwitch: React.ReactNode
  target: RuntimeClientTarget
  /** Named where an action goes to it, when more than one computer is on screen. */
  targetName?: string
  activeOrg: QuiboOrgSummary | null
  notion: ReturnType<typeof useQuiboOrgNotion>
  snapshot: QuiboOrgSnapshot | null
  workItems: QuiboWorkItems
  attention: readonly QuiboAttentionItem[]
  drawer: QuiboTicketDrawer
  notionCards: Parameters<typeof useQuiboTaskList>[0]
  standingAgents: QuiboStandingAgentsReading
  actions: Pick<QuiboShellState, 'busyActionId' | 'actionNotice' | 'launchTicket'>
  onRefreshEngine: () => Promise<void>
  onOpenInPipeline: (ticket: QuiboSourcedTicket) => void
  onOpenWorkflows: () => void
  onOpenIntegrations: () => void
}

export function QuiboTasksView({
  source,
  sourceSwitch,
  target,
  targetName,
  activeOrg,
  notion,
  snapshot,
  workItems,
  attention: attentionItems,
  drawer,
  notionCards,
  standingAgents,
  actions,
  onRefreshEngine,
  onOpenInPipeline,
  onOpenWorkflows,
  onOpenIntegrations
}: QuiboTasksViewProps): React.JSX.Element {
  const t = useTranslate()
  const orgName = activeOrg?.name ?? ''
  const list = useQuiboTaskList(notionCards, notion, snapshot, source)
  const { cards, fromNotion, items, loading } = list
  const [usageReads, setUsageReads] = useState(0)
  const [layout, setLayout] = useQuiboTaskLayout()
  const shownCards = fromNotion && source === 'notion' ? cards.tasks : NO_CARDS
  const columns = useQuiboTaskColumns(source, shownCards)
  const usage = useQuiboUsage({
    target,
    reachable: columns.grid.columns.includes('cost') && snapshot?.online === true,
    orgName,
    period: 'all',
    refreshCount: usageReads
  })
  const details = useMemo(
    () => collectTaskDetails(shownCards, snapshot?.tickets ?? [], usage),
    [shownCards, snapshot?.tickets, usage]
  )
  const facts = useMemo(
    () => collectTaskFacts(snapshot, fromNotion ? cards.tasks : NO_CARDS),
    [snapshot, fromNotion, cards.tasks]
  )
  const isInternal = useCallback((id: string) => facts.byTaskId.get(id)?.internal === true, [facts])
  const [hidden, setHidden] = useQuiboHiddenTickets(activeOrg)
  const kinds = useMemo(
    () =>
      items.map(({ id, category }) => ({
        state: stateOfCategory(category),
        holder: facts.byTaskId.get(id)?.holder ?? null
      })),
    [items, facts]
  )
  const kindCounts = useMemo(() => countTicketKinds(kinds), [kinds])
  const listed = useMemo(
    () => items.filter((_, index) => !isHidden(kinds[index], hidden)),
    [items, kinds, hidden]
  )
  const setAside = useMemo(
    () =>
      showsFinished(hidden)
        ? []
        : items.filter(
            (_, index) =>
              kinds[index].state === 'finished' &&
              !isHidden(kinds[index], withFinished(hidden, true))
          ),
    [items, kinds, hidden]
  )
  const filters = useQuiboTaskFilters(listed, list.query, layout, isInternal, setAside)
  // The last opened row keeps its mark after the drawer closes.
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [dialog, setDialog] = useState<'notion' | 'new-ticket' | null>(null)
  const listRef = useRef<HTMLDivElement>(null)
  const searchRef = useRef<HTMLInputElement>(null)
  const viewRef = useRef<HTMLDivElement>(null)
  useFocusOnOpen(viewRef)
  const attention = useMemo(
    () =>
      collectTaskAttention(attentionItems, workItems, orgName, fromNotion ? cards.tasks : NO_CARDS),
    [attentionItems, workItems, orgName, fromNotion, cards.tasks]
  )

  const { rowAction, notice } = useQuiboTaskActions({
    target,
    orgName,
    snapshot,
    workItems,
    cards: shownCards,
    facts,
    actions,
    onRefreshEngine,
    onOpenInPipeline,
    onOpenWorkflows
  })

  const openTask = (id: string): void => {
    const card = fromNotion ? cards.tasks.find((task) => task.id === id) : undefined
    setSelectedId(id)
    drawer.open(
      card
        ? { kind: 'notion', task: card, boardName: cards.dataSourceName || `Notion · ${orgName}` }
        : { kind: 'engine-id', id: engineTicketId(id) },
      () => taskRowButton(listRef.current, id),
      (event) => latest.current?.onPanelKey(event)
    )
  }
  const keyboard = useQuiboTaskKeyboard({
    listRef,
    searchRef,
    orderedIds: filters.orderedIds,
    selectedId,
    onOpen: openTask
  })
  // Rows and the open drawer keep one callback, so a poll does not draw every row again.
  const latest = useRef<{
    openTask: typeof openTask
    onPanelKey: typeof keyboard.onPanelKey
  } | null>(null)
  useEffect(() => {
    latest.current = { openTask, onPanelKey: keyboard.onPanelKey }
  })
  const openRow = useCallback((id: string) => latest.current?.openTask(id), [])

  const reload = (): void => {
    if (notion.showsTasks) {
      cards.reload()
      drawer.reload()
    }
    setUsageReads((count) => count + 1)
    void onRefreshEngine()
  }

  const engineProblem = list.engineFailed
    ? (list.engineError ??
      t('quibo.shell.tasks.engineUnread', 'Could not read the tickets of this organisation.'))
    : null
  const problems = [list.notionError, engineProblem].filter((problem) => problem !== null)
  const waiting = loading && (items.length === 0 || (fromNotion && cards.tasks.length === 0))
  const collection = {
    filters,
    attention,
    facts,
    grid: columns.grid,
    details,
    selectedId,
    tabStop: keyboard.tabStop,
    rowAction,
    onOpen: openRow
  }

  return (
    <div
      ref={viewRef}
      data-testid="quibo-tasks-view"
      aria-busy={loading || undefined}
      tabIndex={-1}
      onKeyDown={keyboard.onKeyDown}
      onFocus={keyboard.onFocus}
      className="@container flex min-h-0 flex-1 flex-col overflow-hidden bg-background text-foreground outline-none"
    >
      <QuiboNotionBar
        target={target}
        organisationName={orgName}
        notion={notion}
        unmapped={cards.unmapped}
        onSetUp={() => setDialog('notion')}
      />
      <QuiboTaskSourceBar
        sourceSwitch={sourceSwitch}
        organisationName={orgName}
        sources={list.sources}
        onOpenIntegrations={onOpenIntegrations}
      />
      <TaskSplitListToolbar
        title={t('quibo.shell.nav.tasks', 'Tasks')}
        activeTab={filters.tab}
        onTabChange={filters.setTab}
        tabCounts={filters.tabCounts}
        statusChips={filters.statusChips}
        effectiveStatus={filters.status}
        onStatusChange={filters.setStatus}
        query={list.query}
        onQueryChange={list.setQuery}
        searchRef={searchRef}
        grouped={filters.grouped}
        onToggleGrouped={layout === 'list' ? filters.toggleGrouped : undefined}
        compact={filters.compact}
        onToggleCompact={filters.toggleCompact}
        loading={loading}
        onReload={reload}
        action={
          <>
            <QuiboTicketFilter counts={kindCounts} hidden={hidden} onChange={setHidden} />
            {layout === 'list' ? <QuiboTaskColumnsMenu columns={columns} /> : null}
            <QuiboTasksToolbarActions
              layout={layout}
              onLayoutChange={setLayout}
              onOpenNotion={
                notion.organisationId && notion.status ? () => setDialog('notion') : null
              }
              onNewTicket={() => setDialog('new-ticket')}
              newTicketBlocked={newTicketBlocker(snapshot, t)}
            />
          </>
        }
      />

      {problems.length > 0 ? (
        <div
          role="alert"
          className="flex flex-none items-center justify-between gap-3 border-b border-border/50 px-4 py-2 text-xs text-destructive"
        >
          <span>{problems.join(' ')}</span>
          <Button variant="outline" size="sm" onClick={reload}>
            {t('auto.components.TaskPage.notionRetry', 'Retry')}
          </Button>
        </div>
      ) : null}

      {notice ? (
        <p
          role="status"
          className="flex-none border-b border-border/50 px-4 py-2 text-xs break-words"
        >
          {notice}
        </p>
      ) : null}

      <div ref={listRef} className="min-h-0 flex-1 overflow-auto scrollbar-sleek">
        {waiting ? (
          <div className="divide-y divide-border/40">
            {[0, 1, 2, 3, 4].map((row) => (
              <div key={row} className="px-4 py-3">
                <div className="h-4 w-2/3 animate-pulse rounded bg-muted/70" />
              </div>
            ))}
          </div>
        ) : filters.visible.length === 0 ? (
          problems.length > 0 ? null : (
            <p className="px-4 py-10 text-center text-sm text-muted-foreground">
              {items.length === 0 && !list.query.trim()
                ? source === 'notion' && !notion.showsTasks
                  ? t(
                      'quibo.shell.tasks.notionOff',
                      'Notion tasks are not set up for this organisation.'
                    )
                  : t('quibo.shell.tasks.empty', 'This organisation has no tickets yet.')
                : setAside.length > 0 && listed.length === 0
                  ? t(
                      'quibo.shell.tasks.onlyFinished',
                      'Nothing open. Finished tickets are one press away above.'
                    )
                  : t(
                      'auto.components.TaskPage.splitNoMatches',
                      'No tasks match the current filters.'
                    )}
            </p>
          )
        ) : layout === 'board' ? (
          <QuiboTaskBoard {...collection} />
        ) : (
          <div style={{ minWidth: columns.grid.custom?.minWidth }}>
            <div className="sticky top-0 z-10 bg-background">
              <QuiboTaskColumns sort={filters.sort} sortBy={filters.sortBy} grid={columns.grid} />
            </div>
            <QuiboTaskRows {...collection} />
          </div>
        )}
      </div>

      <div className="flex min-h-8 flex-none items-center justify-between gap-3 border-t border-border/40 bg-muted/20 px-3 py-1 text-2xs text-muted-foreground">
        <span>
          {t('auto.components.TaskPage.splitShownCount', '{{value0}} of {{value1}} tasks', {
            value0: filters.visible.length,
            value1: items.length
          })}
        </span>
        {fromNotion && cards.nextCursor ? (
          <Button variant="outline" size="xs" onClick={cards.loadMore} disabled={cards.loadingMore}>
            {cards.loadingMore ? <LoadingSpinner className="size-3" /> : null}
            {t('auto.components.TaskPage.splitLoadMore', 'Load more')}
          </Button>
        ) : null}
        <span className="hidden @lg:inline">
          {t('quibo.shell.tasks.keyboardHint', '↑/↓ move · / search · Enter open · Esc close')}
        </span>
      </div>

      {dialog === 'notion' && activeOrg && notion.organisationId && notion.status ? (
        <QuiboNotionSetupDialog
          target={target}
          organisationId={notion.organisationId}
          organisationName={activeOrg.name}
          status={notion.status}
          onClose={() => setDialog(null)}
        />
      ) : null}
      {dialog === 'new-ticket' && snapshot ? (
        <QuiboNewTicketDialog
          target={target}
          computerName={targetName}
          snapshot={snapshot}
          standingAgents={standingAgents}
          onRefresh={onRefreshEngine}
          onCreated={(ticketId) => {
            setDialog(null)
            openRow(engineTaskId(ticketId))
          }}
          onClose={() => setDialog(null)}
        />
      ) : null}
    </div>
  )
}
