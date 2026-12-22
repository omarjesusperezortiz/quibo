import type React from 'react'
import { isWebClientLocation } from '@/app-shell/platform/web-client-location'
import { useRuntimeEnvironmentCatalog } from '@/components/settings/runtime-environments/catalog/use-runtime-environment-catalog'
import { useRuntimeEnvironmentConnectionActions } from '@/components/settings/runtime-environments/catalog/use-runtime-environment-connection-actions'
import { useRuntimeEnvironmentMutationActions } from '@/components/settings/runtime-environments/catalog/use-runtime-environment-mutation-actions'
import { RuntimeAddServerDialog } from '@/components/settings/runtime-environments/pairing/runtime-add-server-dialog'
import { appStoreActions } from '@/store/actions'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import type { GlobalSettings } from '../../../../shared/settings/global-settings-types'

function PairingDialog({
  settings,
  onClose,
  onCloseAutoFocus
}: {
  settings: GlobalSettings
  onClose: () => void
  onCloseAutoFocus: (event: Event) => void
}): React.JSX.Element {
  const allowLocalRuntime = !isWebClientLocation()
  const { mountedRef, setDetailsByEnvironmentId, loadEnvironments } = useRuntimeEnvironmentCatalog()
  const { connectEnvironment } = useRuntimeEnvironmentConnectionActions({
    allowLocalRuntime,
    mountedRef,
    setDetailsByEnvironmentId,
    setActiveRuntimeEnvironmentPreference: appStoreActions.setActiveRuntimeEnvironmentPreference,
    getEnvironmentLabel: (value) => value
  })
  const pairing = useRuntimeEnvironmentMutationActions({
    settings,
    allowLocalRuntime,
    mountedRef,
    setAddServerFormOpen: (open) => !open && onClose(),
    loadEnvironments,
    connectEnvironment
  })
  return (
    <RuntimeAddServerDialog
      open
      name={pairing.name}
      accessLink={pairing.pairingCode}
      busy={pairing.isSaving}
      failure={pairing.addServerFailure}
      onNameChange={pairing.setName}
      onAccessLinkChange={(value) => {
        pairing.setPairingCode(value)
        pairing.setAddServerFailure(null)
      }}
      onClose={pairing.closeAddServerForm}
      onCloseAutoFocus={onCloseAutoFocus}
      onSubmit={(allowLoopback) => void pairing.addEnvironment(allowLoopback)}
    />
  )
}

/** Settings > Servers' access-link pairing, opened without leaving the shell. */
export function QuiboConnectComputerDialog(props: {
  onClose: () => void
  onCloseAutoFocus: (event: Event) => void
}): React.JSX.Element | null {
  const settings = useAppStoreKey('settings')
  return settings ? <PairingDialog settings={settings} {...props} /> : null
}
