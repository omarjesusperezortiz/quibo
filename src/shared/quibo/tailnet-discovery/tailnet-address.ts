/** Strips an IPv4-mapped IPv6 prefix so `::ffff:100.64.0.1` compares as `100.64.0.1`. */
export function normalizeIpv4(address: string | undefined | null): string | null {
  if (!address) {
    return null
  }
  const bare = address
    .trim()
    .toLowerCase()
    .replace(/^::ffff:/, '')
  const parts = bare.split('.')
  if (parts.length !== 4) {
    return null
  }
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part) || Number(part) > 255) {
      return null
    }
  }
  return parts.map(Number).join('.')
}

/** True only for Tailscale's IPv4 range, 100.64.0.0/10 (CGNAT). */
export function isTailnetIpv4(address: string | undefined | null): boolean {
  const ip = normalizeIpv4(address)
  if (!ip) {
    return false
  }
  const [a, b] = ip.split('.').map(Number)
  return a === 100 && b >= 64 && b <= 127
}
