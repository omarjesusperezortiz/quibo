import { runProcess } from '@orca/process-host'
import { tailscaleCandidates } from '../../network/tailscale-peers'
import {
  parseTailscaleStatus,
  parseTailscaleWhois,
  type TailnetStatus,
  type TailnetWhois
} from '../../../shared/quibo/tailnet-discovery/tailscale-status'
import {
  isTailnetIpv4,
  normalizeIpv4
} from '../../../shared/quibo/tailnet-discovery/tailnet-address'

// The first binary that answers is remembered; GUI launches often lack the PATH entry.
let workingProgram: string | null = null

type CliOutcome = { ran: false } | { ran: true; json: unknown }

async function runTailscaleJson(args: string[]): Promise<CliOutcome> {
  const programs = workingProgram
    ? [workingProgram, ...tailscaleCandidates().filter((p) => p !== workingProgram)]
    : tailscaleCandidates()
  for (const program of programs) {
    try {
      const result = await runProcess({
        program,
        args,
        timeoutMs: 3000,
        maxOutputBytes: 8 * 1024 * 1024
      })
      if (result.timedOut) {
        continue
      }
      workingProgram = program
      if (result.code !== 0) {
        return { ran: true, json: null }
      }
      const json: unknown = JSON.parse(result.stdout)
      return { ran: true, json }
    } catch {
      // Missing binary or unparsable output: try the next install location.
    }
  }
  return { ran: false }
}

/** Undefined when no tailscale CLI could be run at all. */
export async function readTailnetStatus(): Promise<TailnetStatus | undefined> {
  const outcome = await runTailscaleJson(['status', '--json'])
  return outcome.ran ? parseTailscaleStatus(outcome.json) : undefined
}

export async function whoisTailnetPeer(ip: string): Promise<TailnetWhois | null> {
  const normalized = normalizeIpv4(ip)
  // Validated so nothing but a tailnet IPv4 ever reaches the CLI's argv.
  if (!normalized || !isTailnetIpv4(normalized)) {
    return null
  }
  const outcome = await runTailscaleJson(['whois', '--json', normalized])
  return outcome.ran ? parseTailscaleWhois(outcome.json) : null
}
