import type { IncomingMessage, RequestListener, ServerResponse } from 'node:http'
import {
  QUIBO_TAILNET_HELLO_PATH,
  QUIBO_TAILNET_PAIR_PATH,
  isTailnetIPv4,
  normalizeTailnetIPv4,
  readTailnetStatus,
  tailnetPairingVerdict,
  whoisTailnetPeer,
  type TailnetWhois
} from '../../../../quibo-tailnet/tailnet-discovery'

export type TailnetPairingPrompt = {
  deviceName: string
  ip: string
  loginName: string | null
  hostName: string | null
  signal: AbortSignal
}

export type QuiboTailnetHttpOptions = {
  listenHost: string
  name: () => string
  createOffer: (address: string) => Promise<{ pairingUrl: string } | { error: string }>
  /** Absent where no one can answer (headless serve): non-matching owners are denied. */
  approve?: () => ((prompt: TailnetPairingPrompt) => Promise<boolean>) | undefined
  // Test seams.
  whois?: (ip: string) => Promise<TailnetWhois>
  selfLoginName?: () => Promise<string | null>
  now?: () => number
}

export type HttpPreHandler = (request: IncomingMessage, response: ServerResponse) => boolean

export function withHttpPreHandler(
  base: RequestListener,
  pre: HttpPreHandler | undefined
): RequestListener {
  return pre
    ? (request, response) => {
        if (!pre(request, response)) {
          base(request, response)
        }
      }
    : base
}

const MAX_BODY_BYTES = 1024
const PROMPT_TIMEOUT_MS = 60_000
const RATE_WINDOW_MS = 60_000
const RATE_PER_SOURCE = 5
// Shared budget for owner prompts only, charged after whois so strangers can't starve the owner.
const PROMPTS_TOTAL = 10

function reply(response: ServerResponse, status: number, body: Record<string, unknown>): void {
  response.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store' })
  response.end(JSON.stringify(body))
}

function readBody(request: IncomingMessage): Promise<string | null> {
  return new Promise((resolve) => {
    let size = 0
    const chunks: Buffer[] = []
    request.on('data', (chunk: Buffer) => {
      size += chunk.length
      if (size > MAX_BODY_BYTES) {
        resolve(null)
        request.destroy()
        return
      }
      chunks.push(chunk)
    })
    request.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')))
    request.on('error', () => resolve(null))
  })
}

/** Host must be the bound tailnet IP literal, optionally with a port. */
function hostHeaderNamesListener(host: string | undefined, listenHost: string): boolean {
  const match = host ? /^([0-9.]+)(?::(\d{1,5}))?$/.exec(host) : null
  return (
    match !== null &&
    isTailnetIPv4(match[1]) &&
    match[1] === normalizeTailnetIPv4(listenHost) &&
    (match[2] === undefined || Number(match[2]) <= 65535)
  )
}

function sanitizeDeviceName(raw: unknown): string {
  const name = typeof raw === 'string' ? raw.replace(/[\p{Cc}\p{Cf}]/gu, '').trim() : ''
  return name.slice(0, 64) || 'Unnamed device'
}

/**
 * Plain-HTTP hello and pair-request on the runtime listener, answered only when that listener is
 * bound to a tailnet address and only to tailnet sources. Traffic rides WireGuard, so the returned
 * access link is as private as a pasted one.
 */
export function createQuiboTailnetHttpHandler(options: QuiboTailnetHttpOptions): HttpPreHandler {
  const now = options.now ?? Date.now
  const whois = options.whois ?? whoisTailnetPeer
  const selfLoginName =
    options.selfLoginName ?? (async () => (await readTailnetStatus()).selfLoginName)
  const hitsBySource = new Map<string, number[]>()
  let promptTimes: number[] = []
  const pendingPrompts = new Set<string>()

  const withinWindow = (times: number[]): number[] => {
    const cutoff = now() - RATE_WINDOW_MS
    return times.filter((at) => at >= cutoff)
  }

  const admitSource = (source: string): boolean => {
    for (const [key, times] of hitsBySource) {
      const live = withinWindow(times)
      if (live.length === 0) {
        hitsBySource.delete(key)
      } else {
        hitsBySource.set(key, live)
      }
    }
    const times = hitsBySource.get(source) ?? []
    if (times.length >= RATE_PER_SOURCE) {
      return false
    }
    hitsBySource.set(source, [...times, now()])
    return true
  }

  const admitPrompt = (): boolean => {
    promptTimes = withinWindow(promptTimes)
    if (promptTimes.length >= PROMPTS_TOTAL) {
      return false
    }
    promptTimes.push(now())
    return true
  }

  const handlePair = async (
    request: IncomingMessage,
    response: ServerResponse,
    source: string
  ): Promise<void> => {
    if (!admitSource(source)) {
      reply(response, 429, { status: 'rate_limited', message: 'Too many pairing requests.' })
      return
    }
    const raw = await readBody(request)
    let deviceName = 'Unnamed device'
    try {
      const parsed: unknown = JSON.parse(raw ?? '')
      if (parsed === null) {
        throw new Error('null body')
      }
      deviceName = sanitizeDeviceName(
        typeof parsed === 'object' && 'deviceName' in parsed ? parsed.deviceName : undefined
      )
    } catch {
      reply(response, 400, { status: 'unavailable', message: 'Malformed request.' })
      return
    }
    let requester: TailnetWhois
    let self: string | null
    try {
      ;[requester, self] = await Promise.all([whois(source), selfLoginName()])
    } catch {
      reply(response, 403, { status: 'denied', message: 'Requester is not on this tailnet.' })
      return
    }
    if (tailnetPairingVerdict(self, requester) === 'prompt') {
      const approve = options.approve?.()
      if (!approve || pendingPrompts.has(source)) {
        reply(response, 403, { status: 'denied', message: 'Approval is required on the server.' })
        return
      }
      if (!admitPrompt()) {
        reply(response, 429, { status: 'rate_limited', message: 'Too many pairing requests.' })
        return
      }
      pendingPrompts.add(source)
      const abort = new AbortController()
      const timer = setTimeout(() => abort.abort(), PROMPT_TIMEOUT_MS)
      response.once('close', () => abort.abort())
      let approved = false
      try {
        approved = await approve({
          deviceName,
          ip: source,
          loginName: requester.loginName,
          hostName: requester.hostName,
          signal: abort.signal
        })
      } catch {
        approved = false
      } finally {
        clearTimeout(timer)
        pendingPrompts.delete(source)
      }
      if (!approved || abort.signal.aborted) {
        reply(response, 403, { status: 'denied', message: 'The server declined the request.' })
        return
      }
    }
    const offer = await options.createOffer(options.listenHost).catch((error: unknown) => ({
      error: error instanceof Error ? error.message : String(error)
    }))
    if ('error' in offer) {
      reply(response, 503, { status: 'unavailable', message: offer.error })
      return
    }
    reply(response, 200, { status: 'approved', pairingUrl: offer.pairingUrl })
  }

  return (request, response) => {
    const path = (request.url ?? '').split('?')[0]
    if (path !== QUIBO_TAILNET_HELLO_PATH && path !== QUIBO_TAILNET_PAIR_PATH) {
      return false
    }
    const source = request.socket.remoteAddress
    if (!isTailnetIPv4(options.listenHost) || !isTailnetIPv4(source)) {
      reply(response, 404, { status: 'unavailable' })
      return true
    }
    // DNS rebinding: a browser page reaches us under its own hostname and always sends Origin.
    if (
      request.headers.origin !== undefined ||
      !hostHeaderNamesListener(request.headers.host, options.listenHost)
    ) {
      reply(response, 403, { status: 'denied' })
      return true
    }
    if (path === QUIBO_TAILNET_HELLO_PATH && request.method === 'GET') {
      reply(response, 200, { service: 'quibo', protocol: 1, name: options.name() })
      return true
    }
    if (path === QUIBO_TAILNET_PAIR_PATH && request.method === 'POST') {
      void handlePair(request, response, normalizeTailnetIPv4(source)).catch(() => {
        if (!response.headersSent) {
          reply(response, 500, { status: 'unavailable' })
        }
      })
      return true
    }
    reply(response, 405, { status: 'unavailable' })
    return true
  }
}
