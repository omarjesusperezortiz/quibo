import type React from 'react'
import { useMemo, useRef, useState } from 'react'
import { ChevronDown, ChevronRight, RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'
import { useTranslate, type Translate } from '@/i18n/use-translate'
import { useActivityInboxKeyboard } from '../activity/inbox/use-activity-inbox-keyboard'
import { filterPipeline, NO_PIPELINE_FILTER } from './quibo-pipeline-plugin'
import type { QuiboPipelineRow } from './quibo-pipeline-rows'
import { PIPELINE_SECTIONS, type PipelineSection } from './quibo-pipeline-track'
import { countTicketKinds, isHidden } from './quibo-ticket-visibility'
import { workflowLabel } from './QuiboPipelineCells'
import { checkpointHeading, PIPELINE_CHECKPOINTS } from './QuiboPipelineCheckpoints'
import { QuiboPipelineBoardRow } from './QuiboPipelineBoardRow'
import { QuiboPipelineEmpty, QuiboPipelineNotices } from './QuiboPipelineNotices'
import type { QuiboPipelineTabProps } from './QuiboPipelineRuns'
import { INERT_ROW_KEYS } from './QuiboPipelineTable'
import { QuiboStartButton } from './QuiboTicketActions'
import { QuiboTicketFilter } from './QuiboTicketFilter'
import { useQuiboHiddenTickets } from './use-quibo-hidden-tickets'
import { PIPELINE_PAGE_SIZE, useQuiboPipelineList } from './use-quibo-pipeline-list'
import { usePipelineRows } from './use-quibo-pipeline-rows'
import type { QuiboShellState } from './use-quibo-shell-state'

const EVERY_WORKFLOW = '*'

export type QuiboPipelineBoardProps = Omit<QuiboPipelineTabProps, 'state'> & {
  state: QuiboPipelineTabProps['state'] &
    Pick<QuiboShellState, 'busyActionId' | 'actionNotice' | 'launchTicket'>
  initialSearch: string
}

function sectionLabel(section: PipelineSection, t: Translate): string {
  switch (section) {
    case 'needs-you':
      return t('quibo.shell.tasks.needsYou', 'Needs you')
    case 'working':
      return t('quibo.shell.factory.agentWorking', 'Working')
    case 'not-started':
      return t('quibo.shell.pipeline.notStarted', 'Not started')
    case 'finished':
      return t('quibo.shell.ticketFilter.finished', 'Finished')
  }
}

function ColumnHeadings(): React.JSX.Element {
  const t = useTranslate()
  return (
    <div
      aria-hidden
      className="pointer-events-none -mb-7 ml-auto grid w-66 grid-cols-4 text-center text-xs text-muted-foreground @4xl:w-79"
    >
      {PIPELINE_CHECKPOINTS.map((id) => (
        <span key={id} className="truncate">
          {checkpointHeading(id, t)}
        </span>
      ))}
    </div>
  )
}

/** Every ticket of the selected organisation, from every selected computer, as one line each. */
export function QuiboPipelineBoard({
  onOpenUrl,
  onOpenWorkspace,
  onOpenCloudSession,
  drawer,
  initialSearch,
  ...data
}: QuiboPipelineBoardProps): React.JSX.Element {
  const t = useTranslate()
  const { state } = data
  const scrollRef = useRef<HTMLDivElement>(null)
  const listRef = useRef<HTMLDivElement>(null)
  const [search, setSearch] = useState(initialSearch)
  const [workflow, setWorkflow] = useState(EVERY_WORKFLOW)
  const [chosenTab, setChosenTab] = useState<'open' | 'finished' | null>(null)
  const [notStartedChoice, setNotStartedChoice] = useState<boolean | null>(null)
  // The shell keeps the last answer, and only a launch from this list belongs here.
  const [launched, setLaunched] = useState(false)
  const { computers, rows, unknown } = usePipelineRows(data)
  const [hidden, setHidden] = useQuiboHiddenTickets(data.activeOrg)

  const workflows = useMemo(
    () => [...new Set(rows.flatMap(({ workflowName }) => workflowName ?? []))].sort(),
    [rows]
  )
  const found = useMemo(
    () =>
      filterPipeline(rows, { ...NO_PIPELINE_FILTER, search }).filter(
        (row) => workflow === EVERY_WORKFLOW || row.workflowName === workflow
      ),
    [rows, search, workflow]
  )
  const kindCounts = useMemo(() => countTicketKinds(found.map(({ kind }) => kind)), [found])
  const bySection = useMemo(() => {
    const holders = { states: [], holders: hidden.holders }
    const listed = found.filter(({ kind }) => !isHidden(kind, holders))
    const inSection = (section: PipelineSection) => listed.filter((row) => row.section === section)
    const order = ({ group, priority }: QuiboPipelineRow): number =>
      group === 'stuck' ? Infinity : (priority ?? 0)
    return {
      'needs-you': inSection('needs-you').sort((a, b) =>
        order(a) === order(b) ? 0 : order(b) - order(a)
      ),
      working: inSection('working'),
      'not-started': inSection('not-started'),
      finished: inSection('finished')
    }
  }, [found, hidden.holders])

  const active = bySection['needs-you'].length + bySection.working.length
  const openCount = active + bySection['not-started'].length
  const filtered = search.trim() !== '' || workflow !== EVERY_WORKFLOW
  // A search from Costs may be for a ticket that is finished by now.
  const tab =
    chosenTab ??
    (filtered && openCount === 0 && bySection.finished.length > 0 ? 'finished' : 'open')
  const selected = drawer.current?.kind === 'engine' ? drawer.current.key : null
  const showsNotStarted =
    notStartedChoice ??
    (filtered || active === 0 || bySection['not-started'].some(({ key }) => key === selected))
  const listed =
    tab === 'finished'
      ? bySection.finished
      : [
          ...bySection['needs-you'],
          ...bySection.working,
          ...(showsNotStarted ? bySection['not-started'] : [])
        ]
  const list = useQuiboPipelineList(listed, drawer)
  const { shown, hiddenCount, selectedKey } = list
  const orderedKeys = shown.map(({ key }) => key)
  const { onKeyDown, onFocus } = useActivityInboxKeyboard({
    listRef,
    fallbackFocusRef: scrollRef,
    orderedKeys,
    ...INERT_ROW_KEYS
  })
  const sections = PIPELINE_SECTIONS.filter((section) =>
    tab === 'finished' ? section === 'finished' : section !== 'finished'
  )

  const launchButton = (row: QuiboPipelineRow): React.ReactNode => {
    const ticket = row.held && state.workItems.tickets.find(({ key }) => key === row.key)
    if (!ticket) {
      return null
    }
    const computer = computers.find((entry) => entry.computer.id === ticket.source?.computerId)
    return (
      <QuiboStartButton
        ticket={ticket}
        actorRole={computer?.snapshot?.actorRole ?? null}
        state={{
          busyActionId: state.busyActionId,
          launchTicket: (item) => {
            setLaunched(true)
            return state.launchTicket(item)
          }
        }}
      />
    )
  }

  const clearFilters = (): void => {
    setSearch('')
    setWorkflow(EVERY_WORKFLOW)
    setChosenTab(null)
    setHidden({ ...hidden, holders: [] })
  }

  return (
    <div
      ref={scrollRef}
      tabIndex={-1}
      data-testid="quibo-pipeline"
      aria-busy={computers.some((entry) => entry.state === 'loading') || undefined}
      className="@container flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-5 pt-3 pb-5 outline-none scrollbar-sleek"
    >
      <div className="flex flex-wrap items-center gap-2">
        {rows.length > 0 ? (
          <>
            <div
              role="group"
              aria-label={t('quibo.shell.factory.filterLabel', 'Filter by status')}
              className="flex gap-1"
            >
              {(
                [
                  ['open', t('quibo.shell.ticketFilter.open', 'Open'), openCount],
                  ['finished', sectionLabel('finished', t), bySection.finished.length]
                ] as const
              ).map(([id, label, count]) => (
                <Button
                  key={id}
                  size="toolbar"
                  variant={tab === id ? 'secondary' : 'outline'}
                  aria-pressed={tab === id}
                  onClick={() => {
                    setChosenTab(id)
                    drawer.close()
                  }}
                >
                  {label}
                  <span className="text-muted-foreground tabular-nums">{count}</span>
                </Button>
              ))}
            </div>
            <Input
              type="search"
              density="compact"
              className="w-56"
              aria-label={t('quibo.shell.factory.search', 'Search tickets')}
              placeholder={t('quibo.shell.factory.search', 'Search tickets')}
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              onKeyDown={list.onSearchKeyDown}
            />
            {workflows.length > 1 ? (
              <Select value={workflow} onValueChange={setWorkflow}>
                <SelectTrigger
                  size="xs"
                  density="compact"
                  aria-label={t('quibo.shell.pipeline.workflow', 'Workflow')}
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={EVERY_WORKFLOW}>
                    {t('quibo.shell.pipeline.everyWorkflow', 'Every workflow')}
                  </SelectItem>
                  {workflows.map((name) => (
                    <SelectItem key={name} value={name}>
                      {workflowLabel(name, t)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            ) : null}
            <QuiboTicketFilter
              counts={kindCounts}
              hidden={hidden}
              onChange={setHidden}
              holdersOnly
            />
          </>
        ) : null}
        <Button
          variant="outline"
          size="toolbar"
          className="ml-auto"
          onClick={() => void state.refreshAll()}
        >
          <RefreshCw />
          {t('quibo.shell.refresh', 'Refresh')}
        </Button>
      </div>

      <QuiboPipelineNotices kind="board" computers={computers} unknown={unknown} />
      {launched && state.actionNotice ? (
        <p role="status" className="text-xs break-words">
          {state.actionNotice}
        </p>
      ) : null}

      {listed.length > 0 ? (
        <div
          ref={listRef}
          onKeyDown={onKeyDown}
          onFocus={onFocus}
          className="flex shrink-0 flex-col gap-5"
        >
          <ColumnHeadings />
          {sections.map((section) => {
            const all = bySection[section]
            const folds = section === 'not-started'
            const Chevron = showsNotStarted ? ChevronDown : ChevronRight
            const title = (
              <span className="flex items-center gap-1.5 font-semibold">
                {sectionLabel(section, t)}
                <span className="font-normal text-muted-foreground tabular-nums">{all.length}</span>
              </span>
            )
            return all.length > 0 ? (
              <section key={section} data-pipeline-section={section}>
                <h2 className="mb-2 flex h-5 items-center gap-1.5 text-[13px] font-semibold">
                  {folds ? (
                    <Button
                      variant="link-quiet"
                      size="inlineInherit"
                      aria-expanded={showsNotStarted}
                      onClick={() => setNotStartedChoice(!showsNotStarted)}
                    >
                      <Chevron className="size-3.5" />
                      {title}
                    </Button>
                  ) : (
                    title
                  )}
                </h2>
                {folds && !showsNotStarted ? null : (
                  <ul className="flex flex-col gap-2">
                    {shown
                      .filter((row) => row.section === section)
                      .map((row) => (
                        <QuiboPipelineBoardRow
                          key={row.key}
                          row={row}
                          showComputer={computers.length > 1}
                          selected={row.key === selectedKey}
                          launch={launchButton(row)}
                          onOpenTicket={list.openRow}
                          onOpenUrl={onOpenUrl}
                          onOpenWorkspace={onOpenWorkspace}
                          onOpenCloudSession={onOpenCloudSession}
                        />
                      ))}
                  </ul>
                )}
              </section>
            ) : section === 'needs-you' && !filtered ? (
              <p key={section} className="text-xs text-muted-foreground">
                {t('quibo.shell.pipeline.nothingWaits', 'No ticket waits for you.')}
              </p>
            ) : null
          })}
        </div>
      ) : rows.length > 0 && !filtered && hidden.holders.length === 0 ? (
        <p className="m-auto text-sm font-medium">
          {tab === 'finished'
            ? t('quibo.shell.pipeline.noneFinished', 'No finished tickets')
            : t('quibo.shell.pipeline.noneOpen', 'No open tickets')}
        </p>
      ) : (
        <QuiboPipelineEmpty
          kind="board"
          computers={computers}
          rows={rows}
          runs={[]}
          unknown={unknown}
          organisation={data.activeOrg.name}
          onClearFilters={clearFilters}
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
