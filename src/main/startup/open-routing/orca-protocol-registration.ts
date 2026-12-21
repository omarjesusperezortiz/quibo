import type { App } from 'electron'
import { APP_URL_SCHEMES } from '../../../shared/app-url-scheme'

/**
 * Registers `quibo://` (and legacy `orca://`, which Orca Cloud connect trips still return) with
 * Windows, which NSIS installs leave unregistered; macOS reads them from Info.plist and Linux
 * packages from the desktop entry. Only packaged desktop launches register, so dev, test and serve
 * runs never take over the machine's handler.
 */
export function registerOrcaProtocolClient(
  app: Pick<App, 'isPackaged' | 'isDefaultProtocolClient' | 'setAsDefaultProtocolClient'>,
  options: { platform: NodeJS.Platform; desktopLaunch: boolean }
): boolean {
  if (options.platform !== 'win32' || !app.isPackaged || !options.desktopLaunch) {
    return false
  }
  let registered = false
  for (const scheme of APP_URL_SCHEMES) {
    if (app.isDefaultProtocolClient(scheme)) {
      continue
    }
    try {
      registered = app.setAsDefaultProtocolClient(scheme) || registered
    } catch (error) {
      console.warn(`[protocol] Failed to register ${scheme}:// links:`, error)
    }
  }
  return registered
}
