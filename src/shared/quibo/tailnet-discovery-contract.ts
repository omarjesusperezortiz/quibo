export type QuiboTailnetServer = { name: string; hostName: string; ip: string; os: string }

export type QuiboTailnetDiscovery =
  | { ok: true; servers: QuiboTailnetServer[] }
  | { ok: false; reason: 'tailscale_unavailable' }

export type QuiboTailnetPairResult =
  | { status: 'approved'; pairingUrl: string }
  | { status: 'denied' | 'rate_limited' | 'unavailable' | 'unreachable'; message?: string }

export type QuiboTailnetApi = {
  discover: () => Promise<QuiboTailnetDiscovery>
  requestPairing: (args: { ip: string }) => Promise<QuiboTailnetPairResult>
}
