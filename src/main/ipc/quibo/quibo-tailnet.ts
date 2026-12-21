import { ipcMain } from 'electron'
import { hostname } from 'node:os'
import type { IpcHandleRegistrar } from '../lazy-ipc-handle-group'
import {
  discoverTailnetQuibos,
  isTailnetIPv4,
  readTailnetStatus,
  requestTailnetPairing
} from '../../../shared/quibo/tailnet-discovery'
import type {
  QuiboTailnetDiscovery,
  QuiboTailnetPairResult
} from '../../../shared/quibo/tailnet-discovery-contract'

export function registerQuiboTailnetHandlers(ipc: IpcHandleRegistrar = ipcMain): void {
  ipc.handle('quiboTailnet:discover', async (): Promise<QuiboTailnetDiscovery> => {
    let status
    try {
      status = await readTailnetStatus()
    } catch {
      return { ok: false, reason: 'tailscale_unavailable' }
    }
    // Never offer this machine itself.
    const peers = status.peers.filter((peer) => !status.selfIps.includes(peer.ip))
    return { ok: true, servers: await discoverTailnetQuibos({ ...status, peers }) }
  })
  ipc.handle(
    'quiboTailnet:requestPairing',
    async (_event, args: { ip?: unknown }): Promise<QuiboTailnetPairResult> => {
      const ip = typeof args?.ip === 'string' ? args.ip : ''
      if (!isTailnetIPv4(ip)) {
        return { status: 'unreachable', message: 'Not a tailnet address.' }
      }
      return requestTailnetPairing(ip, hostname().replace(/\.local$/i, ''))
    }
  )
}
