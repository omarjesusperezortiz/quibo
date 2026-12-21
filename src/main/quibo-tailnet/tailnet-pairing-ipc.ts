import { hostname } from 'node:os'
import { ipcMain } from 'electron'
import { discoverTailnetQuiboServers } from '../../shared/quibo/tailnet-discovery/tailnet-discovery'
import { requestTailnetPairing } from '../../shared/quibo/tailnet-discovery/tailnet-pairing-client'
import type {
  TailnetDiscoveryResult,
  TailnetPairingOutcome
} from '../../shared/quibo/tailnet-discovery/tailnet-pairing-contract'
import type { IpcHandleRegistrar } from '../ipc/lazy-ipc-handle-group'

export function registerQuiboTailnetHandlers(ipc: IpcHandleRegistrar = ipcMain): void {
  ipc.handle('quiboTailnet:discover', (): Promise<TailnetDiscoveryResult> =>
    discoverTailnetQuiboServers()
  )
  ipc.handle(
    'quiboTailnet:requestPairing',
    (_event, args: { address: string; port: number }): Promise<TailnetPairingOutcome> =>
      requestTailnetPairing({
        address: String(args?.address ?? ''),
        port: Number(args?.port),
        deviceName: hostname().replace(/\.local$/i, '')
      })
  )
}
