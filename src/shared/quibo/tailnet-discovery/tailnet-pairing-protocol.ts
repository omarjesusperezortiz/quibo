/** Wire contract for tailnet discovery and one-click pairing, served beside the runtime WebSocket. */
import { asJsonRecord } from './json-record'

export const TAILNET_PAIRING_PATH_PREFIX = '/quibo/tailnet/v1/'
export const TAILNET_HELLO_PATH = `${TAILNET_PAIRING_PATH_PREFIX}hello`
export const TAILNET_PAIRING_REQUEST_PATH = `${TAILNET_PAIRING_PATH_PREFIX}pairing.request`
export const TAILNET_POLL_TOKEN_HEADER = 'x-quibo-poll-token'

/** Packaged builds listen on 6768, dev builds on 6769 (STA-1511). */
export const TAILNET_PROBE_PORTS = [6768, 6769] as const

export const TAILNET_PAIRING_PENDING_TTL_MS = 2 * 60_000
export const TAILNET_PAIRING_OFFER_TTL_MS = 10 * 60_000
export const TAILNET_DEVICE_NAME_MAX = 64

/** Unauthenticated: carries nothing a tailnet peer can't already see in `tailscale status`. */
export type TailnetHello = { quibo: 1; name: string }

export type TailnetPairingRequestBody = { deviceName: string }

export type TailnetPairingResponse =
  | { status: 'approved'; pairingUrl: string }
  | { status: 'pending'; requestId: string; pollToken: string; expiresAt: number }
  | { status: 'denied' }
  | { status: 'expired' }
  | { status: 'rate_limited' }
  | { status: 'unavailable'; reason: string }

export type TailnetQuiboPeer = {
  hostName: string
  dnsName: string | null
  ip: string
  port: number
  os: string | null
  quiboName: string
  /** Same Tailscale login as this machine: the target approves the pairing without a prompt. */
  sameOwner: boolean
}

export type TailnetDiscoveryResult =
  | { status: 'ok'; peers: TailnetQuiboPeer[] }
  | { status: 'tailscale_unavailable' }
  | { status: 'tailscale_stopped' }

export type TailnetPairingAttemptResult =
  | { status: 'approved'; pairingUrl: string }
  | { status: 'denied' | 'expired' | 'rate_limited' | 'cancelled' | 'unreachable' }
  | { status: 'unavailable'; reason: string }

/** What the target app shows when a peer it can't vouch for asks to pair. */
export type TailnetPairingPrompt = {
  requestId: string
  deviceName: string
  nodeName: string | null
  loginName: string | null
  ip: string
  expiresAt: number
}

export const QUIBO_TAILNET_IPC = {
  discover: 'quiboTailnet:discover',
  requestPairing: 'quiboTailnet:requestPairing',
  cancelPairing: 'quiboTailnet:cancelPairing',
  listPrompts: 'quiboTailnet:listPrompts',
  decidePrompt: 'quiboTailnet:decidePrompt',
  promptsChanged: 'quiboTailnet:promptsChanged'
} as const

export type QuiboTailnetApi = {
  discover: () => Promise<TailnetDiscoveryResult>
  requestPairing: (args: {
    ip: string
    port: number
    attemptId: string
  }) => Promise<TailnetPairingAttemptResult>
  cancelPairing: (args: { attemptId: string }) => Promise<void>
  listPrompts: () => Promise<TailnetPairingPrompt[]>
  decidePrompt: (args: { requestId: string; approve: boolean }) => Promise<void>
  onPromptsChanged: (callback: () => void) => () => void
}

/** Trims, drops control characters and caps length; empty means invalid. */
export function sanitizeTailnetDeviceName(raw: unknown): string | null {
  if (typeof raw !== 'string') {
    return null
  }
  // eslint-disable-next-line no-control-regex
  const cleaned = raw.replace(/[\u0000-\u001f\u007f-\u009f]/g, '').trim()
  return cleaned ? cleaned.slice(0, TAILNET_DEVICE_NAME_MAX) : null
}

export function parseTailnetHello(json: unknown): TailnetHello | null {
  const hello = asJsonRecord(json)
  const name = sanitizeTailnetDeviceName(hello?.name)
  return hello?.quibo === 1 && name ? { quibo: 1, name } : null
}

/** Validates a peer's reply; anything malformed reads as unreachable. */
export function parseTailnetPairingResponse(json: unknown): TailnetPairingResponse | null {
  const body = asJsonRecord(json)
  switch (body?.status) {
    case 'approved':
      return typeof body.pairingUrl === 'string' && body.pairingUrl
        ? { status: 'approved', pairingUrl: body.pairingUrl }
        : null
    case 'pending':
      return typeof body.requestId === 'string' &&
        typeof body.pollToken === 'string' &&
        typeof body.expiresAt === 'number'
        ? {
            status: 'pending',
            requestId: body.requestId,
            pollToken: body.pollToken,
            expiresAt: body.expiresAt
          }
        : null
    case 'unavailable':
      return { status: 'unavailable', reason: String(body.reason ?? 'unknown') }
    case 'denied':
    case 'expired':
    case 'rate_limited':
      return { status: body.status }
    default:
      return null
  }
}
