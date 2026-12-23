import { createServer, request, type Server } from 'node:http'
import { afterEach, describe, expect, it } from 'vitest'
import { isTailnetIPv4, tailnetPairingVerdict } from '../../../../quibo-tailnet/tailnet-discovery'
import { createQuiboTailnetHttpHandler, type QuiboTailnetHttpOptions } from './quibo-tailnet-http'

let server: Server | null = null
afterEach(() => server?.close())

// Loopback stands in for the tailnet: the handler sees the faked source via the socket property.
async function post(
  options: Partial<QuiboTailnetHttpOptions>,
  source: string,
  headers: Record<string, string> = { host: '100.100.1.1:6768' }
) {
  const handler = createQuiboTailnetHttpHandler({
    listenHost: '100.100.1.1',
    name: () => 'mini',
    createOffer: async () => ({ pairingUrl: 'orca://pair#secret' }),
    whois: async () => ({ loginName: 'me@example.com', hostName: 'laptop' }),
    selfLoginName: async () => 'me@example.com',
    ...options
  })
  server = createServer((incoming, response) => {
    Object.defineProperty(incoming.socket, 'remoteAddress', { value: source })
    if (!handler(incoming, response)) {
      response.writeHead(418).end()
    }
  })
  await new Promise<void>((resolve) => server!.listen(0, '127.0.0.1', resolve))
  const address = server.address()
  const port = address && typeof address === 'object' ? address.port : 0
  return await new Promise<{ code: number; body: Record<string, unknown> }>((resolve, reject) => {
    const outgoing = request(
      { host: '127.0.0.1', port, path: '/quibo/tailnet/pair-request', method: 'POST', headers },
      (response) => {
        let text = ''
        response.on('data', (chunk) => (text += chunk))
        response.on('end', () =>
          resolve({ code: response.statusCode ?? 0, body: JSON.parse(text || '{}') })
        )
      }
    )
    outgoing.on('error', reject)
    outgoing.end(JSON.stringify({ deviceName: 'laptop' }))
  })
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

  it('refuses rebinding hosts and any browser Origin before minting a link', async () => {
    const rejected: Record<string, string>[] = [
      { host: 'evil.example:6768' },
      { host: '100.100.1.2:6768' },
      { host: '127.0.0.1:6768' },
      { host: '100.100.1.1:6768', origin: 'http://100.100.1.1:6768' },
      { host: '100.100.1.1', origin: 'null' }
    ]
    for (const headers of rejected) {
      const { code, body } = await post({}, '100.100.1.2', headers)
      server?.close()
      expect({ headers, code, pairingUrl: body.pairingUrl }).toEqual({
        headers,
        code: 403,
        pairingUrl: undefined
      })
    }
    expect((await post({}, '100.100.1.2', { host: '100.100.1.1' })).code).toBe(200)
  })

  it('denies another owner when no one can approve, and when the owner declines', async () => {
    const other = { whois: async () => ({ loginName: 'other@example.com', hostName: null }) }
    expect((await post(other, '100.100.1.2')).body.status).toBe('denied')
    server?.close()
    const declined = await post({ ...other, approve: () => async () => false }, '100.100.1.2')
    expect(declined.body.status).toBe('denied')
  })
})
