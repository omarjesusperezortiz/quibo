import { useEffect, useState } from 'react'
import { installWindowVisibilityInterval } from '@/lib/window-activity/window-visibility-interval'
import { ticketFolder, type QuiboTicketDocuments } from '../../../../shared/quibo/ticket-spec'
import { getTicketDocumentsRpc } from '../quibo-tickets/ticket-changes-client'
import type { QuiboSourcedTicket } from './quibo-work-items'

const POLL_MS = 60_000

export type QuiboShownDocuments = {
  read: QuiboTicketDocuments
  folder: string
  /** The computer that was asked for the folder. */
  computerName: string
  /** The document a person chose; null until then. */
  picked: string | null
  pick: (name: string | null) => void
}

/** What agents wrote for a ticket in another tool's folder. Null without one, or while it is read. */
export function useQuiboTicketDocuments(
  ticket: QuiboSourcedTicket | null,
  computerName: string
): QuiboShownDocuments | null {
  const key = ticket?.externalKey ?? null
  const folder = key ? ticketFolder(ticket?.body ?? '', key) : null
  const target = ticket?.source?.target
  const environmentId = target?.kind === 'environment' ? target.environmentId : null
  const asked = JSON.stringify([environmentId, folder])
  const [choice, setChoice] = useState<{ asked: string; name: string | null } | null>(null)
  const picked = choice?.asked === asked ? choice.name : null
  const [answer, setAnswer] = useState<{ asked: string; read: QuiboTicketDocuments } | null>(null)

  useEffect(() => {
    if (!folder || !key) {
      return
    }
    let current = true
    const run = (): void => {
      void getTicketDocumentsRpc(
        environmentId ? { kind: 'environment', environmentId } : { kind: 'local' },
        { folder, key, name: picked }
      ).then((read) => {
        if (current) {
          // A failed read keeps the document on screen.
          setAnswer((last) =>
            read.status === 'unavailable' && last?.asked === asked && last.read.status === 'ready'
              ? last
              : { asked, read }
          )
        }
      })
    }
    run()
    const stop = installWindowVisibilityInterval({
      run,
      intervalMs: POLL_MS,
      slowWhileUnfocused: true
    })
    return () => {
      current = false
      stop()
    }
  }, [asked, environmentId, folder, key, picked])

  return folder && answer?.asked === asked
    ? {
        read: answer.read,
        folder,
        computerName,
        picked,
        pick: (name) => setChoice({ asked, name })
      }
    : null
}
