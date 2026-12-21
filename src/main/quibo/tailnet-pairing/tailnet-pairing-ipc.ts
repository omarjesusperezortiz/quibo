import { z } from 'zod'
import { lazyZodSchema } from '../../../shared/schema/lazy-zod-schema'
import type { IpcHandleRegistrar } from '../../ipc/lazy-ipc-handle-group'
import { QUIBO_TAILNET_IPC } from '../../../shared/quibo/tailnet-discovery/tailnet-pairing-protocol'
import { discoverTailnetQuiboPeers, requestTailnetPairing } from './tailnet-pairing-client'
import { getDesktopTailnetPairingPrompts } from './tailnet-pairing-prompts'

const RequestArgs = lazyZodSchema(() =>
  z.object({
    ip: z.string().max(64),
    port: z.number().int().min(1).max(65_535),
    attemptId: z.string().min(1).max(64)
  })
)
const CancelArgs = lazyZodSchema(() => z.object({ attemptId: z.string().min(1).max(64) }))
const DecideArgs = lazyZodSchema(() =>
  z.object({ requestId: z.string().min(1).max(64), approve: z.boolean() })
)

const attempts = new Map<string, AbortController>()

export function registerQuiboTailnetHandlers(ipc: IpcHandleRegistrar): void {
  ipc.handle(QUIBO_TAILNET_IPC.discover, () => discoverTailnetQuiboPeers())
  ipc.handle(QUIBO_TAILNET_IPC.requestPairing, async (_event, raw: unknown) => {
    const { ip, port, attemptId } = RequestArgs.parse(raw)
    attempts.get(attemptId)?.abort()
    const controller = new AbortController()
    attempts.set(attemptId, controller)
    try {
      return await requestTailnetPairing({ ip, port }, controller.signal)
    } finally {
      if (attempts.get(attemptId) === controller) {
        attempts.delete(attemptId)
      }
    }
  })
  ipc.handle(QUIBO_TAILNET_IPC.cancelPairing, (_event, raw: unknown) => {
    attempts.get(CancelArgs.parse(raw).attemptId)?.abort()
  })
  ipc.handle(QUIBO_TAILNET_IPC.listPrompts, () => getDesktopTailnetPairingPrompts()?.list() ?? [])
  ipc.handle(QUIBO_TAILNET_IPC.decidePrompt, (_event, raw: unknown) => {
    const { requestId, approve } = DecideArgs.parse(raw)
    getDesktopTailnetPairingPrompts()?.decide(requestId, approve)
  })
}
