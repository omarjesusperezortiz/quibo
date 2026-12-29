import { useState } from 'react'
import type { QuiboOrgSummary } from '../../../../shared/quibo/control-room-types'

export const QUIBO_TASK_SOURCES = ['github', 'linear', 'jira', 'notion', 'quibo'] as const
/** The task manager whose tickets Tasks shows. */
export type QuiboTaskSourceId = (typeof QUIBO_TASK_SOURCES)[number]

const STORAGE_KEY = 'quibo.tasksSource'

function readSource(key: string): QuiboTaskSourceId | null {
  try {
    const saved = window.localStorage?.getItem(key)
    return QUIBO_TASK_SOURCES.find((id) => id === saved) ?? null
  } catch {
    return null
  }
}

/** One choice for each organisation on this device; until then its Notion, or Quibo without one. */
export function useQuiboTaskSource(
  organisation: Pick<QuiboOrgSummary, 'name'> | null,
  hasNotion: boolean
): [QuiboTaskSourceId, (source: QuiboTaskSourceId) => void] {
  const key = `${STORAGE_KEY}:${organisation?.name ?? ''}`
  const [chosen, setChosen] = useState(() => ({ key, source: readSource(key) }))
  if (chosen.key !== key) {
    setChosen({ key, source: readSource(key) })
  }
  const change = (source: QuiboTaskSourceId): void => {
    setChosen({ key, source })
    try {
      window.localStorage?.setItem(key, source)
    } catch {
      /* kept until the next start */
    }
  }
  return [chosen.source ?? (hasNotion ? 'notion' : 'quibo'), change]
}
