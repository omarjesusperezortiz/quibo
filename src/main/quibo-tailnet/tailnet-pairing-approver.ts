import { dialog } from 'electron'
import type { TailnetPairingApprover } from '../runtime/rpc/server/runtime-rpc-tailnet-pairing'
import { mainWindow } from '../window/app-window-registry'

/** Native approve/deny prompt for a tailnet pair request from another Tailscale user. */
export const promptTailnetPairing: TailnetPairingApprover = async (prompt) => {
  const owner = prompt.loginName ?? 'an unknown Tailscale user'
  const options: Electron.MessageBoxOptions = {
    type: 'question',
    buttons: ['Deny', 'Allow'],
    defaultId: 0,
    cancelId: 0,
    title: 'Pairing request',
    message: `Allow “${prompt.deviceName}” to use this Quibo?`,
    detail: `${prompt.hostName ?? prompt.ip} (${prompt.ip}) belongs to ${owner}, not to the Tailscale account signed in here. Allowing gives it the same access as a pasted access link.`,
    signal: prompt.signal
  }
  const win = mainWindow()
  const result = win
    ? await dialog.showMessageBox(win, options)
    : await dialog.showMessageBox(options)
  return result.response === 1 && !prompt.signal.aborted
}
