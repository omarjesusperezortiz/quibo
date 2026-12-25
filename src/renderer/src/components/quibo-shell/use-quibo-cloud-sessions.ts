import { useCallback, useEffect, useMemo, useState } from 'react'
import { installWindowVisibilityInterval } from '@/lib/window-activity/window-visibility-interval'
import type { QuiboCloudSession } from '../../../../shared/quibo/cloud-session'
import { listQuiboCloudSessionsRpc } from './quibo-runtime-client'
import type { QuiboComputerOption } from './quibo-shell-types'

const POLL_MS = 15_000
/** While one is at work, so its state follows within seconds. */
const LIVE_POLL_MS = 5_000
const AT_WORK = new Set(['starting', 'running', 'background', 'waiting'])

export type QuiboCloudSessionsByComputer = Readonly<Record<string, readonly QuiboCloudSession[]>>

/** A session and the computer that launched it, which its actions run on. */
export type QuiboTicketCloudSession = { computer: QuiboComputerOption; session: QuiboCloudSession }

/** Each connected computer's recorded cloud sessions, read while `enabled`. */
export function useQuiboCloudSessions(
  computers: readonly QuiboComputerOption[],
  enabled: boolean
): { cloudSessions: QuiboCloudSessionsByComputer; refreshCloudSessions: () => void } {
  const [reads, setReads] = useState(0)
  const [byComputer, setByComputer] = useState<QuiboCloudSessionsByComputer>({})
  const connected = useMemo(
    () => computers.filter((c) => !c.isAllMachines && c.connection === 'connected'),
    [computers]
  )

  const live = Object.values(byComputer).some((sessions) =>
    sessions.some((session) => session.live && AT_WORK.has(session.live.state))
  )

  useEffect(() => {
    if (!enabled) {
      return
    }
    let stopped = false
    const read = (): void => {
      for (const { id, target } of connected) {
        // A failed read keeps the last list; an older host has no such list to read.
        void listQuiboCloudSessionsRpc(target).then(
          (sessions) => {
            if (!stopped) {
              setByComputer((prev) => ({ ...prev, [id]: sessions }))
            }
          },
          () => {}
        )
      }
    }
    read()
    const uninstall = installWindowVisibilityInterval({
      run: read,
      intervalMs: live ? LIVE_POLL_MS : POLL_MS,
      slowWhileUnfocused: true
    })
    return () => {
      stopped = true
      uninstall()
    }
  }, [connected, enabled, live, reads])

  const cloudSessions = useMemo(
    () => Object.fromEntries(connected.map(({ id }) => [id, byComputer[id] ?? []])),
    [connected, byComputer]
  )
  const refreshCloudSessions = useCallback(() => setReads((count) => count + 1), [])
  return { cloudSessions, refreshCloudSessions }
}
