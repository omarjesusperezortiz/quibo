import { useMemo, useState } from 'react'
import type { QuiboOrgSnapshot } from '../../../../shared/quibo/control-room-types'
import type { useNotionTaskList } from '../task-page/notion/use-notion-tasks'
import type { QuiboTaskSource } from './QuiboTaskSourceBar'
import { buildTaskItems } from './quibo-task-items'
import type { useQuiboOrgNotion } from './use-quibo-org-notion'

/** One organisation's tickets from every source it really has, and how each source is doing. */
export function useQuiboTaskList(
  cards: ReturnType<typeof useNotionTaskList>,
  notion: ReturnType<typeof useQuiboOrgNotion>,
  snapshot: QuiboOrgSnapshot | null
) {
  // Search filters the loaded cards. Asking Notion instead would drop every other card meanwhile.
  const [query, setQuery] = useState('')
  const { tasks } = cards
  const fromNotion = notion.showsTasks && !cards.unmapped && !cards.error

  const tickets = snapshot?.tickets
  const items = useMemo(
    () => buildTaskItems(fromNotion ? tasks : [], tickets ?? []),
    [fromNotion, tasks, tickets]
  )

  const notionError = cards.unmapped ? null : cards.error
  const engineError = snapshot?.error ?? null
  const engineFailed =
    snapshot !== null &&
    (!snapshot.online || engineError !== null || Boolean(snapshot.unread?.includes('tickets')))

  const sources: QuiboTaskSource[] = []
  if (notion.showsTasks) {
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
  } else if (notion.unknown && !notion.checking) {
    sources.push({ id: 'notion', detail: null, state: { kind: 'unknown' } })
  }
  sources.push({
    id: 'engine',
    detail: null,
    state: !snapshot
      ? { kind: 'syncing' }
      : engineFailed
        ? { kind: 'error' }
        : { kind: 'synced', at: snapshot.syncedAt }
  })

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
    loading: fromNotion ? cards.loading : !snapshot
  }
}
