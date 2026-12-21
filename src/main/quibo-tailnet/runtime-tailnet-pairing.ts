import { hostname } from 'node:os'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { isTailnetIpv4 } from '../../shared/quibo/tailnet-discovery/tailnet-address'
import {
  readTailnetStatus,
  whoisTailnetPeer
} from '../../shared/quibo/tailnet-discovery/tailscale-cli'
import {
  createTailnetPairingHttpHandler,
  type TailnetPairingApprovalRequest
} from '../../shared/quibo/tailnet-discovery/tailnet-pairing-server'
import type { PairingAdminRpcContext } from '../runtime/rpc/core'

export type TailnetPairingApprover = (request: TailnetPairingApprovalRequest) => Promise<boolean>

/**
 * Tailnet hello + pairing.request routes, only for a runtime pinned to its Tailscale address
 * (persisted runtimeBindHost). Loopback, LAN and wildcard binds get nothing.
 */
export function createRuntimeTailnetPairingHandler(args: {
  bindHost: string
  pairingAdmin: () => PairingAdminRpcContext | undefined
  approver: () => TailnetPairingApprover | null
}): ((req: IncomingMessage, res: ServerResponse) => boolean) | undefined {
  if (!isTailnetIpv4(args.bindHost)) {
    return undefined
  }
  return createTailnetPairingHttpHandler({
    hostName: () => hostname().replace(/\.local$/i, ''),
    readStatus: readTailnetStatus,
    whois: whoisTailnetPeer,
    approve: (request) => args.approver()?.(request) ?? Promise.resolve(false),
    createPairingUrl: async () => {
      const admin = args.pairingAdmin()
      if (!admin) {
        throw new Error('pairing_context_unavailable')
      }
      const offer = await admin.create({ scope: 'runtime', address: args.bindHost })
      if (!offer.available) {
        throw new Error(offer.reason)
      }
      return offer.pairingUrl
    },
    log: (message) => console.log(message)
  })
}
