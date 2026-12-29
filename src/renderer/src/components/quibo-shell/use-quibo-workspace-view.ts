import { useCallback, useEffect, useRef, useState } from 'react'
import { activateAndRevealWorkspaceWithOutcome } from '@/lib/workspace/activation/worktree-activation'
import { useAppStore } from '@/store'
import { appStoreActions } from '@/store/actions'
import { findKnownWorktreeById } from '@/store/slices/worktrees/listing/detected-worktree-meta'
import { subscribeAppStoreKeys, useAppStoreKey } from '@/store/use-app-store-keys'
import { LOCAL_EXECUTION_HOST_ID } from '../../../../shared/execution-host/execution-host'
import { computerIdOfHost, type QuiboComputerSession } from './quibo-computer-sessions'
import { keepAutomationsOnClose, sectionToTopLevelView } from './quibo-section-view'
import type { QuiboShellState } from './use-quibo-shell-state'

/** `seed: false` is for a caller that opens its own terminal there. */
export type QuiboOpenSessionOptions = { seed?: boolean }

function activeWorkspaceComputerId(worktreeId: string): string {
  const store = useAppStore.getState()
  const hostId =
    store.activeWorkspaceExecutionHostId ?? findKnownWorktreeById(store, worktreeId)?.hostId
  return computerIdOfHost(hostId ?? LOCAL_EXECUTION_HOST_ID)
}

/** Names the computer only for a remote one: Orca keeps no host for this computer's workspaces. */
export function showWorkspace(
  id: string,
  session: QuiboComputerSession | undefined,
  { seed = true }: QuiboOpenSessionOptions = {}
): void {
  const hostId = session?.hostId === LOCAL_EXECUTION_HOST_ID ? undefined : session?.hostId
  appStoreActions.setActiveWorktree(id, hostId)
  // A workspace with no tabs shows nothing at all, so it gets a terminal as from Orca's sidebar.
  if (seed && useAppStore.getState().reconcileWorktreeTabModel(id).renderableTabCount === 0) {
    activateAndRevealWorkspaceWithOutcome(id, {
      executionHostId: hostId,
      revealInSidebar: false,
      clearSidebarFilters: false
    })
  }
}

type TabsState = Pick<ReturnType<typeof useAppStore.getState>, 'unifiedTabsByWorktree'>

function tabCount(state: TabsState, worktreeId: string): number {
  return state.unifiedTabsByWorktree?.[worktreeId]?.length ?? 0
}

/** The open workspace when it just lost its last tab: a CLI close leaves it selected and blank. */
function lostLastTab(
  previous: TabsState & { activeWorktreeId: string | null },
  next: TabsState & { activeWorktreeId: string | null }
): string | null {
  const id = next.activeWorktreeId
  return id && id === previous.activeWorktreeId && tabCount(previous, id) && !tabCount(next, id)
    ? id
    : null
}

function runMarked(marker: { current: boolean }, change: () => void): void {
  marker.current = true
  try {
    change()
  } finally {
    marker.current = false
  }
}

export type QuiboWorkspaceView = {
  /** Agents shows one terminal or chat instead of its lists. */
  sessionOpen: boolean
  openSession: (worktreeId: string, options?: QuiboOpenSessionOptions) => void
  /** Shows the workspace Orca has open. */
  showSession: () => void
  showList: () => void
}

/**
 * Keeps Orca's view, Quibo's section and the Agents pane together, both ways, and is the only one
 * to write that view: a section shows its Orca view, and a terminal revealed from outside
 * (`quibo terminal switch`, a notification, a new workspace) opens Agents on it.
 */
export function useQuiboWorkspaceView(
  {
    section,
    setSection,
    activeComputer,
    computers,
    selectComputer
  }: Pick<
    QuiboShellState,
    'section' | 'setSection' | 'activeComputer' | 'computers' | 'selectComputer'
  >,
  sessions: readonly QuiboComputerSession[],
  {
    agentsVisible,
    settingsOpen,
    botChatOpen
  }: {
    agentsVisible: boolean
    settingsOpen: boolean
    /** The open workspace is a bot's chat, which every computer's lists show. */
    botChatOpen: boolean
  }
): QuiboWorkspaceView {
  const activeWorktreeId = useAppStoreKey('activeWorktreeId')
  // Loading the saved settings replaces Orca's view, so the section shows its own again.
  const viewRestored = useAppStoreKey('persistedUIReady')
  const inAgents = section === 'agents'
  const [sessionOpen, setSessionOpen] = useState(false)
  /** The computer this hook moves to for the open terminal; any other move starts on the lists. */
  const [followedTo, setFollowedTo] = useState<string | null>(null)
  const [shown, setShown] = useState({ inAgents, computerId: activeComputer.id })
  if (shown.inAgents !== inAgents || shown.computerId !== activeComputer.id) {
    setShown({ inAgents, computerId: activeComputer.id })
    setFollowedTo(null)
    if (!inAgents || (shown.inAgents && followedTo !== activeComputer.id)) {
      setSessionOpen(false)
    }
  }

  /** This hook's own store writes, which must not read as a reveal. */
  const writingRef = useRef(false)
  /** The open terminal may be on another computer than the selected one. */
  const ownerPendingRef = useRef(false)
  const inAgentsRef = useRef(inAgents)
  useEffect(() => {
    inAgentsRef.current = inAgents
  }, [inAgents])
  const write = useCallback((change: () => void) => runMarked(writingRef, change), [])
  const reveal = useCallback(() => {
    ownerPendingRef.current = true
    setSessionOpen(true)
    setSection('agents')
  }, [setSection])

  useEffect(() => {
    let previous = useAppStore.getState()
    /** Revealed before the saved session loaded, which can deselect it again. */
    let revealedEarly: string | null = null
    return subscribeAppStoreKeys(
      [
        'activeView',
        'activeWorktreeId',
        'persistedUIReady',
        'unifiedTabsByWorktree',
        'workspaceSessionReady'
      ],
      () => {
        const next = useAppStore.getState()
        const revealed =
          next.activeView === 'terminal' &&
          next.activeWorktreeId !== null &&
          // Restoring the last session at start is no reveal: it selects a workspace, not the view.
          previous.persistedUIReady &&
          (previous.activeView !== 'terminal' ||
            (next.workspaceSessionReady &&
              inAgentsRef.current &&
              previous.activeWorktreeId !== next.activeWorktreeId))
        // Closing the last tab leaves Orca with no workspace, and the session with nothing to show.
        const closed = previous.activeWorktreeId !== null && next.activeWorktreeId === null
        const emptied = lostLastTab(previous, next)
        const sessionLoaded = !previous.workspaceSessionReady && next.workspaceSessionReady
        previous = next
        if (writingRef.current) {
          return
        }
        if (revealed && !next.workspaceSessionReady) {
          revealedEarly = next.activeWorktreeId
        }
        if (sessionLoaded && revealedEarly) {
          const early = revealedEarly
          revealedEarly = null
          if (next.activeWorktreeId !== early && tabCount(next, early) > 0) {
            write(() => appStoreActions.setActiveWorktree(early))
          } else if (next.activeWorktreeId === null) {
            setSessionOpen(false)
          }
        } else if (revealed) {
          reveal()
        } else if (closed && !(revealedEarly && !next.workspaceSessionReady)) {
          setSessionOpen(false)
        } else if (emptied) {
          // A tab that is being replaced is back by the next turn.
          setTimeout(() => {
            if (tabCount(useAppStore.getState(), emptied) === 0) {
              setSessionOpen(false)
            }
          })
        }
      }
    )
  }, [reveal, write])

  // Terminal shortcuts act on Orca's terminal view, so it is on only while a terminal shows.
  useEffect(() => {
    // Orca's view stays on Settings while its window is open; closing runs this again.
    if (settingsOpen) {
      return
    }
    if (section === 'automations') {
      keepAutomationsOnClose()
    }
    write(() =>
      appStoreActions.setActiveView(
        inAgents && !(agentsVisible && sessionOpen) ? 'activity' : sectionToTopLevelView(section)
      )
    )
  }, [agentsVisible, inAgents, sessionOpen, settingsOpen, viewRestored, section, write])

  useEffect(() => {
    if (!inAgents || !sessionOpen || sessions.some(({ id }) => id === activeWorktreeId)) {
      ownerPendingRef.current = false
      return
    }
    if (activeWorktreeId === null || botChatOpen || !ownerPendingRef.current) {
      return
    }
    const owner = activeWorkspaceComputerId(activeWorktreeId)
    if (
      !activeComputer.isAllMachines &&
      owner !== activeComputer.id &&
      computers.some(({ id }) => id === owner)
    ) {
      setFollowedTo(owner)
      selectComputer(owner)
    }
  }, [
    inAgents,
    sessionOpen,
    sessions,
    activeWorktreeId,
    botChatOpen,
    activeComputer,
    computers,
    selectComputer
  ])

  const openSession = useCallback(
    (worktreeId: string, options?: QuiboOpenSessionOptions) => {
      const session = sessions.find(({ id }) => id === worktreeId)
      write(() => showWorkspace(worktreeId, session, options))
      reveal()
    },
    [sessions, reveal, write]
  )
  const showSession = useCallback(() => setSessionOpen(true), [])
  const showList = useCallback(() => setSessionOpen(false), [])
  return { sessionOpen, openSession, showSession, showList }
}
