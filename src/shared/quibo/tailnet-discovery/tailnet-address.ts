/** Strips the IPv4-mapped IPv6 prefix Node reports for dual-stack sockets. */
export function normalizeIpv4(address: string | undefined | null): string | null {
  if (!address) {
    return null
  }
  const trimmed = address.trim().toLowerCase()
  const bare = trimmed.startsWith('::ffff:') ? trimmed.slice('::ffff:'.length) : trimmed
  return /^\d{1,3}(\.\d{1,3}){3}$/.test(bare) ? bare : null
}

/** True only for 100.64.0.0/10, the CGNAT range Tailscale assigns node addresses from. */
export function isTailnetIpv4(address: string | undefined | null): boolean {
  const ip = normalizeIpv4(address)
  if (!ip) {
    return false
  }
  const octets = ip.split('.').map(Number)
  if (octets.some((octet) => octet > 255)) {
    return false
  }
  return octets[0] === 100 && octets[1] >= 64 && octets[1] <= 127
}
