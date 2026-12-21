import { z } from 'zod'
import { lazyZodSchema } from '../../schema/lazy-zod-schema'

/** The runtime's default direct port; discovery probes it on every online peer. */
export const QUIBO_RUNTIME_DEFAULT_PORT = 6768
export const TAILNET_HELLO_PATH = '/quibo/v1/hello'
/** pairing.request: POST to create, GET `${path}/<id>` with the nonce header to poll. */
export const TAILNET_PAIRING_REQUEST_PATH = '/quibo/v1/pairing-request'
export const TAILNET_PAIRING_NONCE_HEADER = 'x-quibo-pairing-nonce'
export const TAILNET_PAIRING_MAX_BODY_BYTES = 2048
/** How long a request waits for the owner before it expires. */
export const TAILNET_PAIRING_REQUEST_TTL_MS = 120_000

/** Carries no secrets: it only says a Quibo runtime listens here. */
export const TailnetHelloSchema = lazyZodSchema(() =>
  z.object({
    quibo: z.literal(1),
    name: z.string().max(128),
    pairing: z.boolean()
  })
)

export type TailnetHello = z.infer<typeof TailnetHelloSchema>

export const TailnetPairingRequestBodySchema = lazyZodSchema(() =>
  z
    .object({
      deviceName: z.string().trim().min(1).max(128),
      nonce: z.string().regex(/^[A-Za-z0-9_-]{32,128}$/)
    })
    .strict()
)

export const TailnetPairingRequestCreatedSchema = lazyZodSchema(() =>
  z.object({
    requestId: z.string().regex(/^[A-Za-z0-9_-]{16,64}$/),
    status: z.literal('pending')
  })
)

export const TailnetPairingRequestStateSchema = lazyZodSchema(() =>
  z.discriminatedUnion('status', [
    z.object({ status: z.literal('pending') }),
    z.object({ status: z.literal('denied') }),
    z.object({ status: z.literal('expired') }),
    z.object({ status: z.literal('failed') }),
    z.object({ status: z.literal('approved'), pairingUrl: z.string().min(1).max(8192) })
  ])
)

export type TailnetPairingRequestState = z.infer<typeof TailnetPairingRequestStateSchema>

/** One runtime found on the tailnet; `address` is the peer's tailnet IPv4. */
export type TailnetQuiboServer = {
  name: string
  hostName: string
  dnsName: string
  os: string
  address: string
  port: number
  sameUser: boolean
}

export type TailnetDiscoveryResult =
  | { ok: true; servers: TailnetQuiboServer[] }
  | { ok: false; reason: 'tailscale-missing' | 'tailscale-stopped' | 'failed'; detail?: string }

export type TailnetPairingOutcome =
  | { ok: true; pairingUrl: string }
  | { ok: false; reason: 'denied' | 'expired' | 'unreachable' | 'rate-limited' | 'failed' }
