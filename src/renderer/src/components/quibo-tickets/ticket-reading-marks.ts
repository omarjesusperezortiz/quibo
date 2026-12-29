import { useCallback, useState } from 'react'
import { z } from 'zod'
import { lazyZodSchema } from '../../../../shared/schema/lazy-zod-schema'

const STORAGE_KEY = 'quibo.ticketReadingMarks'
/** Marks of old commits are of no use, so the oldest go first. */
const MAX_MARKS = 500

const SavedSchema = lazyZodSchema(() => z.array(z.string()))

function read(): ReadonlySet<string> {
  try {
    return new Set(SavedSchema.parse(JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? '[]')))
  } catch {
    return new Set()
  }
}

/** What a person already read on this device. */
export function useReadingMarks(): {
  marks: ReadonlySet<string>
  mark: (key: string, isRead: boolean) => void
} {
  const [marks, setMarks] = useState(read)
  const mark = useCallback((key: string, isRead: boolean) => {
    // Read again, so that another window's marks stay.
    const others = [...read()].filter((saved) => saved !== key)
    const next = (isRead ? [...others, key] : others).slice(-MAX_MARKS)
    setMarks(new Set(next))
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
    } catch {
      /* remembered while this is open */
    }
  }, [])
  return { marks, mark }
}
