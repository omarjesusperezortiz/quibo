import { randomUUID } from 'node:crypto'
import { hostname } from 'node:os'
import type { PairingAdminRpcContext } from '../core'
import { isTailnetIPv4 } from '../../../quibo-tailnet/tailnet-discovery'
import {
  createQuiboTailnetHttpHandler,
  type HttpPreHandler,
  type TailnetPairingPrompt
} from '../transports/websocket/quibo-tailnet-http'

// Long enough to save the returned link; an unredeemed offer stops working soon after.
const TAILNET_PAIRING_OFFER_TTL_MS = 5 * 60_000

export type TailnetPairingApprover = (prompt: TailnetPairingPrompt) => Promise<boolean>

/** Only a listener bound to this machine's tailnet address answers tailnet hello and pairing. */
export function quiboTailnetHttpOption(args: {
  host: string
  pairingAdmin: () => PairingAdminRpcContext | undefined
  approver: () => TailnetPairingApprover | undefined
}): { httpPreHandler?: HttpPreHandler } {
  if (!isTailnetIPv4(args.host)) {
    return {}
  }
  return {
    httpPreHandler: createQuiboTailnetHttpHandler({
      listenHost: args.host,
      name: () => hostname().replace(/\.local$/i, ''),
      approve: args.approver,
      createOffer: async (address) => {
        const admin = args.pairingAdmin()
        if (!admin) {
          return { error: 'Pairing is unavailable on this server.' }
        }
        // Why: a per-request creator stops reuse of the owner's longer-lived or another requester's offer.
        const offer = await admin.create(
          { scope: 'runtime', address },
          `tailnet:${randomUUID()}`,
          undefined,
          TAILNET_PAIRING_OFFER_TTL_MS
        )
        return offer.available ? { pairingUrl: offer.pairingUrl } : { error: offer.guidance }
      }
    })
  }
}
