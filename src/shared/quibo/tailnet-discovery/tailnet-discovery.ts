import { readTailnetStatus, TailscaleUnavailableError } from './tailscale-cli'
import {
  QUIBO_RUNTIME_DEFAULT_PORT,
  TAILNET_HELLO_PATH,
  TailnetHelloSchema,
  type TailnetDiscoveryResult,
  type TailnetQuiboServer
} from './tailnet-pairing-contract'
import type { TailnetPeer } from './tailscale-status'

const PROBE_TIMEOUT_MS = 1500
const MAX_PROBED_PEERS = 64

function hostForUrl(ip: string): string {
  return ip.includes(':') ? `[${ip}]` : ip
}

async function probePeer(peer: TailnetPeer, port: number): Promise<TailnetQuiboServer | null> {
  try {
    const response = await fetch(`http://${hostForUrl(peer.ip)}:${port}${TAILNET_HELLO_PATH}`, {
      signal: AbortSignal.timeout(PROBE_TIMEOUT_MS),
      redirect: 'error'
    })
    if (!response.ok) {
      return null
    }
    const hello = TailnetHelloSchema.safeParse(await response.json())
    if (!hello.success || !hello.data.pairing) {
      return null
    }
    return {
      name: hello.data.name || peer.hostName,
      hostName: peer.hostName,
      dnsName: peer.dnsName,
      os: peer.os,
      address: peer.ip,
      port,
      sameUser: false
    }
  } catch {
    return null
  }
}

/** Lists online tailnet peers that answer the unauthenticated Quibo hello. */
export async function discoverTailnetQuiboServers(
  port = QUIBO_RUNTIME_DEFAULT_PORT
): Promise<TailnetDiscoveryResult> {
  try {
    const status = await readTailnetStatus()
    const peers = status.peers.slice(0, MAX_PROBED_PEERS)
    const found = await Promise.all(peers.map((peer) => probePeer(peer, port)))
    const servers = found.flatMap((server, index) =>
      server
        ? [
            {
              ...server,
              sameUser:
                status.selfLoginName !== null &&
                !peers[index].sharedIn &&
                peers[index].loginName === status.selfLoginName
            }
          ]
        : []
    )
    return { ok: true, servers: servers.sort((a, b) => a.name.localeCompare(b.name)) }
  } catch (error) {
    if (error instanceof TailscaleUnavailableError) {
      return { ok: false, reason: error.reason }
    }
    return {
      ok: false,
      reason: 'failed',
      detail: error instanceof Error ? error.message : undefined
    }
  }
}
