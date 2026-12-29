import { useEffect, useState } from 'react'
import { z } from 'zod'
import { installWindowVisibilityInterval } from '@/lib/window-activity/window-visibility-interval'
import { ticketFolder, type QuiboTicketDocuments } from '../../../../shared/quibo/ticket-spec'
import type { QuiboGetTicketDocumentsArgs } from '../../../../shared/rpc-contract/quibo/control-room-params'
import { lazyZodSchema } from '../../../../shared/schema/lazy-zod-schema'
import { getTicketDocumentsRpc } from '../quibo-tickets/ticket-changes-client'
import type { QuiboComputerOption } from './quibo-shell-types'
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

const PlacesSchema = lazyZodSchema(() =>
  z.array(z.object({ label: z.string(), environmentId: z.string().nullable() }))
)
type Found = Pick<QuiboShownDocuments, 'read' | 'computerName'>

/** The first computer that has the folder, else what the likeliest one said. */
async function findDocuments(
  places: readonly { label: string; environmentId: string | null }[],
  args: QuiboGetTicketDocumentsArgs
): Promise<Found | null> {
  let said: Found | null = null
  for (const { label, environmentId } of places) {
    const read = await getTicketDocumentsRpc(
      environmentId ? { kind: 'environment', environmentId } : { kind: 'local' },
      args
    )
    if (read.status === 'ready') {
      return { read, computerName: label }
    }
    // A computer that could not answer may have it; one without the folder does not.
    if (!said || (said.read.status === 'none' && read.status !== 'none')) {
      said = { read, computerName: label }
    }
  }
  return said
}

/** What agents wrote for a ticket in another tool's folder. Null without one, or while it is read. */
export function useQuiboTicketDocuments(
  ticket: QuiboSourcedTicket | null,
  computers: readonly QuiboComputerOption[]
): QuiboShownDocuments | null {
  const key = ticket?.externalKey ?? null
  const folder = key ? ticketFolder(ticket?.body ?? '', key) : null
  // An engine can be on another computer than its tickets' folders, so the others are asked too.
  const own = ticket?.source?.computerId
  const reachable = computers.filter(({ online, isAllMachines }) => online && !isAllMachines)
  const asks = [
    ...reachable.filter(({ id }) => id === own),
    ...reachable.filter(({ id }) => id !== own)
  ].map(({ label, target }) => ({
    label,
    environmentId: target.kind === 'environment' ? target.environmentId : null
  }))
  const places = JSON.stringify(asks)
  const asked = JSON.stringify([places, folder])
  const [choice, setChoice] = useState<{ asked: string; name: string | null } | null>(null)
  const picked = choice?.asked === asked ? choice.name : null
  const [answer, setAnswer] = useState<{ asked: string; found: Found } | null>(null)

  useEffect(() => {
    if (!folder || !key) {
      return
    }
    let current = true
    const run = (): void => {
      void findDocuments(PlacesSchema.parse(JSON.parse(places)), {
        folder,
        key,
        name: picked
      }).then((found) => {
        if (current && found) {
          // A failed read keeps the document on screen.
          setAnswer((last) =>
            found.read.status !== 'ready' &&
            last?.asked === asked &&
            last.found.read.status === 'ready'
              ? last
              : { asked, found }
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
  }, [asked, places, folder, key, picked])

  return folder && answer?.asked === asked
    ? {
        ...answer.found,
        folder,
        picked,
        pick: (name) => setChoice({ asked, name })
      }
    : null
}
