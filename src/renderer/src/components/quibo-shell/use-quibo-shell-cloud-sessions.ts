import { useMemo } from 'react'
import { useTranslate } from '@/i18n/use-translate'
import type { QuiboCloudSessionHandlers } from './QuiboCloudSessionActions'
import { teleportCloudSession } from './quibo-cloud-session-actions'
import type { QuiboSectionId } from './quibo-shell-types'
import {
  useQuiboCloudSessions,
  type QuiboCloudSessionsByComputer
} from './use-quibo-cloud-sessions'
import type { QuiboShellState } from './use-quibo-shell-state'

const SHOWS_SESSIONS: ReadonlySet<QuiboSectionId> = new Set(['agents', 'factory', 'workflows'])

/** The cloud sessions of every computer while something shows them, and what a view can do with one. */
export function useQuiboShellCloudSessions(
  { computers, section }: Pick<QuiboShellState, 'computers' | 'section'>,
  ticketOpen: boolean,
  selectSession: Parameters<typeof teleportCloudSession>[2]
): { cloudSessions: QuiboCloudSessionsByComputer; cloudHandlers: QuiboCloudSessionHandlers } {
  const t = useTranslate()
  const { cloudSessions, refreshCloudSessions } = useQuiboCloudSessions(
    computers,
    SHOWS_SESSIONS.has(section) || ticketOpen
  )
  const cloudHandlers = useMemo(
    () => ({
      onTeleport: (...[session, computer]: Parameters<QuiboCloudSessionHandlers['onTeleport']>) =>
        teleportCloudSession(session, computer, selectSession, t),
      onCloudSessionsChanged: refreshCloudSessions
    }),
    [selectSession, refreshCloudSessions, t]
  )
  return { cloudSessions, cloudHandlers }
}
