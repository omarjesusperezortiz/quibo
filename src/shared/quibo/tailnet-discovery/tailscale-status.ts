import { asJsonRecord } from './json-record'
import { isTailnetIpv4 } from './tailnet-address'

export type TailnetPeer = {
  hostName: string
  /** MagicDNS name without the trailing dot, or null when MagicDNS is off. */
  dnsName: string | null
  os: string | null
  /** First tailnet IPv4 address; peers without one are dropped. */
  ip: string
  online: boolean
  loginName: string | null
}

export type TailnetStatus = {
  running: boolean
  tailnetName: string | null
  self: { hostName: string; ip: string | null; loginName: string | null } | null
  peers: TailnetPeer[]
}

function str(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value.trim() : null
}

function firstTailnetIp(ips: unknown): string | null {
  if (!Array.isArray(ips)) {
    return null
  }
  return ips.find((ip): ip is string => typeof ip === 'string' && isTailnetIpv4(ip)) ?? null
}

function loginNameOf(users: unknown, userId: unknown): string | null {
  if (typeof userId !== 'number' && typeof userId !== 'string') {
    return null
  }
  return str(asJsonRecord(asJsonRecord(users)?.[String(userId)])?.LoginName)
}

function dnsNameOf(raw: unknown): string | null {
  const name = str(raw)
  return name ? name.replace(/\.$/, '') : null
}

/** Parses `tailscale status --json` (same shape as LocalAPI /localapi/v0/status). */
export function parseTailscaleStatus(json: unknown): TailnetStatus {
  const root = asJsonRecord(json)
  if (!root) {
    return { running: false, tailnetName: null, self: null, peers: [] }
  }
  const selfNode = asJsonRecord(root.Self)
  const self = selfNode
    ? {
        hostName: str(selfNode.HostName) ?? '',
        ip: firstTailnetIp(selfNode.TailscaleIPs),
        loginName: loginNameOf(root.User, selfNode.UserID)
      }
    : null
  const peers: TailnetPeer[] = []
  for (const value of Object.values(asJsonRecord(root.Peer) ?? {})) {
    const node = asJsonRecord(value)
    const ip = firstTailnetIp(node?.TailscaleIPs)
    // Mullvad exit nodes are listed as peers but never run Quibo.
    if (!node || !ip || (Array.isArray(node.Tags) && node.Tags.includes('tag:mullvad-exit-node'))) {
      continue
    }
    const dnsName = dnsNameOf(node.DNSName)
    peers.push({
      // Phones report HostName "localhost"; the MagicDNS label is unique.
      hostName: dnsName?.split('.')[0] || str(node.HostName) || ip,
      dnsName,
      os: str(node.OS),
      ip,
      online: node.Online === true,
      loginName: loginNameOf(root.User, node.UserID)
    })
  }
  return {
    running: root.BackendState === 'Running',
    tailnetName: str(asJsonRecord(root.CurrentTailnet)?.Name),
    self,
    peers
  }
}

export type TailnetWhois = { loginName: string | null; nodeName: string | null; tagged: boolean }

/** Parses `tailscale whois --json <ip>` (LocalAPI /localapi/v0/whois). */
export function parseTailscaleWhois(json: unknown): TailnetWhois | null {
  const root = asJsonRecord(json)
  const node = asJsonRecord(root?.Node)
  if (!root || !node) {
    return null
  }
  const tagged = Array.isArray(node.Tags) && node.Tags.length > 0
  return {
    // Tagged nodes report a placeholder owner ("tagged-devices"); they are never a person.
    loginName: tagged ? null : str(asJsonRecord(root.UserProfile)?.LoginName),
    nodeName: str(node.ComputedName) ?? dnsNameOf(node.Name),
    tagged
  }
}
