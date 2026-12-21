import { execFile } from 'node:child_process'
import { existsSync } from 'node:fs'
import type { QuiboTailnetPairResult, QuiboTailnetServer } from './tailnet-discovery-contract'
import { pairingUrlTargetsPeer } from './tailnet-pairing-url'

export const QUIBO_TAILNET_PORT = 6768
export const QUIBO_TAILNET_HELLO_PATH = '/quibo/tailnet/hello'
export const QUIBO_TAILNET_PAIR_PATH = '/quibo/tailnet/pair-request'
const HELLO_TIMEOUT_MS = 1_500
// Covers the target's approve/deny prompt, which itself gives up after 60s.
export const PAIR_REQUEST_TIMEOUT_MS = 75_000
const TAGGED_DEVICES_LOGIN = 'tagged-devices'

export type QuiboTailnetHello = { service: 'quibo'; protocol: 1; name: string }

export type TailnetPeer = {
  hostName: string
  dnsName: string
  ip: string
  os: string
  online: boolean
  loginName: string | null
}

export type TailnetStatus = {
  selfLoginName: string | null
  selfIps: string[]
  peers: TailnetPeer[]
}

export type TailnetWhois = { loginName: string | null; hostName: string | null }

export type DiscoveredQuibo = QuiboTailnetServer
export type TailnetPairResult = QuiboTailnetPairResult

/** True only for Tailscale's CGNAT range 100.64.0.0/10, IPv4-mapped forms included. */
export function isTailnetIPv4(address: string | undefined | null): boolean {
  if (!address) {
    return false
  }
  const bare = address.toLowerCase().replace(/^::ffff:/, '')
  const match = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(bare)
  if (!match) {
    return false
  }
  const octets = match.slice(1).map(Number)
  if (octets.some((octet) => octet > 255)) {
    return false
  }
  return octets[0] === 100 && octets[1] >= 64 && octets[1] <= 127
}

export function normalizeTailnetIPv4(address: string): string {
  return address.toLowerCase().replace(/^::ffff:/, '')
}

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' ? (value as Record<string, unknown>) : {}
}

function str(value: unknown): string {
  return typeof value === 'string' ? value : ''
}

function loginOf(users: Record<string, unknown>, userId: unknown): string | null {
  return str(record(users[String(userId)]).LoginName) || null
}

/** Parses `tailscale status --json` (same shape as LocalAPI /localapi/v0/status). */
export function parseTailscaleStatus(raw: unknown): TailnetStatus {
  const root = record(raw)
  const users = record(root.User)
  const self = record(root.Self)
  const peers: TailnetPeer[] = []
  for (const value of Object.values(record(root.Peer))) {
    const peer = record(value)
    const ips = Array.isArray(peer.TailscaleIPs) ? peer.TailscaleIPs.map(str) : []
    const ip = ips.find(isTailnetIPv4)
    if (!ip) {
      continue
    }
    peers.push({
      hostName: str(peer.HostName) || ip,
      dnsName: str(peer.DNSName).replace(/\.$/, ''),
      ip,
      os: str(peer.OS),
      online: peer.Online === true,
      loginName: loginOf(users, peer.UserID)
    })
  }
  return {
    selfLoginName: loginOf(users, self.UserID),
    selfIps: Array.isArray(self.TailscaleIPs) ? self.TailscaleIPs.map(str) : [],
    peers
  }
}

/** Parses `tailscale whois --json <ip>`. */
export function parseTailscaleWhois(raw: unknown): TailnetWhois {
  const root = record(raw)
  return {
    loginName: str(record(root.UserProfile).LoginName) || null,
    hostName: str(record(root.Node).ComputedName) || str(record(root.Node).Name) || null
  }
}

/**
 * Auto-approve only when the requester is a node of this tailnet owned by the same Tailscale user.
 * Shared-in nodes carry their own owner's login and tagged nodes have no person, so both prompt.
 */
export function tailnetPairingVerdict(
  selfLoginName: string | null,
  requester: TailnetWhois
): 'auto' | 'prompt' {
  const login = requester.loginName
  if (!selfLoginName || !login || login === TAGGED_DEVICES_LOGIN) {
    return 'prompt'
  }
  return login.toLowerCase() === selfLoginName.toLowerCase() ? 'auto' : 'prompt'
}

function tailscaleBinaries(): string[] {
  if (process.platform === 'darwin') {
    return ['tailscale', '/Applications/Tailscale.app/Contents/MacOS/Tailscale']
  }
  if (process.platform === 'win32') {
    return ['tailscale.exe', 'C:\\Program Files\\Tailscale\\tailscale.exe']
  }
  return ['tailscale']
}

function execJson(binary: string, args: string[]): Promise<unknown> {
  return new Promise((resolve, reject) => {
    execFile(
      binary,
      args,
      { timeout: 5_000, maxBuffer: 8 * 1024 * 1024, windowsHide: true },
      (error, stdout) => {
        if (error) {
          reject(error)
          return
        }
        try {
          resolve(JSON.parse(stdout))
        } catch (parseError) {
          reject(parseError)
        }
      }
    )
  })
}

export async function runTailscaleJson(args: string[]): Promise<unknown> {
  let lastError: unknown = new Error('tailscale CLI not found')
  for (const binary of tailscaleBinaries()) {
    if (binary.includes('/') || binary.includes('\\')) {
      if (!existsSync(binary)) {
        continue
      }
    }
    try {
      return await execJson(binary, args)
    } catch (error) {
      lastError = error
      // A missing binary moves to the next candidate; a real failure from tailscale stops here.
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
        throw error
      }
    }
  }
  throw lastError
}

export async function readTailnetStatus(): Promise<TailnetStatus> {
  return parseTailscaleStatus(await runTailscaleJson(['status', '--json']))
}

export async function whoisTailnetPeer(ip: string): Promise<TailnetWhois> {
  return parseTailscaleWhois(await runTailscaleJson(['whois', '--json', ip]))
}

function hostUrl(ip: string, port: number, path: string): string {
  return `http://${ip}:${port}${path}`
}

/** Unauthenticated hello: tells a Quibo runtime apart from anything else on the port. No secrets. */
export async function probeQuiboHello(
  ip: string,
  port = QUIBO_TAILNET_PORT,
  timeoutMs = HELLO_TIMEOUT_MS
): Promise<QuiboTailnetHello | null> {
  try {
    const response = await fetch(hostUrl(ip, port, QUIBO_TAILNET_HELLO_PATH), {
      signal: AbortSignal.timeout(timeoutMs)
    })
    if (!response.ok) {
      return null
    }
    const body = record(await response.json())
    return body.service === 'quibo' && body.protocol === 1
      ? { service: 'quibo', protocol: 1, name: str(body.name).slice(0, 128) }
      : null
  } catch {
    return null
  }
}

export async function discoverTailnetQuibos(
  status?: TailnetStatus,
  port = QUIBO_TAILNET_PORT
): Promise<DiscoveredQuibo[]> {
  const { peers } = status ?? (await readTailnetStatus())
  const found = await Promise.all(
    peers
      .filter((peer) => peer.online)
      .map(async (peer) => {
        const hello = await probeQuiboHello(peer.ip, port)
        return hello
          ? { name: hello.name || peer.hostName, hostName: peer.hostName, ip: peer.ip, os: peer.os }
          : null
      })
  )
  return found
    .filter((entry): entry is DiscoveredQuibo => entry !== null)
    .sort((a, b) => a.name.localeCompare(b.name))
}

export async function requestTailnetPairing(
  ip: string,
  deviceName: string,
  port = QUIBO_TAILNET_PORT
): Promise<TailnetPairResult> {
  if (!isTailnetIPv4(ip)) {
    return { status: 'unreachable', message: 'Not a tailnet address.' }
  }
  try {
    const response = await fetch(hostUrl(ip, port, QUIBO_TAILNET_PAIR_PATH), {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ deviceName: deviceName.slice(0, 64) }),
      signal: AbortSignal.timeout(PAIR_REQUEST_TIMEOUT_MS)
    })
    const body = record(await response.json().catch(() => ({})))
    if (body.status === 'approved' && typeof body.pairingUrl === 'string') {
      return pairingUrlTargetsPeer(body.pairingUrl, ip)
        ? { status: 'approved', pairingUrl: body.pairingUrl }
        : { status: 'unavailable', message: 'The server returned a link for a different address.' }
    }
    const status = body.status
    return status === 'denied' || status === 'rate_limited' || status === 'unavailable'
      ? { status, message: str(body.message) || undefined }
      : { status: 'unavailable', message: `Unexpected reply (HTTP ${response.status}).` }
  } catch {
    return { status: 'unreachable' }
  }
}
