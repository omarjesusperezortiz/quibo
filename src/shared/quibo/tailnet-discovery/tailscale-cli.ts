import { runProcess } from '@orca/process-host'
import { parseTailscaleStatus, parseTailscaleWhois } from './tailscale-status'
import type { TailnetStatus, TailnetWhois } from './tailscale-status'
import { normalizeIpv4 } from './tailnet-address'

export class TailscaleUnavailableError extends Error {
  constructor(readonly reason: 'tailscale-missing' | 'tailscale-stopped') {
    super(reason)
  }
}

// GUI apps launched from Finder/Explorer get a minimal PATH, so try the installers' own locations too.
function tailscaleCandidates(platform: NodeJS.Platform = process.platform): string[] {
  if (platform === 'darwin') {
    return [
      '/Applications/Tailscale.app/Contents/MacOS/Tailscale',
      '/opt/homebrew/bin/tailscale',
      '/usr/local/bin/tailscale',
      'tailscale'
    ]
  }
  if (platform === 'win32') {
    const programFiles = process.env.ProgramFiles ?? 'C:\\Program Files'
    return [`${programFiles}\\Tailscale\\tailscale.exe`]
  }
  return ['/usr/bin/tailscale', '/usr/sbin/tailscale', '/usr/local/bin/tailscale', 'tailscale']
}

function isMissingBinary(error: unknown): boolean {
  return error instanceof Error && 'code' in error && error.code === 'ENOENT'
}

let resolvedBinary: string | null = null

/** Resolves with stdout and the exit code; a missing binary throws TailscaleUnavailableError. */
async function runTailscale(args: string[]): Promise<{ code: number | null; stdout: string }> {
  const candidates = resolvedBinary ? [resolvedBinary] : tailscaleCandidates()
  for (const program of candidates) {
    try {
      const result = await runProcess({
        program,
        args,
        timeoutMs: 4000,
        maxOutputBytes: 8 * 1024 * 1024,
        killOnOutputLimit: true
      })
      resolvedBinary = program
      return { code: result.timedOut ? null : result.code, stdout: result.stdout }
    } catch (error) {
      if (!isMissingBinary(error)) {
        throw error
      }
    }
  }
  resolvedBinary = null
  throw new TailscaleUnavailableError('tailscale-missing')
}

function backendStateOf(raw: unknown): unknown {
  return raw && typeof raw === 'object' && 'BackendState' in raw ? raw.BackendState : undefined
}

export async function readTailnetStatus(): Promise<TailnetStatus> {
  const { stdout } = await runTailscale(['status', '--json'])
  // A stopped or logged-out daemon exits non-zero; its JSON, when printed, still says why.
  if (!stdout.trim().startsWith('{')) {
    throw new TailscaleUnavailableError('tailscale-stopped')
  }
  const raw: unknown = JSON.parse(stdout)
  const backend = backendStateOf(raw)
  if (typeof backend === 'string' && backend !== 'Running') {
    throw new TailscaleUnavailableError('tailscale-stopped')
  }
  return parseTailscaleStatus(raw)
}

/** Names the user and node behind a tailnet address; null when tailscale cannot. */
export async function whoisTailnetPeer(ip: string): Promise<TailnetWhois | null> {
  const address = normalizeIpv4(ip)
  if (!address) {
    return null
  }
  try {
    const { code, stdout } = await runTailscale(['whois', '--json', address])
    return code === 0 ? parseTailscaleWhois(JSON.parse(stdout)) : null
  } catch {
    return null
  }
}
