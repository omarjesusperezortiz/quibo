import { appStoreActions } from '@/store/actions'
import type { RuntimeClientTarget } from '../../../../shared/remote-runtime/host-catalog/runtime-client-target'
import type { QuiboSetupStepId } from '../../../../shared/quibo-setup/quibo-setup-state'

export function openQuiboSetup(stepId?: QuiboSetupStepId, source = 'unknown'): void {
  appStoreActions.openModal('quibo-setup', { ...(stepId ? { stepId } : {}), source })
}

/** Leaves the wizard for a Settings pane; the sidebar checklist brings the user back. */
export function openSettingsFromQuiboSetup(
  pane: 'tasks' | 'accounts' | 'integrations',
  hostScope?: RuntimeClientTarget
): void {
  appStoreActions.closeModal()
  appStoreActions.openSettingsTarget({ pane, repoId: null, ...(hostScope ? { hostScope } : {}) })
  appStoreActions.openSettingsPage()
}
