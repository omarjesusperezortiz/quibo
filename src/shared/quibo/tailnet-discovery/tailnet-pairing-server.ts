import { createHash, randomBytes, timingSafeEqual } from 'node:crypto'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { isTailnetIpv4, normalizeIpv4 } from './tailnet-address'
import {
  TAILNET_HELLO_PATH,
  TAILNET_PAIRING_MAX_BODY_BYTES,
  TAILNET_PAIRING_NONCE_HEADER,
  TAILNET_PAIRING_REQUEST_PATH,
  TAILNET_PAIRING_REQUEST_TTL_MS,
  TailnetPairingRequestBodySchema,
  type TailnetHello,
  type TailnetPairingRequestState
} from './tailnet-pairing-contract'
import { TailnetRateLimiter } from './tailnet-rate-limit'
import { decideTailnetPairing, type TailnetStatus, type TailnetWhois } from './tailscale-status'

export type TailnetPairingApprovalRequest = {
  deviceName: string
  sourceIp: string
  nodeName: string
  loginName: string | null
}

export type TailnetPairingServerDeps = {
  hostName: () => string
  /** Mints a normal runtime pairing offer, the same one `quibo pair` prints. */
  createPairingUrl: () => Promise<string>
  readStatus: () => Promise<TailnetStatus>
  whois: (ip: string) => Promise<TailnetWhois | null>
  /** Asks this host's owner; absent (headless) means anything not auto-approved is denied. */
  approve?: (request: TailnetPairingApprovalRequest) => Promise<boolean>
  now?: () => number
  log?: (message: string) => void
}

type PendingRequest = {
  sourceIp: string
  nonceHash: Buffer
  expiresAt: number
  state: TailnetPairingRequestState
}

const MAX_OPEN_REQUESTS = 8
const WINDOW_MS = 60_000

function sha256(value: string): Buffer {
  return createHash('sha256').update(value).digest()
}

function sendJson(res: ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff'
  })
  res.end(JSON.stringify(body))
}

function readBody(req: IncomingMessage, limit: number): Promise<string | null> {
  return new Promise((resolve) => {
    let size = 0
    const chunks: Buffer[] = []
    req.on('data', (chunk: Buffer) => {
      size += chunk.length
      if (size > limit) {
        resolve(null)
        req.destroy()
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')))
    req.on('error', () => resolve(null))
  })
}

function withTimeout<T>(promise: Promise<T>, ms: number, fallback: T): Promise<T> {
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(fallback), ms)
    promise.then(
      (value) => {
        clearTimeout(timer)
        resolve(value)
      },
      () => {
        clearTimeout(timer)
        resolve(fallback)
      }
    )
  })
}

/**
 * Pre-auth HTTP routes for tailnet discovery and pairing.request. Returns true when it handled the request.
 * Every route answers only 100.64.0.0/10 sources; browsers (any Origin header) are refused so a web page
 * on a tailnet machine cannot raise prompts.
 */
export function createTailnetPairingHttpHandler(
  deps: TailnetPairingServerDeps
): (req: IncomingMessage, res: ServerResponse) => boolean {
  const now = deps.now ?? Date.now
  const helloLimiter = new TailnetRateLimiter(30, 300, WINDOW_MS, now)
  const requestLimiter = new TailnetRateLimiter(3, 10, WINDOW_MS, now)
  const pollLimiter = new TailnetRateLimiter(180, 1000, WINDOW_MS, now)
  const requests = new Map<string, PendingRequest>()

  const sweep = (): void => {
    const at = now()
    for (const [id, entry] of requests) {
      if (entry.expiresAt <= at) {
        requests.delete(id)
      }
    }
  }

  const decide = async (entry: PendingRequest, deviceName: string): Promise<void> => {
    try {
      const [status, whois] = await Promise.all([deps.readStatus(), deps.whois(entry.sourceIp)])
      const verdict = decideTailnetPairing(status, entry.sourceIp, whois)
      let approved = verdict === 'auto-approve'
      if (verdict === 'ask' && deps.approve && whois) {
        approved = await withTimeout(
          deps.approve({
            deviceName,
            sourceIp: entry.sourceIp,
            nodeName: whois.nodeName,
            loginName: whois.loginName
          }),
          Math.max(0, entry.expiresAt - now()),
          false
        )
      }
      deps.log?.(
        `[tailnet-pairing] ${entry.sourceIp} ${verdict} -> ${approved ? 'approved' : 'denied'}`
      )
      if (!approved) {
        entry.state = { status: 'denied' }
        return
      }
      entry.state = { status: 'approved', pairingUrl: await deps.createPairingUrl() }
    } catch (error) {
      deps.log?.(`[tailnet-pairing] request from ${entry.sourceIp} failed: ${String(error)}`)
      entry.state = { status: 'failed' }
    }
  }

  const handleCreate = async (req: IncomingMessage, res: ServerResponse, sourceIp: string) => {
    sweep()
    if (!requestLimiter.admit(sourceIp)) {
      sendJson(res, 429, { error: 'rate_limited' })
      return
    }
    const open = [...requests.values()]
    if (
      open.length >= MAX_OPEN_REQUESTS ||
      open.some((r) => r.sourceIp === sourceIp && r.state.status === 'pending')
    ) {
      sendJson(res, 429, { error: 'too_many_requests' })
      return
    }
    if (!/^application\/json\b/i.test(req.headers['content-type'] ?? '')) {
      sendJson(res, 415, { error: 'json_required' })
      return
    }
    const raw = await readBody(req, TAILNET_PAIRING_MAX_BODY_BYTES)
    let parsed: unknown = null
    try {
      parsed = raw === null ? null : JSON.parse(raw)
    } catch {}
    const body = TailnetPairingRequestBodySchema.safeParse(parsed)
    if (!body.success) {
      sendJson(res, 400, { error: 'invalid_request' })
      return
    }
    const requestId = randomBytes(18).toString('base64url')
    const entry: PendingRequest = {
      sourceIp,
      nonceHash: sha256(body.data.nonce),
      expiresAt: now() + TAILNET_PAIRING_REQUEST_TTL_MS,
      state: { status: 'pending' }
    }
    requests.set(requestId, entry)
    void decide(entry, body.data.deviceName)
    sendJson(res, 202, { requestId, status: 'pending' })
  }

  const handlePoll = (req: IncomingMessage, res: ServerResponse, sourceIp: string, id: string) => {
    if (!pollLimiter.admit(sourceIp)) {
      sendJson(res, 429, { error: 'rate_limited' })
      return
    }
    const entry = requests.get(id)
    const nonce = req.headers[TAILNET_PAIRING_NONCE_HEADER]
    if (
      !entry ||
      entry.sourceIp !== sourceIp ||
      typeof nonce !== 'string' ||
      !timingSafeEqual(sha256(nonce), entry.nonceHash)
    ) {
      sendJson(res, 404, { error: 'not_found' })
      return
    }
    if (entry.expiresAt <= now() && entry.state.status === 'pending') {
      requests.delete(id)
      sendJson(res, 200, { status: 'expired' })
      return
    }
    if (entry.state.status !== 'pending') {
      // One-shot: the offer is handed out once, then forgotten.
      requests.delete(id)
    }
    sendJson(res, 200, entry.state)
  }

  return (req, res) => {
    const path = (req.url ?? '').split('?')[0]
    if (path !== TAILNET_HELLO_PATH && !path.startsWith(TAILNET_PAIRING_REQUEST_PATH)) {
      return false
    }
    const sourceIp = normalizeIpv4(req.socket.remoteAddress)
    if (!sourceIp || !isTailnetIpv4(sourceIp) || req.headers.origin !== undefined) {
      sendJson(res, 403, { error: 'forbidden' })
      return true
    }
    if (path === TAILNET_HELLO_PATH && req.method === 'GET') {
      if (!helloLimiter.admit(sourceIp)) {
        sendJson(res, 429, { error: 'rate_limited' })
        return true
      }
      const hello: TailnetHello = { quibo: 1, name: deps.hostName().slice(0, 128), pairing: true }
      sendJson(res, 200, hello)
      return true
    }
    if (path === TAILNET_PAIRING_REQUEST_PATH && req.method === 'POST') {
      void handleCreate(req, res, sourceIp).catch(() => sendJson(res, 500, { error: 'failed' }))
      return true
    }
    const id = path.slice(TAILNET_PAIRING_REQUEST_PATH.length + 1)
    if (
      req.method === 'GET' &&
      /^[A-Za-z0-9_-]{16,64}$/.test(id) &&
      path === `${TAILNET_PAIRING_REQUEST_PATH}/${id}`
    ) {
      handlePoll(req, res, sourceIp, id)
      return true
    }
    sendJson(res, 404, { error: 'not_found' })
    return true
  }
}
