import { useCallback, useMemo, useState } from 'react'
import type { NotionTask } from '../../../../shared/notion/notion-tasks'
import {
  offeredColumns,
  SOURCE_COLUMNS,
  taskGrid,
  type QuiboTaskColumnId
} from './quibo-task-columns'

const storageKey = (source: string): string => `quibo.tasksColumns.${source}`

/** The columns of one task manager's list, as last chosen on this device. */
export function useQuiboTaskColumns(source: 'notion' | 'quibo', cards: readonly NotionTask[]) {
  const [saved, setSaved] = useState<string | null>(() => {
    try {
      return window.localStorage?.getItem(storageKey(source)) ?? null
    } catch {
      return null
    }
  })
  const offeredIds = offeredColumns(source, cards).join()
  // From the text, not the cards: a poll brings new cards, and must not draw every row again.
  const { offered, grid } = useMemo(() => {
    const ids = SOURCE_COLUMNS[source].filter((id) => offeredIds.split(',').includes(id))
    const chosen = saved === null ? null : ids.filter((id) => saved.split(',').includes(id))
    return { offered: ids, grid: taskGrid(source, ids, chosen) }
  }, [source, offeredIds, saved])

  const save = useCallback(
    (next: string | null) => {
      setSaved(next)
      try {
        if (next === null) {
          window.localStorage?.removeItem(storageKey(source))
        } else {
          window.localStorage?.setItem(storageKey(source), next)
        }
      } catch {
        /* kept until the next start */
      }
    },
    [source]
  )
  const toggle = (id: QuiboTaskColumnId): void => {
    // The saved ones may name columns of cards that are not loaded yet.
    const last: readonly string[] = saved?.split(',') ?? grid.columns
    save((last.includes(id) ? last.filter((column) => column !== id) : [...last, id]).join())
  }
  return { offered, grid, toggle, reset: () => save(null) }
}
