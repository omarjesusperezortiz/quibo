import type { createOrcaCli } from './orca-cli'

/** Every waiting ticket asks on every tick, and each ask starts a process. */
const RECHECK_MS = 5_000

/** Whether the app answers its CLI. Any other problem counts as open, so a launch reports it. */
export function createAppCheck(
  cli: () => Pick<ReturnType<typeof createOrcaCli>, 'terminals'>
): () => Promise<boolean> {
  let closedUntil = 0
  return async () => {
    if (Date.now() < closedUntil) {
      return false
    }
    try {
      await cli().terminals()
      return true
    } catch (error) {
      const closed = error instanceof Error && error.message.includes('runtime_unavailable')
      if (closed) {
        closedUntil = Date.now() + RECHECK_MS
      }
      return !closed
    }
  }
}
