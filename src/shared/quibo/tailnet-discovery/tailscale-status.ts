import { isTailnetIpv4 } from './tailnet-address'

export type TailnetPeer = {
  hostName: string
  dnsName: string
  os: string
  ip: string
  loginName: string | null
  /** A node shared into this tailnet from another one. */
  sharedIn: boolean
}

export type TailnetStatus = {
  selfLoginName: string | null
  selfIp: string | null
  peers: TailnetPeer[]
}

function field(value: unknown, key: string): unknown {
  return value !== null && typeof value === 'object' ? Reflect.get(value, key) : undefined
}

function str(value: unknown): string {
  return typeof value === 'string' ? value : ''
}

function firstTailnetIp(node: unknown): string | null {
  const ips: unknown = field(node, 'TailscaleIPs')
  const list: unknown[] = Array.isArray(ips) ? ips : []
  const ip = list.find((candidate) => isTailnetIpv4(str(candidate)))
  return typeof ip === 'string' ? ip : null
}

/** Tagged nodes report this pseudo user; two tagged nodes are not "the same person". */
const TAGGED_LOGIN = 'tagged-devices'

function cleanLogin(value: unknown): string | null {
  const login = str(value).trim()
  return login && login !== TAGGED_LOGIN ? login : null
}

function loginOf(users: unknown, userId: unknown): string | null {
  return cleanLogin(field(field(users, String(userId)), 'LoginName'))
}

/** Parses `tailscale status --json` (or LocalAPI /localapi/v0/status); keeps online peers with a tailnet IPv4. */
export function parseTailscaleStatus(raw: unknown): TailnetStatus {
  const users = field(raw, 'User')
  const self = field(raw, 'Self')
  const peerMap = field(raw, 'Peer')
  const nodes: unknown[] =
    peerMap !== null && typeof peerMap === 'object' ? Object.values(peerMap) : []
  const peers: TailnetPeer[] = []
  for (const node of nodes) {
    const ip = field(node, 'Online') === true ? firstTailnetIp(node) : null
    if (!ip) {
      continue
    }
    peers.push({
      hostName: str(field(node, 'HostName')),
      dnsName: str(field(node, 'DNSName')).replace(/\.$/, ''),
      os: str(field(node, 'OS')),
      ip,
      loginName: loginOf(users, field(node, 'UserID')),
      sharedIn: field(node, 'ShareeNode') === true
    })
  }
  return {
    selfLoginName: self === undefined ? null : loginOf(users, field(self, 'UserID')),
    selfIp: self === undefined ? null : firstTailnetIp(self),
    peers
  }
}

export type TailnetWhois = { loginName: string | null; nodeName: string }

/** Parses `tailscale whois --json <ip>` (or LocalAPI /localapi/v0/whois). */
export function parseTailscaleWhois(raw: unknown): TailnetWhois {
  const node = field(raw, 'Node')
  return {
    loginName: cleanLogin(field(field(raw, 'UserProfile'), 'LoginName')),
    nodeName: str(field(node, 'ComputedName')) || str(field(node, 'Name')).replace(/\.$/, '')
  }
}

export type TailnetPairingVerdict = 'auto-approve' | 'ask' | 'reject'

/**
 * Auto-approve only a non-shared peer of this tailnet owned by the same Tailscale user as this host.
 * A source this tailnet doesn't list (or tailscale can't name) is rejected outright.
 */
export function decideTailnetPairing(
  status: TailnetStatus,
  sourceIp: string,
  whois: TailnetWhois | null
): TailnetPairingVerdict {
  const peer = status.peers.find((candidate) => candidate.ip === sourceIp)
  if (!peer || !whois) {
    return 'reject'
  }
  if (
    !peer.sharedIn &&
    status.selfLoginName !== null &&
    whois.loginName !== null &&
    whois.loginName === status.selfLoginName &&
    peer.loginName === status.selfLoginName
  ) {
    return 'auto-approve'
  }
  return 'ask'
}
