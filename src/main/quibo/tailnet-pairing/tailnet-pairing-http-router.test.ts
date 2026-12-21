import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http'
import { Readable } from 'node:stream'
import type { AddressInfo } from 'node:net'
import { afterEach, describe, expect, it } from 'vitest'
import { decideTailnetPairing } from '../../../shared/quibo/tailnet-discovery/tailnet-pairing-policy'
import {
  createTailnetPairingHttpRouter,
  type TailnetPairingRouterDeps
} from './tailnet-pairing-http-router'

describe('decideTailnetPairing', () => {
  const whois = { loginName: 'me@example.com', nodeName: 'mini', tagged: false }
  const base = {
    sourceIp: '100.101.1.2',
    localIp: '100.64.0.1',
    whois,
    selfLoginName: 'Me@Example.com'
  }

  it('auto-approves only a same-user peer Tailscale vouches for', () => {
    expect(decideTailnetPairing(base).kind).toBe('auto-approve')
    expect(
      decideTailnetPairing({ ...base, whois: { ...whois, loginName: 'x@example.com' } }).kind
    ).toBe('prompt')
    expect(decideTailnetPairing({ ...base, whois: { ...whois, tagged: true } }).kind).toBe('prompt')
    expect(decideTailnetPairing({ ...base, selfLoginName: null }).kind).toBe('prompt')
    expect(decideTailnetPairing({ ...base, whois: null }).kind).toBe('reject')
  })

  it('rejects sources outside 100.64.0.0/10 and the node itself', () => {
    for (const sourceIp of ['192.168.1.5', '100.128.0.1', '100.63.255.255', '::1', undefined]) {
      expect(decideTailnetPairing({ ...base, sourceIp }).kind).toBe('reject')
    }
    expect(decideTailnetPairing({ ...base, sourceIp: '::ffff:100.64.0.1' }).kind).toBe('reject')
  })
})

// Loopback stands in for the tailnet: the gate must refuse it, since it isn't 100.64.0.0/10.
describe('tailnet pairing router gate', () => {
  let server: Server | null = null
  afterEach(() => server?.close())

  async function serve(deps: Partial<TailnetPairingRouterDeps>): Promise<string> {
    const router = createTailnetPairingHttpRouter({
      pinnedBindHost: () => '127.0.0.1',
      hostName: () => 'mini',
      whois: async () => ({ loginName: 'me@example.com', nodeName: 'mb', tagged: false }),
      selfLoginName: async () => 'me@example.com',
      mintOffer: async () => ({ ok: true, pairingUrl: 'orca://pair#secret' }),
      ...deps
    })
    server = createServer((req, res) => {
      if (!router.handle(req, res)) {
        res.writeHead(418).end()
      }
    })
    await new Promise<void>((resolve) => server!.listen(0, '127.0.0.1', resolve))
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: a TCP listener's address() is AddressInfo.
    return `http://127.0.0.1:${(server!.address() as AddressInfo).port}`
  }

  it('answers 404 and never mints off the tailnet', async () => {
    let minted = false
    const url = await serve({
      mintOffer: async () => {
        minted = true
        return { ok: true, pairingUrl: 'orca://pair#secret' }
      }
    })
    const hello = await fetch(`${url}/quibo/tailnet/v1/hello`)
    const pair = await fetch(`${url}/quibo/tailnet/v1/pairing.request`, {
      method: 'POST',
      body: JSON.stringify({ deviceName: 'mb' })
    })
    expect([hello.status, pair.status]).toEqual([404, 404])
    expect(await pair.text()).toBe('')
    expect(minted).toBe(false)
    expect((await fetch(`${url}/other`)).status).toBe(418)
  })
})

type Reply = { status: number; body: Record<string, unknown> }

function call(
  router: ReturnType<typeof createTailnetPairingHttpRouter>,
  init: { method: string; path: string; from: string; body?: unknown; token?: string }
): Promise<Reply> {
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the router reads only the fields assigned below.
  const req = Readable.from(
    init.body ? [Buffer.from(JSON.stringify(init.body))] : []
  ) as unknown as IncomingMessage
  Object.assign(req, {
    method: init.method,
    url: init.path,
    headers: init.token ? { 'x-quibo-poll-token': init.token } : {},
    socket: { localAddress: '100.64.0.1', remoteAddress: `::ffff:${init.from}` }
  })
  return new Promise((resolve) => {
    let status = 0
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the router calls only writeHead/end/headersSent.
    const res = {
      headersSent: false,
      writeHead: (code: number) => {
        status = code
        return res
      },
      end: (payload?: string) => resolve({ status, body: payload ? JSON.parse(payload) : {} })
    } as unknown as ServerResponse
    expect(router.handle(req, res)).toBe(true)
  })
}

describe('tailnet pairing approval hand-off', () => {
  it('gives an approved offer only to the requesting peer with its token, once', async () => {
    let approve: (ok: boolean) => void = () => {}
    const router = createTailnetPairingHttpRouter({
      pinnedBindHost: () => '100.64.0.1',
      hostName: () => 'mini',
      whois: async () => ({ loginName: 'guest@example.com', nodeName: 'mb', tagged: false }),
      selfLoginName: async () => 'me@example.com',
      mintOffer: async (_address, name) => ({ ok: true, pairingUrl: `orca://pair#${name}` }),
      askApproval: () => new Promise((resolve) => (approve = resolve))
    })
    const peer = '100.101.1.2'
    const hello = await call(router, { method: 'GET', path: '/quibo/tailnet/v1/hello', from: peer })
    expect(hello.body).toEqual({ quibo: 1, name: 'mini' })

    const asked = await call(router, {
      method: 'POST',
      path: '/quibo/tailnet/v1/pairing.request',
      from: peer,
      body: { deviceName: 'mb' }
    })
    expect(asked.status).toBe(202)
    const poll = `/quibo/tailnet/v1/pairing.request/${String(asked.body.requestId)}`
    const token = String(asked.body.pollToken)

    approve(true)
    await Promise.resolve()
    const otherPeer = await call(router, { method: 'GET', path: poll, from: '100.101.9.9', token })
    const wrongToken = await call(router, { method: 'GET', path: poll, from: peer, token: 'nope' })
    expect([otherPeer.body.status, wrongToken.body.status]).toEqual(['expired', 'expired'])

    const handed = await call(router, { method: 'GET', path: poll, from: peer, token })
    expect(handed.body).toEqual({ status: 'approved', pairingUrl: 'orca://pair#mb' })
    const again = await call(router, { method: 'GET', path: poll, from: peer, token })
    expect(again.body.status).toBe('expired')
    router.dispose()
  })
})
