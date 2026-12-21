import { useCallback, useMemo, useState } from 'react'
import { appStoreActions } from '@/store/actions'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import type {
  QuiboMachineHealth,
  QuiboOrgSnapshot
} from '../../../../../shared/quibo/control-room-types'
import type { RuntimeClientTarget } from '../../../../../shared/remote-runtime/host-catalog/runtime-client-target'
import type {
  QuiboAutomationSummary,
  QuiboClaudeLimits,
  QuiboComputerOption,
  QuiboSectionId
} from '../quibo-shell-types'
import {
  getQuiboSetupProgress,
  readQuiboSetupPrefs,
  shouldAutoOpenQuiboSetup,
  writeQuiboSetupPrefs,
  type QuiboSetupPrefs,
  type QuiboSetupProgress,
  type QuiboSetupStepId
} from './quibo-setup-model'

type UseQuiboSetupInput = {
  computers: readonly QuiboComputerOption[]
  snapshot: QuiboOrgSnapshot | null
  health: QuiboMachineHealth | null
  claudeLimits: QuiboClaudeLimits
  automations: readonly QuiboAutomationSummary[]
  lastSyncedAt: number | null
  target: RuntimeClientTarget
  onNavigate: (section: QuiboSectionId) => void
}

export type QuiboSetupController = {
  progress: QuiboSetupProgress
  prefs: QuiboSetupPrefs
  pairedHostCount: number
  wizardOpen: boolean
  openWizard: () => void
  closeWizard: () => void
  setSkipped: (id: QuiboSetupStepId, skipped: boolean) => void
  setDismissed: (dismissed: boolean) => void
  runStepAction: (id: QuiboSetupStepId) => void
}

export function useQuiboSetup(input: UseQuiboSetupInput): QuiboSetupController {
  const { computers, snapshot, health, claudeLimits, automations, lastSyncedAt } = input
  const { target, onNavigate } = input
  const jiraConnected = useAppStoreKey('jiraStatus', (s) => s?.connected === true)
  const [prefs, setPrefs] = useState<QuiboSetupPrefs>(readQuiboSetupPrefs)
  // 'auto' follows the first-run rule until the user opens or closes the wizard themselves.
  const [wizardChoice, setWizardChoice] = useState<'auto' | 'open' | 'closed'>('auto')

  const pairedHostCount = computers.filter((c) => !c.isLocal).length
  const ticketSourceConnected =
    Boolean(snapshot?.notionConnected) ||
    Boolean(health?.notionConnected) ||
    jiraConnected ||
    (snapshot?.tickets.length ?? 0) > 0
  const aiAccountDetected =
    claudeLimits.fiveHourPercent !== null || claudeLimits.weeklyPercent !== null
  const workflowCount =
    automations.length + (snapshot?.tickets.some((t) => Boolean(t.workflowName)) ? 1 : 0)

  const progress = useMemo(
    () =>
      getQuiboSetupProgress(
        { pairedHostCount, ticketSourceConnected, aiAccountDetected, workflowCount },
        prefs
      ),
    [pairedHostCount, ticketSourceConnected, aiAccountDetected, workflowCount, prefs]
  )

  const updatePrefs = useCallback((next: (prev: QuiboSetupPrefs) => QuiboSetupPrefs) => {
    setPrefs((prev) => {
      const value = next(prev)
      writeQuiboSetupPrefs(value)
      return value
    })
  }, [])

  // Signals settle after the first engine poll, so wait for it before auto-opening.
  const wizardOpen =
    wizardChoice === 'open' ||
    (wizardChoice === 'auto' && shouldAutoOpenQuiboSetup(progress, prefs, lastSyncedAt !== null))

  const setSkipped = useCallback(
    (id: QuiboSetupStepId, skipped: boolean) => {
      updatePrefs((prev) => ({
        ...prev,
        skipped: skipped
          ? [...new Set([...prev.skipped, id])]
          : prev.skipped.filter((s) => s !== id)
      }))
    },
    [updatePrefs]
  )

  const setDismissed = useCallback(
    (dismissed: boolean) => updatePrefs((prev) => ({ ...prev, dismissed })),
    [updatePrefs]
  )

  const runStepAction = useCallback(
    (id: QuiboSetupStepId) => {
      setWizardChoice('closed')
      if (id === 'workflow') {
        onNavigate('automations')
        return
      }
      // Set the target before Settings mounts so it opens on the right pane.
      if (id === 'host') {
        appStoreActions.openSettingsTarget({
          pane: 'servers',
          repoId: null,
          intent: 'add-remote-orca-server'
        })
      } else {
        appStoreActions.openSettingsTarget({
          pane: id === 'ticket-source' ? 'tasks' : 'accounts',
          repoId: null,
          hostScope: target
        })
      }
      onNavigate('settings')
    },
    [onNavigate, target]
  )

  return {
    runStepAction,
    progress,
    prefs,
    pairedHostCount,
    wizardOpen,
    openWizard: useCallback(() => setWizardChoice('open'), []),
    closeWizard: useCallback(() => setWizardChoice('closed'), []),
    setSkipped,
    setDismissed
  }
}
