import { isTailnetIpv4, normalizeIpv4 } from './tailnet-address'
import type { TailnetWhois } from './tailscale-status'

export type TailnetPairingDecision =
  | { kind: 'auto-approve' }
  | { kind: 'prompt' }
  | { kind: 'reject'; reason: 'not_tailnet' | 'self' | 'unknown_peer' }

/**
 * Auto-approve only a peer Tailscale vouches for (whois resolves it, so it is in this node's
 * netmap) and that belongs to the same Tailscale user. Tagged nodes have no user, so they prompt.
 */
export function decideTailnetPairing(input: {
  sourceIp: string | undefined
  localIp: string | undefined
  whois: TailnetWhois | null
  selfLoginName: string | null
}): TailnetPairingDecision {
  const source = normalizeIpv4(input.sourceIp)
  if (!source || !isTailnetIpv4(source)) {
    return { kind: 'reject', reason: 'not_tailnet' }
  }
  if (source === normalizeIpv4(input.localIp)) {
    return { kind: 'reject', reason: 'self' }
  }
  if (!input.whois) {
    return { kind: 'reject', reason: 'unknown_peer' }
  }
  const peer = input.whois.tagged ? null : input.whois.loginName?.trim().toLowerCase()
  const self = input.selfLoginName?.trim().toLowerCase()
  return peer && self && peer === self ? { kind: 'auto-approve' } : { kind: 'prompt' }
}

/** Fixed-window counter per key; bounded so a scan of many sources can't grow it without limit. */
export class TailnetRateLimiter {
  private readonly hits = new Map<string, { start: number; count: number }>()

  constructor(
    private readonly limit: number,
    private readonly windowMs: number,
    private readonly now: () => number = Date.now,
    private readonly maxKeys = 256
  ) {}

  allow(key: string): boolean {
    const at = this.now()
    const entry = this.hits.get(key)
    if (!entry || at - entry.start >= this.windowMs) {
      if (!entry && this.hits.size >= this.maxKeys) {
        this.prune(at)
        if (this.hits.size >= this.maxKeys) {
          return false
        }
      }
      this.hits.set(key, { start: at, count: 1 })
      return true
    }
    entry.count += 1
    return entry.count <= this.limit
  }

  private prune(at: number): void {
    for (const [key, entry] of this.hits) {
      if (at - entry.start >= this.windowMs) {
        this.hits.delete(key)
      }
    }
  }
}
