import { hostname } from 'node:os'
import { isTailnetIpv4 } from '../../../shared/quibo/tailnet-discovery/tailnet-address'
import {
  parseTailnetHello,
  parseTailnetPairingResponse,
  sanitizeTailnetDeviceName,
  TAILNET_HELLO_PATH,
  TAILNET_PAIRING_REQUEST_PATH,
  TAILNET_POLL_TOKEN_HEADER,
  TAILNET_PROBE_PORTS,
  type TailnetDiscoveryResult,
  type TailnetPairingAttemptResult,
  type TailnetPairingResponse,
  type TailnetQuiboPeer
} from '../../../shared/quibo/tailnet-discovery/tailnet-pairing-protocol'
import { readTailnetStatus } from './tailscale-cli'

const HELLO_TIMEOUT_MS = 1500
const REQUEST_TIMEOUT_MS = 15_000
const POLL_INTERVAL_MS = 1500
const MAX_PROBED_PEERS = 64

function baseUrl(ip: string, port: number): string {
  return `http://${ip}:${port}`
}

export function localTailnetDeviceName(): string {
  return sanitizeTailnetDeviceName(hostname().replace(/\.local$/i, '')) ?? 'Quibo'
}

async function probeHello(ip: string, port: number): Promise<string | null> {
  try {
    const response = await fetch(`${baseUrl(ip, port)}${TAILNET_HELLO_PATH}`, {
      signal: AbortSignal.timeout(HELLO_TIMEOUT_MS),
      redirect: 'error'
    })
    return response.ok ? (parseTailnetHello(await response.json())?.name ?? null) : null
  } catch {
    return null
  }
}

async function probePeer(ip: string): Promise<{ port: number; name: string } | null> {
  for (const port of TAILNET_PROBE_PORTS) {
    const name = await probeHello(ip, port)
    if (name) {
      return { port, name }
    }
  }
  return null
}

/** Online tailnet peers that answer the Quibo hello. */
export async function discoverTailnetQuiboPeers(): Promise<TailnetDiscoveryResult> {
  const status = await readTailnetStatus()
  if (status === undefined) {
    return { status: 'tailscale_unavailable' }
  }
  if (!status.running) {
    return { status: 'tailscale_stopped' }
  }
  const selfLogin = status.self?.loginName?.toLowerCase() ?? null
  const candidates = status.peers
    .filter((peer) => peer.online && peer.ip !== status.self?.ip)
    .slice(0, MAX_PROBED_PEERS)
  const probed = await Promise.all(
    candidates.map(async (peer): Promise<TailnetQuiboPeer | null> => {
      const hello = await probePeer(peer.ip)
      return hello
        ? {
            hostName: peer.hostName,
            dnsName: peer.dnsName,
            ip: peer.ip,
            port: hello.port,
            os: peer.os,
            quiboName: hello.name,
            sameOwner: selfLogin !== null && peer.loginName?.toLowerCase() === selfLogin
          }
        : null
    })
  )
  const peers = probed.filter((peer): peer is TailnetQuiboPeer => peer !== null)
  return { status: 'ok', peers: peers.sort((a, b) => a.hostName.localeCompare(b.hostName)) }
}

async function readResponse(response: Response): Promise<TailnetPairingResponse | null> {
  try {
    return parseTailnetPairingResponse(await response.json())
  } catch {
    return null
  }
}

function sleep(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    const timer = setTimeout(resolve, ms)
    signal.addEventListener(
      'abort',
      () => {
        clearTimeout(timer)
        resolve()
      },
      { once: true }
    )
  })
}

function settle(response: TailnetPairingResponse | null): TailnetPairingAttemptResult | null {
  if (!response) {
    return { status: 'unreachable' }
  }
  switch (response.status) {
    case 'pending':
      return null
    case 'approved':
    case 'unavailable':
    case 'denied':
    case 'expired':
    case 'rate_limited':
      return response
  }
}

/** Asks a tailnet peer for a pairing offer, waiting on its owner's approval when it prompts. */
export async function requestTailnetPairing(
  args: { ip: string; port: number },
  signal: AbortSignal
): Promise<TailnetPairingAttemptResult> {
  if (
    !isTailnetIpv4(args.ip) ||
    !Number.isInteger(args.port) ||
    args.port < 1 ||
    args.port > 65_535
  ) {
    return { status: 'unreachable' }
  }
  const base = baseUrl(args.ip, args.port)
  const timed = (): AbortSignal =>
    AbortSignal.any([signal, AbortSignal.timeout(REQUEST_TIMEOUT_MS)])
  try {
    let response = await readResponse(
      await fetch(`${base}${TAILNET_PAIRING_REQUEST_PATH}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ deviceName: localTailnetDeviceName() }),
        signal: timed(),
        redirect: 'error'
      })
    )
    while (response?.status === 'pending') {
      const { requestId, pollToken, expiresAt } = response
      if (Date.now() >= expiresAt) {
        return { status: 'expired' }
      }
      await sleep(POLL_INTERVAL_MS, signal)
      if (signal.aborted) {
        return { status: 'cancelled' }
      }
      response = await readResponse(
        await fetch(`${base}${TAILNET_PAIRING_REQUEST_PATH}/${encodeURIComponent(requestId)}`, {
          headers: { [TAILNET_POLL_TOKEN_HEADER]: pollToken },
          signal: timed(),
          redirect: 'error'
        })
      )
    }
    return settle(response) ?? { status: 'unreachable' }
  } catch {
    return signal.aborted ? { status: 'cancelled' } : { status: 'unreachable' }
  }
}
