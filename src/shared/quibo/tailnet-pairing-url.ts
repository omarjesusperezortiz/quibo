import { parsePairingCode } from '../remote-runtime/pairing/pairing'

/** A tailnet pair reply may only hand back a link that dials the peer that was probed. */
export function pairingUrlTargetsPeer(pairingUrl: string, ip: string): boolean {
  const offer = parsePairingCode(pairingUrl)
  if (!offer) {
    return false
  }
  try {
    const host = new URL(offer.endpoint).hostname
    return host !== '' && host === ip.toLowerCase().replace(/^::ffff:/, '')
  } catch {
    return false
  }
}
