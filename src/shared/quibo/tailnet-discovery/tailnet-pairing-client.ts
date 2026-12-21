import { randomBytes } from 'node:crypto'
import { isTailnetIpv4 } from './tailnet-address'
import {
  TAILNET_PAIRING_NONCE_HEADER,
  TAILNET_PAIRING_REQUEST_PATH,
  TAILNET_PAIRING_REQUEST_TTL_MS,
  TailnetPairingRequestCreatedSchema,
  TailnetPairingRequestStateSchema,
  type TailnetPairingOutcome
} from './tailnet-pairing-contract'

const POLL_INTERVAL_MS = 1000
const REQUEST_TIMEOUT_MS = 5000

const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms))

/** Asks a tailnet Quibo runtime to pair this device; resolves once its owner approves, denies or it expires. */
export async function requestTailnetPairing(args: {
  address: string
  port: number
  deviceName: string
  signal?: AbortSignal
}): Promise<TailnetPairingOutcome> {
  // Only tailnet peers: this flow must never reach out to an arbitrary host.
  if (!isTailnetIpv4(args.address) || !Number.isInteger(args.port) || args.port <= 0) {
    return { ok: false, reason: 'failed' }
  }
  const base = `http://${args.address}:${args.port}${TAILNET_PAIRING_REQUEST_PATH}`
  const nonce = randomBytes(32).toString('base64url')
  let requestId: string
  try {
    const response = await fetch(base, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ deviceName: args.deviceName.slice(0, 128) || 'Quibo', nonce }),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      redirect: 'error'
    })
    if (response.status === 429) {
      return { ok: false, reason: 'rate-limited' }
    }
    if (response.status === 403) {
      return { ok: false, reason: 'denied' }
    }
    const created = TailnetPairingRequestCreatedSchema.safeParse(await response.json())
    if (!response.ok || !created.success) {
      return { ok: false, reason: 'failed' }
    }
    requestId = created.data.requestId
  } catch {
    return { ok: false, reason: 'unreachable' }
  }

  const deadline = Date.now() + TAILNET_PAIRING_REQUEST_TTL_MS + 10_000
  while (Date.now() < deadline) {
    if (args.signal?.aborted) {
      return { ok: false, reason: 'failed' }
    }
    await sleep(POLL_INTERVAL_MS)
    try {
      const response = await fetch(`${base}/${requestId}`, {
        headers: { [TAILNET_PAIRING_NONCE_HEADER]: nonce },
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
        redirect: 'error'
      })
      if (response.status === 404) {
        return { ok: false, reason: 'expired' }
      }
      const state = TailnetPairingRequestStateSchema.safeParse(await response.json())
      if (!state.success) {
        return { ok: false, reason: 'failed' }
      }
      switch (state.data.status) {
        case 'pending':
          continue
        case 'approved':
          return { ok: true, pairingUrl: state.data.pairingUrl }
        case 'denied':
        case 'expired':
        case 'failed':
          return { ok: false, reason: state.data.status }
      }
    } catch {
      // A transient poll failure is retried until the deadline.
    }
  }
  return { ok: false, reason: 'expired' }
}
