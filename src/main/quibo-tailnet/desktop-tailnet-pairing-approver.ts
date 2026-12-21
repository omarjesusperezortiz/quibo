import { dialog, Notification } from 'electron'
import { mainWindow } from '../window/app-window-registry'
import type { TailnetPairingApprover } from './runtime-tailnet-pairing'

/** Asks the owner of this Mac to approve a tailnet device from another Tailscale user; one prompt at a time. */
export function createDesktopTailnetPairingApprover(): TailnetPairingApprover {
  let queue: Promise<unknown> = Promise.resolve()
  return (request) => {
    const ask = async (): Promise<boolean> => {
      const who = request.loginName ? ` (${request.loginName})` : ''
      const detail =
        `“${request.deviceName}” on ${request.nodeName || request.sourceIp}${who} wants to pair with this Quibo over Tailscale. ` +
        'It will be able to run agents and open terminals here. Approve only a device you recognize.'
      if (Notification.isSupported()) {
        new Notification({ title: 'Quibo pairing request', body: detail }).show()
      }
      const parent = mainWindow()
      const options = {
        type: 'question' as const,
        buttons: ['Deny', 'Approve'],
        defaultId: 0,
        cancelId: 0,
        message: 'Pair a device from your tailnet?',
        detail
      }
      const { response } =
        parent && !parent.isDestroyed()
          ? await dialog.showMessageBox(parent, options)
          : await dialog.showMessageBox(options)
      return response === 1
    }
    const result = queue.then(ask, ask)
    queue = result.catch(() => false)
    return result
  }
}
