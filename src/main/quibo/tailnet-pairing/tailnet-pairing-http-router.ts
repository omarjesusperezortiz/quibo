import { randomBytes, timingSafeEqual } from 'node:crypto'
import type { IncomingMessage, ServerResponse } from 'node:http'
import {
  isTailnetIpv4,
  normalizeIpv4
} from '../../../shared/quibo/tailnet-discovery/tailnet-address'
import {
  decideTailnetPairing,
  TailnetRateLimiter
} from '../../../shared/quibo/tailnet-discovery/tailnet-pairing-policy'
import {
  sanitizeTailnetDeviceName,
  TAILNET_HELLO_PATH,
  TAILNET_PAIRING_PATH_PREFIX,
  TAILNET_PAIRING_PENDING_TTL_MS,
  TAILNET_PAIRING_REQUEST_PATH,
  TAILNET_POLL_TOKEN_HEADER,
  type TailnetHello,
  type TailnetPairingPrompt,
  type TailnetPairingResponse
} from '../../../shared/quibo/tailnet-discovery/tailnet-pairing-protocol'
import type { TailnetWhois } from '../../../shared/quibo/tailnet-discovery/tailscale-status'
import { asJsonRecord } from '../../../shared/quibo/tailnet-discovery/json-record'
import { hashToken, notFound, readJsonBody, send } from './tailnet-pairing-http-io'

const MAX_PENDING = 4

export type TailnetPairingRouterDeps = {
  /** The runtime's pinned bind host; tailnet pairing exists only when it is a tailnet IP. */
  pinnedBindHost: () => string | null
  hostName: () => string
  whois: (ip: string) => Promise<TailnetWhois | null>
  selfLoginName: () => Promise<string | null>
  mintOffer: (
    address: string,
    deviceName: string
  ) => Promise<{ ok: true; pairingUrl: string } | { ok: false; reason: string }>
  /** Resolves true to approve. Absent (headless serve) means a prompt can only be denied. */
  askApproval?: (prompt: TailnetPairingPrompt, signal: AbortSignal) => Promise<boolean>
  now?: () => number
}

type PendingRequest = {
  ip: string
  deviceName: string
  tokenHash: Buffer
  state: 'pending' | 'approved' | 'denied'
  expiresAt: number
  abort: AbortController
  timer: ReturnType<typeof setTimeout>
}

export type TailnetPairingHttpRouter = {
  handle: (req: IncomingMessage, res: ServerResponse) => boolean
  dispose: () => void
}

/**
 * Serves discovery and pairing on the runtime listener, but only when that listener is pinned to
 * this machine's tailnet IP and the caller is a different tailnet address. Anything else gets a
 * bare 404 so the routes are invisible off the tailnet.
 */
export function createTailnetPairingHttpRouter(
  deps: TailnetPairingRouterDeps
): TailnetPairingHttpRouter {
  const now = deps.now ?? Date.now
  const helloLimiter = new TailnetRateLimiter(30, 60_000, now)
  const requestLimiter = new TailnetRateLimiter(5, 60_000, now)
  const globalRequestLimiter = new TailnetRateLimiter(20, 60_000, now)
  const pollLimiter = new TailnetRateLimiter(90, 60_000, now)
  const pending = new Map<string, PendingRequest>()

  const drop = (requestId: string): void => {
    const entry = pending.get(requestId)
    if (entry) {
      clearTimeout(entry.timer)
      entry.abort.abort()
      pending.delete(requestId)
    }
  }

  const gate = (req: IncomingMessage): { localIp: string; sourceIp: string } | null => {
    const bind = normalizeIpv4(deps.pinnedBindHost())
    const localIp = normalizeIpv4(req.socket.localAddress)
    const sourceIp = normalizeIpv4(req.socket.remoteAddress)
    if (
      !bind ||
      !isTailnetIpv4(bind) ||
      localIp !== bind ||
      !sourceIp ||
      !isTailnetIpv4(sourceIp)
    ) {
      return null
    }
    return sourceIp === localIp ? null : { localIp, sourceIp }
  }

  const mint = async (localIp: string, deviceName: string): Promise<TailnetPairingResponse> => {
    const offer = await deps.mintOffer(localIp, deviceName)
    return offer.ok
      ? { status: 'approved', pairingUrl: offer.pairingUrl }
      : { status: 'unavailable', reason: offer.reason }
  }

  const handleRequest = async (
    req: IncomingMessage,
    res: ServerResponse,
    localIp: string,
    sourceIp: string
  ): Promise<void> => {
    if (!requestLimiter.allow(sourceIp) || !globalRequestLimiter.allow('*')) {
      send(res, 429, { status: 'rate_limited' } satisfies TailnetPairingResponse)
      return
    }
    const deviceName = sanitizeTailnetDeviceName(asJsonRecord(await readJsonBody(req))?.deviceName)
    if (!deviceName) {
      send(res, 400, {
        status: 'unavailable',
        reason: 'invalid_request'
      } satisfies TailnetPairingResponse)
      return
    }
    const [whois, selfLoginName] = await Promise.all([deps.whois(sourceIp), deps.selfLoginName()])
    const decision = decideTailnetPairing({ sourceIp, localIp, whois, selfLoginName })
    if (decision.kind === 'reject') {
      send(res, 403, { status: 'denied' } satisfies TailnetPairingResponse)
      return
    }
    if (decision.kind === 'auto-approve') {
      const result = await mint(localIp, deviceName)
      send(res, result.status === 'approved' ? 200 : 503, result)
      return
    }
    if (!deps.askApproval) {
      send(res, 403, { status: 'denied' } satisfies TailnetPairingResponse)
      return
    }
    // A repeat request from the same peer replaces its earlier prompt.
    for (const [id, entry] of pending) {
      if (entry.ip === sourceIp) {
        drop(id)
      }
    }
    if (pending.size >= MAX_PENDING) {
      send(res, 429, { status: 'rate_limited' } satisfies TailnetPairingResponse)
      return
    }
    const requestId = randomBytes(12).toString('base64url')
    const pollToken = randomBytes(24).toString('base64url')
    const expiresAt = now() + TAILNET_PAIRING_PENDING_TTL_MS
    const abort = new AbortController()
    const entry: PendingRequest = {
      ip: sourceIp,
      deviceName,
      tokenHash: hashToken(pollToken),
      state: 'pending',
      expiresAt,
      abort,
      timer: setTimeout(() => drop(requestId), TAILNET_PAIRING_PENDING_TTL_MS)
    }
    pending.set(requestId, entry)
    void deps
      .askApproval(
        {
          requestId,
          deviceName,
          nodeName: whois?.nodeName ?? null,
          loginName: whois?.loginName ?? null,
          ip: sourceIp,
          expiresAt
        },
        abort.signal
      )
      .then(
        (approved) => {
          if (pending.get(requestId) === entry) {
            entry.state = approved ? 'approved' : 'denied'
          }
        },
        () => {
          if (pending.get(requestId) === entry) {
            entry.state = 'denied'
          }
        }
      )
    send(res, 202, {
      status: 'pending',
      requestId,
      pollToken,
      expiresAt
    } satisfies TailnetPairingResponse)
  }

  const handlePoll = async (
    req: IncomingMessage,
    res: ServerResponse,
    requestId: string,
    localIp: string,
    sourceIp: string
  ): Promise<void> => {
    if (!pollLimiter.allow(sourceIp)) {
      send(res, 429, { status: 'rate_limited' } satisfies TailnetPairingResponse)
      return
    }
    const entry = pending.get(requestId)
    const header = req.headers[TAILNET_POLL_TOKEN_HEADER]
    const token = typeof header === 'string' ? header : ''
    if (
      !entry ||
      entry.ip !== sourceIp ||
      !timingSafeEqual(entry.tokenHash, hashToken(token)) ||
      now() >= entry.expiresAt
    ) {
      if (entry && now() >= entry.expiresAt) {
        drop(requestId)
      }
      send(res, 410, { status: 'expired' } satisfies TailnetPairingResponse)
      return
    }
    if (entry.state === 'pending') {
      send(res, 202, {
        status: 'pending',
        requestId,
        pollToken: token,
        expiresAt: entry.expiresAt
      } satisfies TailnetPairingResponse)
      return
    }
    // The offer is minted once and handed over once.
    const approved = entry.state === 'approved'
    drop(requestId)
    if (!approved) {
      send(res, 403, { status: 'denied' } satisfies TailnetPairingResponse)
      return
    }
    const result = await mint(localIp, entry.deviceName)
    send(res, result.status === 'approved' ? 200 : 503, result)
  }

  const handle = (req: IncomingMessage, res: ServerResponse): boolean => {
    let pathname: string
    try {
      pathname = new URL(req.url ?? '/', 'http://127.0.0.1').pathname
    } catch {
      return false
    }
    if (!pathname.startsWith(TAILNET_PAIRING_PATH_PREFIX)) {
      return false
    }
    const peer = gate(req)
    if (!peer) {
      notFound(res)
      return true
    }
    const { localIp, sourceIp } = peer
    const fail = (error: unknown): void => {
      console.warn('[quibo-tailnet] pairing request failed:', error)
      if (!res.headersSent) {
        send(res, 500, { status: 'unavailable', reason: 'internal_error' })
      }
    }
    if (req.method === 'GET' && pathname === TAILNET_HELLO_PATH) {
      if (!helloLimiter.allow(sourceIp)) {
        send(res, 429, { status: 'rate_limited' })
        return true
      }
      send(res, 200, { quibo: 1, name: deps.hostName() } satisfies TailnetHello)
      return true
    }
    if (req.method === 'POST' && pathname === TAILNET_PAIRING_REQUEST_PATH) {
      handleRequest(req, res, localIp, sourceIp).catch(fail)
      return true
    }
    const pollPrefix = `${TAILNET_PAIRING_REQUEST_PATH}/`
    if (req.method === 'GET' && pathname.startsWith(pollPrefix)) {
      const requestId = pathname.slice(pollPrefix.length)
      if (/^[A-Za-z0-9_-]{1,64}$/.test(requestId)) {
        handlePoll(req, res, requestId, localIp, sourceIp).catch(fail)
        return true
      }
    }
    notFound(res)
    return true
  }

  return {
    handle,
    dispose: () => {
      for (const id of pending.keys()) {
        drop(id)
      }
    }
  }
}
