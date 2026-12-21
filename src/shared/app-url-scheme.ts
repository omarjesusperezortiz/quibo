// Quibo emits quibo:// links; orca:// stays accepted because Orca Cloud connect trips and older pairing codes still return it.
export const APP_URL_SCHEME = 'quibo'
export const LEGACY_APP_URL_SCHEME = 'orca'
export const APP_URL_SCHEMES = [APP_URL_SCHEME, LEGACY_APP_URL_SCHEME] as const
// The phone app still registers orca:// with the OS, so camera-scanned mobile pairing QR codes keep it.
export const MOBILE_APP_URL_SCHEME = LEGACY_APP_URL_SCHEME

export const APP_URL_PREFIX = `${APP_URL_SCHEME}://`

/** True for a `URL.protocol` value (`quibo:` / `orca:`) the app routes. */
export function isAppUrlProtocol(protocol: string): boolean {
  const lower = protocol.toLowerCase()
  return APP_URL_SCHEMES.some((scheme) => lower === `${scheme}:`)
}

/** Case-insensitive `quibo://` or `orca://` prefix check. */
export function hasAppUrlPrefix(value: string): boolean {
  const lower = value.toLowerCase()
  return APP_URL_SCHEMES.some((scheme) => lower.startsWith(`${scheme}://`))
}

/** Index of the first `quibo://<host>` or `orca://<host>` in a lowercased string, or -1. */
export function indexOfAppUrl(lower: string, host: string): number {
  const indices = APP_URL_SCHEMES.map((scheme) => lower.indexOf(`${scheme}://${host}`)).filter(
    (index) => index !== -1
  )
  return indices.length === 0 ? -1 : Math.min(...indices)
}
