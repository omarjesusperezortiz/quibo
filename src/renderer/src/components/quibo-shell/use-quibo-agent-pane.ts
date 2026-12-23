import { useCallback, useEffect, useState } from 'react'
import { useAppStore } from '@/store'
import { appStoreActions } from '@/store/actions'
import { subscribeAppStoreKeys } from '@/store/use-app-store-keys'
import type { QuiboSectionId } from './quibo-shell-types'
import { sectionToTopLevelView } from './quibo-section-view'

/** Which pane the Agents screen shows, with Orca's own view kept in step with it. */
export function useQuiboAgentPane({
  section,
  agentsVisible,
  settingsOpen,
  activeComputerId
}: {
  section: QuiboSectionId
  agentsVisible: boolean
  settingsOpen: boolean
  activeComputerId: string
}): { sessionOpen: boolean; showSession: () => void; showList: () => void } {
  const [sessionOpen, setSessionOpen] = useState(false)
  // Another section or computer starts from the lists again.
  const place = `${activeComputerId}:${section === 'agents'}`
  const [lastPlace, setLastPlace] = useState(place)
  if (place !== lastPlace) {
    setLastPlace(place)
    if (section !== 'agents' || lastPlace.endsWith(':true')) {
      setSessionOpen(false)
    }
  }
  const showSession = useCallback(() => setSessionOpen(true), [])
  const showList = useCallback(() => setSessionOpen(false), [])

  // Terminal shortcuts act on Orca's terminal view, so it is on only while a terminal shows.
  useEffect(() => {
    // Orca's view stays on Settings while its window is open; closing runs this again.
    if (settingsOpen) {
      return
    }
    appStoreActions.setActiveView(
      section === 'agents' && !(agentsVisible && sessionOpen)
        ? 'activity'
        : sectionToTopLevelView(section)
    )
  }, [agentsVisible, settingsOpen, sessionOpen, section])

  // Orca turns to its terminal view when it opens a workspace: a new one, a bot's chat, a search result.
  useEffect(() => {
    if (!agentsVisible || sessionOpen) {
      return
    }
    let before = useAppStore.getState().activeView
    return subscribeAppStoreKeys(['activeView'], () => {
      const now = useAppStore.getState().activeView
      if (now === 'terminal' && before !== 'terminal') {
        setSessionOpen(true)
      }
      before = now
    })
  }, [agentsVisible, sessionOpen])

  return { sessionOpen, showSession, showList }
}
