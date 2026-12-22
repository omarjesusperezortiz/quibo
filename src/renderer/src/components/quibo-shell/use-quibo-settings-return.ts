import { useEffect, useRef } from 'react'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import type { QuiboSectionId } from './quibo-shell-types'

/** Returns to the last non-settings section when the settings view closes itself. */
export function useQuiboSettingsReturn(
  section: QuiboSectionId,
  setSection: (section: QuiboSectionId) => void
): void {
  const activeView = useAppStoreKey('activeView')
  const lastNonSettingsSectionRef = useRef<QuiboSectionId>('home')
  const enteredSettingsRef = useRef(false)
  useEffect(() => {
    if (section !== 'settings') {
      lastNonSettingsSectionRef.current = section
      enteredSettingsRef.current = false
    } else if (activeView === 'settings') {
      enteredSettingsRef.current = true
    } else if (enteredSettingsRef.current) {
      enteredSettingsRef.current = false
      setSection(lastNonSettingsSectionRef.current)
    }
  }, [section, activeView, setSection])
}
