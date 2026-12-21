import { dialog } from 'electron'
import type { TailnetPairingApprover } from '../runtime/rpc/server/runtime-rpc-tailnet-pairing'
import { mainWindow } from '../window/app-window-registry'

/** Native approve/deny prompt for a tailnet pair request from another Tailscale user. */
export const promptTailnetPairing: TailnetPairingApprover = async (prompt) => {
  const owner = prompt.loginName ?? 'an unknown Tailscale user'
  const device = prompt.hostName ?? prompt.ip
  const options: Electron.MessageBoxOptions = {
    type: 'question',
    buttons: ['Deny', 'Allow'],
    defaultId: 0,
    cancelId: 0,
    title: 'Pairing request',
    // Lead with what Tailscale verified; the requester picks deviceName, so it is only secondary.
    message: `Allow Tailscale device ${device} (${owner}) to use this Quibo?`,
    detail: `${device} (${prompt.ip}) is signed in to Tailscale as ${owner}, not the account signed in here. It calls itself “${prompt.deviceName}”. Allowing gives it the same access as a pasted access link.`,
    signal: prompt.signal
  }
  const win = mainWindow()
  const result = win
    ? await dialog.showMessageBox(win, options)
    : await dialog.showMessageBox(options)
  return result.response === 1 && !prompt.signal.aborted
}
