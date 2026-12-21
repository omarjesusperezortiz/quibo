import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { afterEach, describe, expect, it } from 'vitest'
import { isTailnetIPv4, tailnetPairingVerdict } from '../../../../../shared/quibo/tailnet-discovery'
import { createQuiboTailnetHttpHandler, type QuiboTailnetHttpOptions } from './quibo-tailnet-http'

let server: Server | null = null
afterEach(() => server?.close())

// Loopback stands in for the tailnet: the handler sees the faked source via the socket property.
async function post(options: Partial<QuiboTailnetHttpOptions>, source: string) {
  const handler = createQuiboTailnetHttpHandler({
    listenHost: '100.100.1.1',
    name: () => 'mini',
    createOffer: async () => ({ pairingUrl: 'orca://pair#secret' }),
    whois: async () => ({ loginName: 'me@example.com', hostName: 'laptop' }),
    selfLoginName: async () => 'me@example.com',
    ...options
  })
  server = createServer((request, response) => {
    Object.defineProperty(request.socket, 'remoteAddress', { value: source })
    if (!handler(request, response)) {
      response.writeHead(418).end()
    }
  })
  await new Promise<void>((resolve) => server!.listen(0, '127.0.0.1', resolve))
  const { port } = server.address() as AddressInfo
  const response = await fetch(`http://127.0.0.1:${port}/quibo/tailnet/pair-request`, {
    method: 'POST',
    body: JSON.stringify({ deviceName: 'laptop' })
  })
  return { code: response.status, body: (await response.json()) as Record<string, unknown> }
}

describe('tailnet pairing boundary', () => {
  it('accepts only 100.64.0.0/10', () => {
    expect(['100.64.0.1', '100.127.255.255', '::ffff:100.100.1.2'].every(isTailnetIPv4)).toBe(true)
    expect(
      ['100.63.255.255', '100.128.0.1', '10.0.0.1', '0.0.0.0', '100.64.0.300', ''].some(
        isTailnetIPv4
      )
    ).toBe(false)
  })

  it('auto-approves only the same Tailscale login, never tagged or unknown owners', () => {
    expect(
      tailnetPairingVerdict('Me@Example.com', { loginName: 'me@example.com', hostName: null })
    ).toBe('auto')
    expect(
      tailnetPairingVerdict('me@example.com', { loginName: 'other@example.com', hostName: null })
    ).toBe('prompt')
    expect(
      tailnetPairingVerdict('tagged-devices', { loginName: 'tagged-devices', hostName: null })
    ).toBe('prompt')
    expect(tailnetPairingVerdict(null, { loginName: null, hostName: null })).toBe('prompt')
  })

  it('returns a link to the same owner on the tailnet', async () => {
    const { code, body } = await post({}, '100.100.1.2')
    expect(code).toBe(200)
    expect(body).toEqual({ status: 'approved', pairingUrl: 'orca://pair#secret' })
  })

  it('refuses non-tailnet sources and non-tailnet listeners', async () => {
    expect((await post({}, '192.168.1.5')).code).toBe(404)
    expect((await post({ listenHost: '0.0.0.0' }, '100.100.1.2')).code).toBe(404)
  })

  it('denies another owner when no one can approve, and when the owner declines', async () => {
    const other = { whois: async () => ({ loginName: 'other@example.com', hostName: null }) }
    expect((await post(other, '100.100.1.2')).body.status).toBe('denied')
    server?.close()
    const declined = await post({ ...other, approve: () => async () => false }, '100.100.1.2')
    expect(declined.body.status).toBe('denied')
  })
})
