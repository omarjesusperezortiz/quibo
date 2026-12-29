import { useMemo, useState } from 'react'
import type { QuiboOrgSnapshot } from '../../../../shared/quibo/control-room-types'
import type { useNotionTaskList } from '../task-page/notion/use-notion-tasks'
import type { QuiboTaskSource } from './QuiboTaskSourceBar'
import { buildTaskItems, isEngineTaskId } from './quibo-task-items'
import type { useQuiboOrgNotion } from './use-quibo-org-notion'

/** One organisation's tickets from its Notion or from Quibo, and how that source is doing. */
export function useQuiboTaskList(
  cards: ReturnType<typeof useNotionTaskList>,
  notion: ReturnType<typeof useQuiboOrgNotion>,
  snapshot: QuiboOrgSnapshot | null,
  source: 'notion' | 'quibo'
) {
  // Search filters the loaded cards. Asking Notion instead would drop every other card meanwhile.
  const [query, setQuery] = useState('')
  const { tasks } = cards
  const fromNotion = notion.showsTasks && !cards.unmapped && !cards.error

  const tickets = snapshot?.tickets
  const items = useMemo(
    () =>
      buildTaskItems(fromNotion ? tasks : [], tickets ?? []).filter(
        // A ticket whose card is not in the list stays reachable under Quibo.
        ({ id }) => isEngineTaskId(id) === (source === 'quibo')
      ),
    [fromNotion, tasks, tickets, source]
  )

  const showsNotion = source === 'notion'
  const notionError = cards.unmapped || !showsNotion ? null : cards.error
  const engineError = snapshot?.error ?? null
  const engineFailed =
    snapshot !== null &&
    (!snapshot.online || engineError !== null || Boolean(snapshot.unread?.includes('tickets')))

  const sources: QuiboTaskSource[] = []
  if (showsNotion && notion.showsTasks) {
    sources.push({
      id: 'notion',
      detail: cards.dataSourceName ?? null,
      state: cards.unmapped
        ? { kind: 'no-database' }
        : notionError
          ? { kind: 'error' }
          : cards.loading || cards.loadingMore
            ? { kind: 'syncing' }
            : { kind: 'synced', at: cards.syncedAt }
    })
  } else if (showsNotion && notion.unknown && !notion.checking) {
    sources.push({ id: 'notion', detail: null, state: { kind: 'unknown' } })
  }
  if (!showsNotion) {
    sources.push({
      id: 'engine',
      detail: null,
      state: !snapshot
        ? { kind: 'syncing' }
        : engineFailed
          ? { kind: 'error' }
          : { kind: 'synced', at: snapshot.syncedAt }
    })
  }

  return {
    query,
    setQuery,
    items,
    cards,
    fromNotion,
    sources,
    notionError,
    engineError,
    engineFailed,
    loading: showsNotion ? notion.showsTasks && cards.loading : !snapshot
  }
}
