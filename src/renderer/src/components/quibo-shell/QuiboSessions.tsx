import type React from 'react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { useTranslate } from '@/i18n/use-translate'
import type { QuiboPipelineComputer } from './quibo-pipeline-computers'
import {
  isCloudEntry,
  type QuiboSessionEntry,
  type QuiboSessionList,
  type QuiboSessionTabId
} from './quibo-session-list'
import { QuiboAgentsNote, QuiboAgentsSection } from './QuiboAgentsSection'
import { QuiboSessionRow, type QuiboSessionActions } from './QuiboSessionRow'

const PREVIEW_COUNT = 30
const TABS: readonly QuiboSessionTabId[] = ['open', 'needs-you', 'finished']

function readProblem(computer: QuiboPipelineComputer): 'loading' | 'unread' | null {
  if (computer.state === 'loading') {
    return 'loading'
  }
  const unread = computer.snapshot?.unread ?? []
  return computer.state === 'offline' || unread.includes('claims') || unread.includes('tickets')
    ? 'unread'
    : null
}

function SessionSection({
  testId,
  title,
  note,
  empty,
  entries,
  ...actions
}: {
  testId: string
  title: string
  note?: string
  empty?: string
  entries: readonly QuiboSessionEntry[]
} & QuiboSessionActions): React.JSX.Element | null {
  const t = useTranslate()
  const [showAll, setShowAll] = useState(false)
  if (entries.length === 0 && !empty) {
    return null
  }
  const shown = showAll ? entries : entries.slice(0, PREVIEW_COUNT)
  const hiddenCount = entries.length - shown.length
  return (
    <QuiboAgentsSection
      testId={testId}
      title={title}
      count={entries.length}
      action={note ? <span className="text-xs text-muted-foreground">{note}</span> : null}
    >
      {entries.length === 0 ? (
        <QuiboAgentsNote>{empty}</QuiboAgentsNote>
      ) : (
        <ul className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-card">
          {shown.map((entry) => (
            <QuiboSessionRow key={entry.key} entry={entry} {...actions} />
          ))}
        </ul>
      )}
      {hiddenCount > 0 ? (
        <Button variant="ghost" size="xs" className="self-start" onClick={() => setShowAll(true)}>
          {t('quibo.shell.cloud.showMore', 'Show {{count}} more', { count: hiddenCount })}
        </Button>
      ) : null}
    </QuiboAgentsSection>
  )
}

const sessionsOfTab = (list: QuiboSessionList, tab: QuiboSessionTabId): QuiboSessionEntry[] =>
  ({ open: list.open, 'needs-you': list.needsYou, finished: list.finished })[tab]

export function QuiboSessionTabs({
  list,
  tab,
  onChange
}: {
  list: QuiboSessionList
  tab: QuiboSessionTabId
  onChange: (tab: QuiboSessionTabId) => void
}): React.JSX.Element {
  const t = useTranslate()
  const labels: Record<QuiboSessionTabId, string> = {
    open: t('quibo.shell.ticketFilter.open', 'Open'),
    'needs-you': t('quibo.shell.sessions.needYou', 'Need you'),
    finished: t('quibo.shell.ticketFilter.finished', 'Finished')
  }
  return (
    <ToggleGroup
      type="single"
      variant="outline"
      size="sm"
      value={tab}
      aria-label={t('quibo.shell.sessions.filter', 'Filter sessions')}
      onValueChange={(value) => {
        const next = TABS.find((id) => id === value)
        if (next) {
          onChange(next)
        }
      }}
    >
      {TABS.map((id) => (
        <ToggleGroupItem key={id} value={id}>
          {labels[id]}
          <span className="text-muted-foreground tabular-nums">
            {sessionsOfTab(list, id).length}
          </span>
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  )
}

/** The organisation's sessions by where they run. */
export function QuiboSessions({
  list,
  tab,
  computers,
  ...actions
}: {
  list: QuiboSessionList
  tab: QuiboSessionTabId
  /** The engines asked about the selected organisation. */
  computers: readonly QuiboPipelineComputer[]
} & QuiboSessionActions): React.JSX.Element {
  const t = useTranslate()
  const unread = computers.filter((computer) => readProblem(computer) === 'unread')
  const loading = computers.some((computer) => readProblem(computer) === 'loading')
  const entries = sessionsOfTab(list, tab)
  const none = loading
    ? t('quibo.shell.agents.ticketsLoading', 'Reading tickets…')
    : t('quibo.shell.sessions.none', 'None right now.')
  return (
    <>
      {unread.length > 0 ? (
        <QuiboAgentsNote warning>
          {t(
            'quibo.shell.agents.ticketsUnread',
            'Could not read the engine’s tickets on {{computers}}. Its agents may be missing here.',
            { computers: unread.map(({ name }) => name).join(', ') }
          )}
        </QuiboAgentsNote>
      ) : null}
      <SessionSection
        key={`cloud:${tab}`}
        testId="quibo-sessions-cloud"
        title={t('quibo.shell.sessions.inCloud', 'In Claude cloud')}
        note={t('quibo.shell.sessions.cloudNote', 'Uses none of your CPU')}
        empty={none}
        entries={entries.filter(isCloudEntry)}
        {...actions}
      />
      {tab === 'finished' ? null : (
        <SessionSection
          key={`local:${tab}`}
          testId="quibo-sessions-local"
          title={t('quibo.shell.sessions.onComputers', 'On your computers')}
          note={computers.map(({ name }) => name).join(' · ')}
          empty={none}
          entries={entries.filter((entry) => !isCloudEntry(entry))}
          {...actions}
        />
      )}
      {tab === 'open' ? (
        <SessionSection
          testId="quibo-sessions-idle"
          title={t('quibo.shell.sessions.idle', 'No agent running')}
          entries={list.idle}
          {...actions}
        />
      ) : null}
    </>
  )
}
