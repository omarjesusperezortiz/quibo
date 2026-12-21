import { createServer, type Server } from 'node:http'
import { afterEach, describe, expect, it } from 'vitest'
import { isTailnetIpv4 } from './tailnet-address'
import { createTailnetPairingHttpHandler } from './tailnet-pairing-server'
import { decideTailnetPairing, parseTailscaleStatus, parseTailscaleWhois } from './tailscale-status'

const STATUS = parseTailscaleStatus({
  Self: { UserID: 1, TailscaleIPs: ['100.100.1.1'], Online: true },
  User: { '1': { LoginName: 'omar@example.com' }, '2': { LoginName: 'guest@example.com' } },
  Peer: {
    a: { HostName: 'macbook', UserID: 1, TailscaleIPs: ['100.100.1.2', 'fd7a::2'], Online: true },
    b: { HostName: 'guest', UserID: 2, TailscaleIPs: ['100.100.1.3'], Online: true },
    c: {
      HostName: 'shared',
      UserID: 1,
      TailscaleIPs: ['100.100.1.4'],
      Online: true,
      ShareeNode: true
    },
    d: { HostName: 'offline', UserID: 1, TailscaleIPs: ['100.100.1.5'], Online: false }
  }
})
const whois = (login: string) =>
  parseTailscaleWhois({ UserProfile: { LoginName: login }, Node: { ComputedName: 'x' } })

describe('tailnet pairing security', () => {
  it('accepts only 100.64.0.0/10', () => {
    expect(['100.64.0.0', '100.127.255.255', '::ffff:100.100.1.2'].every(isTailnetIpv4)).toBe(true)
    expect(
      [
        '100.63.255.255',
        '100.128.0.0',
        '10.0.0.1',
        '127.0.0.1',
        '0.0.0.0',
        '100.64.0',
        'fd7a::2'
      ].some(isTailnetIpv4)
    ).toBe(false)
  })

  it('auto-approves only a same-user, non-shared peer; rejects strangers to the tailnet', () => {
    expect(decideTailnetPairing(STATUS, '100.100.1.2', whois('omar@example.com'))).toBe(
      'auto-approve'
    )
    expect(decideTailnetPairing(STATUS, '100.100.1.3', whois('guest@example.com'))).toBe('ask')
    expect(decideTailnetPairing(STATUS, '100.100.1.4', whois('omar@example.com'))).toBe('ask')
    // whois disagreeing with the status owner never auto-approves.
    expect(decideTailnetPairing(STATUS, '100.100.1.3', whois('omar@example.com'))).toBe('ask')
    expect(decideTailnetPairing(STATUS, '100.100.1.5', whois('omar@example.com'))).toBe('reject')
    expect(decideTailnetPairing(STATUS, '100.100.9.9', whois('omar@example.com'))).toBe('reject')
    expect(decideTailnetPairing(STATUS, '100.100.1.2', null)).toBe('reject')
    // Two tagged nodes are not the same person.
    const tagged = parseTailscaleStatus({
      Self: { UserID: 9 },
      User: { '9': { LoginName: 'tagged-devices' } },
      Peer: { a: { UserID: 9, TailscaleIPs: ['100.100.1.2'], Online: true } }
    })
    expect(decideTailnetPairing(tagged, '100.100.1.2', whois('tagged-devices'))).toBe('ask')
  })

  let server: Server | null = null
  afterEach(() => server?.close())

  it('refuses non-tailnet sources before minting anything', async () => {
    let minted = 0
    const handler = createTailnetPairingHttpHandler({
      hostName: () => 'mini',
      createPairingUrl: async () => `quibo://pair?code=${++minted}`,
      readStatus: async () => STATUS,
      whois: async () => whois('omar@example.com')
    })
    server = createServer((req, res) => {
      if (!handler(req, res)) {
        res.writeHead(404).end()
      }
    })
    await new Promise<void>((resolve) => server!.listen(0, '127.0.0.1', resolve))
    const address = server.address()
    const base = `http://127.0.0.1:${typeof address === 'object' && address ? address.port : 0}`
    const hello = await fetch(`${base}/quibo/v1/hello`)
    const request = await fetch(`${base}/quibo/v1/pairing-request`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ deviceName: 'x', nonce: 'a'.repeat(43) })
    })
    expect([hello.status, request.status]).toEqual([403, 403])
    expect(minted).toBe(0)
  })
})
